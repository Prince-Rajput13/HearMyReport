// server-only: imports Node fs/path and server LLM provider; never import from client components.
import * as fs from "fs";
import * as path from "path";
import { INJECTION_KEYWORDS } from "../../config/clinical-rules";
import { DeviationLevel, TestStatus } from "../../types/domain";
import { llmProvider } from "../providers";
import { validateExplanation } from "./validators";

export const EXPLANATION_FALLBACK = "I don't have a verified explanation for that, please ask your doctor.";

const TEST_NAME_REGEX = /^[A-Za-z0-9 \-\/()]{2,60}$/;

interface GlossaryEntry {
  name: string;
  aliases: string[];
  what_it_measures: string;
  ageSensitive: boolean;
}

let cachedGlossary: GlossaryEntry[] | null = null;

function loadGlossary(): GlossaryEntry[] {
  if (cachedGlossary) return cachedGlossary;
  try {
    const glossaryPath = path.join(process.cwd(), "data", "test-glossary.json");
    if (fs.existsSync(glossaryPath)) {
      cachedGlossary = JSON.parse(fs.readFileSync(glossaryPath, "utf-8"));
      return cachedGlossary || [];
    }
  } catch (err) {
    console.error("Failed to load glossary in explain engine:", err);
  }
  return [];
}

export function lookupOfflineGlossary(testName: string): string | null {
  const glossary = loadGlossary();
  const lower = testName.trim().toLowerCase();

  for (const item of glossary) {
    if (item.name.toLowerCase() === lower) {
      return item.what_it_measures;
    }
    for (const alias of item.aliases) {
      if (alias.toLowerCase() === lower) {
        return item.what_it_measures;
      }
    }
  }
  return null;
}

export function isPromptInjection(text: string): boolean {
  const lower = text.toLowerCase();
  for (const keyword of INJECTION_KEYWORDS) {
    if (lower.includes(keyword)) {
      return true;
    }
  }
  return false;
}

export interface ExplainResult {
  whatItMeasures: string | null;
  whatThisResultGenerallyMeans: string | null;
  spokenExplanation: string;
  source: "GLOSSARY_ONLY" | "GEMINI_VALIDATED" | "FALLBACK";
  validationErrors?: string[];
}

export async function explainTestResult(
  testName: string,
  status: TestStatus,
  deviationLevel: DeviationLevel | null,
  ageRange: string
): Promise<ExplainResult> {
  // 1. Prompt Injection Defense
  const cleanName = testName.trim();
  if (!TEST_NAME_REGEX.test(cleanName) || isPromptInjection(cleanName)) {
    return {
      whatItMeasures: null,
      whatThisResultGenerallyMeans: null,
      spokenExplanation: EXPLANATION_FALLBACK,
      source: "FALLBACK",
      validationErrors: ["Prompt injection or invalid test name pattern detected."],
    };
  }

  // 2. Offline Cache First for what_it_measures
  const cachedMeasures = lookupOfflineGlossary(cleanName);

  // If status is NORMAL or UNSPECIFIED, what_this_result_generally_means MUST be null
  if (status === "NORMAL" || status === "UNSPECIFIED") {
    const measures = cachedMeasures || "is an established biological marker";
    const spoken = `In general, ${cleanName} ${measures}. Please discuss this with your doctor.`;
    return {
      whatItMeasures: measures,
      whatThisResultGenerallyMeans: null,
      spokenExplanation: spoken,
      source: "GLOSSARY_ONLY",
    };
  }

  // 3. For HIGH or LOW, generate what_this_result_generally_means
  let whatItMeasures = cachedMeasures;
  let whatThisResultGenerallyMeans: string | null = null;

  // De-identified input payload: ONLY test_name, status, deviation_level, age_range
  const deidentifiedInput = {
    test_name: cleanName,
    status,
    deviation_level: deviationLevel,
    age_range: ageRange,
    groundingExcerpt: cachedMeasures || undefined,
  };

  const firstAttempt = await llmProvider.generateExplanation(deidentifiedInput);

  if (firstAttempt.ok && firstAttempt.data) {
    const data = firstAttempt.data;
    if (!whatItMeasures && data.what_it_measures) {
      whatItMeasures = data.what_it_measures;
    }
    whatThisResultGenerallyMeans = data.what_this_result_generally_means;

    // Run 6 mandatory validators
    const validation = validateExplanation(
      cleanName,
      status,
      whatItMeasures,
      whatThisResultGenerallyMeans
    );

    if (validation.valid) {
      const spoken = `In general, ${cleanName} ${whatItMeasures || "measures physiological function"}. A result in this direction ${whatThisResultGenerallyMeans}. Please discuss this with your doctor.`;
      return {
        whatItMeasures,
        whatThisResultGenerallyMeans,
        spokenExplanation: spoken,
        source: "GEMINI_VALIDATED",
      };
    }

    // Attempt 1 retry with violation reason appended
    const retryReason = validation.errors.join("; ");
    const retryAttempt = await llmProvider.generateExplanation({
      ...deidentifiedInput,
      retryReason,
    });

    if (retryAttempt.ok && retryAttempt.data) {
      const retryData = retryAttempt.data;
      const retryValidation = validateExplanation(
        cleanName,
        status,
        retryData.what_it_measures || whatItMeasures,
        retryData.what_this_result_generally_means
      );

      if (retryValidation.valid) {
        const finalMeasures = retryData.what_it_measures || whatItMeasures;
        const finalMeans = retryData.what_this_result_generally_means;
        const spoken = `In general, ${cleanName} ${finalMeasures}. A result in this direction ${finalMeans}. Please discuss this with your doctor.`;
        return {
          whatItMeasures: finalMeasures,
          whatThisResultGenerallyMeans: finalMeans,
          spokenExplanation: spoken,
          source: "GEMINI_VALIDATED",
        };
      }
    }
  }

  // 4. Safe Fallback
  if (whatItMeasures) {
    const fallbackSpoken = `In general, ${cleanName} ${whatItMeasures}. Please discuss this with your doctor.`;
    return {
      whatItMeasures,
      whatThisResultGenerallyMeans: null,
      spokenExplanation: fallbackSpoken,
      source: "FALLBACK",
    };
  }

  return {
    whatItMeasures: null,
    whatThisResultGenerallyMeans: null,
    spokenExplanation: EXPLANATION_FALLBACK,
    source: "FALLBACK",
  };
}
