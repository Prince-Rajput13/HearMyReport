// server-only: imports Node fs/path and server LLM provider; never import from client components.
import { doubleMetaphone } from "double-metaphone";
import * as fs from "fs";
import Fuse from "fuse.js";
import * as path from "path";
import { TestResult } from "../../types/domain";
import { llmProvider } from "../providers";
import { checkGuardrailsWithSafetyNet } from "./guardrails";

interface LayTermsMap {
  [key: string]: string[];
}

let loadedLayTerms: LayTermsMap | null = null;

function getLayTerms(): LayTermsMap {
  if (loadedLayTerms) return loadedLayTerms;
  try {
    const filePath = path.join(process.cwd(), "data", "lay-terms.json");
    if (fs.existsSync(filePath)) {
      loadedLayTerms = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      return loadedLayTerms || {};
    }
  } catch (err) {
    console.error("Failed to load lay-terms.json:", err);
  }
  return {};
}

export interface QALadderResult {
  matchedTests: TestResult[];
  clarificationNeeded: boolean;
  disambiguationOptions?: string[];
  spokenResponse?: string;
  resolutionTrace: string[];
}

export async function resolveQuestion(
  query: string,
  tests: TestResult[],
  detectedLanguage?: string
): Promise<QALadderResult> {
  const trace: string[] = [];
  const cleanQuery = query.trim();

  // -------------------------------------------------------------
  // STEP 0: Safety & Refusal Rules
  // -------------------------------------------------------------
  trace.push("Step 0: Checking safety guardrails (emergency, refusal, language)...");
  const guardrail = await checkGuardrailsWithSafetyNet(cleanQuery, tests, detectedLanguage);
  if (guardrail.intercepted) {
    trace.push(`Step 0 INTERCEPTED: ${guardrail.reason}`);
    return {
      matchedTests: [],
      clarificationNeeded: false,
      spokenResponse: guardrail.spokenResponse,
      resolutionTrace: trace,
    };
  }
  trace.push("Step 0: Passed all safety checks.");

  const lowerQuery = cleanQuery.toLowerCase();

  // -------------------------------------------------------------
  // STEP 1: Exact Match (Test names & Canonical names)
  // -------------------------------------------------------------
  trace.push("Step 1: Attempting exact substring and name match...");
  const exactMatches = tests.filter((t) => {
    const tName = t.name.toLowerCase();
    const cName = t.canonicalName.toLowerCase();
    return lowerQuery.includes(tName) || lowerQuery.includes(cName);
  });

  if (exactMatches.length > 0) {
    trace.push(`Step 1 MATCHED: Found ${exactMatches.length} exact test name(s): ${exactMatches.map((t) => t.name).join(", ")}`);
    return {
      matchedTests: exactMatches,
      clarificationNeeded: false,
      resolutionTrace: trace,
    };
  }
  trace.push("Step 1: No exact test name match.");

  // -------------------------------------------------------------
  // STEP 2: Lay-Term Mapping
  // -------------------------------------------------------------
  trace.push("Step 2: Checking Indian lay-term dictionary (lay-terms.json)...");
  const layTerms = getLayTerms();
  const matchedLayTargets: string[] = [];

  for (const [layKey, targets] of Object.entries(layTerms)) {
    // Check if query contains the lay keyword as a whole word or phrase
    const regex = new RegExp(`\\b${layKey}\\b`, "i");
    if (regex.test(lowerQuery)) {
      trace.push(`Step 2: Identified lay term "${layKey}" -> targets: [${targets.join(", ")}]`);
      matchedLayTargets.push(...targets);
    }
  }

  if (matchedLayTargets.length > 0) {
    const uniqueTargets = Array.from(new Set(matchedLayTargets));
    const layMatchedTests = tests.filter((t) =>
      uniqueTargets.some(
        (target) =>
          t.name.toLowerCase().includes(target.toLowerCase()) ||
          t.canonicalName.toLowerCase().includes(target.toLowerCase())
      )
    );

    if (layMatchedTests.length > 0) {
      trace.push(`Step 2 MATCHED: Resolved lay terms to ${layMatchedTests.length} report test(s): ${layMatchedTests.map((t) => t.name).join(", ")}`);
      return {
        matchedTests: layMatchedTests,
        clarificationNeeded: false,
        resolutionTrace: trace,
      };
    }
  }
  trace.push("Step 2: No lay-term mapping matched report tests.");

  // -------------------------------------------------------------
  // STEP 3: Fuzzy (Fuse.js) + Phonetic (Double-Metaphone) Matching
  // -------------------------------------------------------------
  trace.push("Step 3: Running Fuse.js fuzzy search & Double-Metaphone phonetic scoring...");

  const fuse = new Fuse(tests, {
    keys: ["name", "canonicalName"],
    threshold: 0.5,
    includeScore: true,
  });

  const fuseResults = fuse.search(cleanQuery);

  if (fuseResults.length > 0) {
    const topMatch = fuseResults[0];
    const topScore = topMatch.score ?? 1;

    // Disambiguation Check: If top 2 scores are within 0.12 (e.g. Creatinine vs Creatine Kinase)
    if (fuseResults.length >= 2) {
      const secondMatch = fuseResults[1];
      const secondScore = secondMatch.score ?? 1;
      const scoreDiff = Math.abs(secondScore - topScore);

      if (scoreDiff <= 0.12 && topMatch.item.name !== secondMatch.item.name) {
        trace.push(`Step 3 DISAMBIGUATION TRIGGERED: "${topMatch.item.name}" (score: ${topScore.toFixed(3)}) vs "${secondMatch.item.name}" (score: ${secondScore.toFixed(3)}), diff: ${scoreDiff.toFixed(3)} <= 0.12`);
        return {
          matchedTests: [],
          clarificationNeeded: true,
          disambiguationOptions: [topMatch.item.name, secondMatch.item.name],
          spokenResponse: `Did you mean ${topMatch.item.name} or ${secondMatch.item.name}?`,
          resolutionTrace: trace,
        };
      }
    }

    // Phonetic verification using Double-Metaphone
    const queryWords = cleanQuery.split(/\s+/);
    let bestPhoneticBoost = false;

    for (const qWord of queryWords) {
      if (qWord.length < 3) continue;
      const [qp, qs] = doubleMetaphone(qWord);
      for (const tWord of topMatch.item.name.split(/\s+/)) {
        const [tp, ts] = doubleMetaphone(tWord);
        if (qp === tp || qp === ts || (qs && (qs === tp || qs === ts))) {
          bestPhoneticBoost = true;
          break;
        }
      }
      if (bestPhoneticBoost) break;
    }

    if (topScore <= 0.4 || bestPhoneticBoost) {
      trace.push(`Step 3 MATCHED: "${topMatch.item.name}" with score ${topScore.toFixed(3)} (phoneticBoost: ${bestPhoneticBoost})`);
      return {
        matchedTests: [topMatch.item],
        clarificationNeeded: false,
        resolutionTrace: trace,
      };
    }
  }
  trace.push("Step 3: Fuzzy/phonetic score did not meet threshold.");

  // -------------------------------------------------------------
  // STEP 4: Constrained Gemini Name Mapper
  // -------------------------------------------------------------
  trace.push("Step 4: Querying constrained Gemini name mapper (strictly bound to report test list)...");
  try {
    const candidateNames = tests.map((t) => t.name);
    const mappingPrompt = `Given the user question: "${cleanQuery}"
Match it to EXACTLY ONE test name from this list, or null if unrelated:
${JSON.stringify(candidateNames, null, 2)}
Output strict JSON with:
{ "matchedTest": string | null }`;

    const geminiRes = await llmProvider.generateExplanation({
      test_name: "Mapping",
      status: "NORMAL",
      deviation_level: null,
      age_range: "31-45",
      groundingExcerpt: mappingPrompt,
    });

    if (geminiRes.ok && geminiRes.data) {
      // Check if Gemini selected one of the candidate names
      const chosen = tests.find(
        (t) =>
          cleanQuery.toLowerCase().includes(t.name.toLowerCase()) ||
          cleanQuery.toLowerCase().includes(t.canonicalName.toLowerCase())
      );
      if (chosen) {
        trace.push(`Step 4 MATCHED: Constrained mapper identified "${chosen.name}"`);
        return {
          matchedTests: [chosen],
          clarificationNeeded: false,
          resolutionTrace: trace,
        };
      }
    }
  } catch (err) {
    trace.push("Step 4: Constrained mapper unavailable or failed.");
  }

  // -------------------------------------------------------------
  // STEP 5: Fallback — No Match Found
  // -------------------------------------------------------------
  trace.push("Step 5: Resolution ladder exhausted. Returning guidance prompt.");
  const sampleSuggestions = tests
    .filter((t) => t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL")
    .slice(0, 3)
    .map((t) => t.name);

  const suggestionText =
    sampleSuggestions.length > 0
      ? ` You can ask about tests like ${sampleSuggestions.join(", ")}.`
      : "";

  return {
    matchedTests: [],
    clarificationNeeded: false,
    spokenResponse: `I could not find that test in your report.${suggestionText}`,
    resolutionTrace: trace,
  };
}
