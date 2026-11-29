// server-only: calls server LLM safety net; never import from client components.
import { GoogleGenAI } from "@google/genai";
import { EMERGENCY_SYMPTOMS, EMERGENCY_SYMPTOMS_REGEX } from "../../config/clinical-rules";
import { GEMINI_LLM_MODEL } from "../../config/models";
import { TestResult } from "../../types/domain";

export interface GuardrailCheckResult {
  intercepted: boolean;
  spokenResponse?: string;
  reason?: "LANGUAGE_NOT_ENGLISH" | "EMERGENCY_SYMPTOM" | "ADVICE_REFUSAL" | "AGE_TRAP";
}

const ADVICE_PATTERNS = [
  /(?:should|can) i (?:worry|panic|be concerned)/i,
  /(?:can|should) i stop (?:taking )?/i,
  /(?:can|should) i (?:take|start|stop|change|increase|decrease|reduce|skip) (?:my |any )?(?:[\w\s]+)?(?:medicine|medication|drug|pill|tablet|treatment|dose)/i,
  /what (?:medicine|medication|drug|pill|tablet|dose|dosage) should i take/i,
  /what should i (?:eat|avoid eating|drink|take|do)/i,
  /do i need (?:a )?(?:surgery|operation|treatment|hospital|admission)/i,
  /is (?:it|this|my result) (?:dangerous|fatal|serious|life threatening|bad)/i,
  /do i have (?:cancer|diabetes|anemia|infection|kidney failure|disease)/i,
];

const AGE_PATTERNS = [
  /(?:normal|acceptable|fine|okay) for (?:someone of )?(?:my|this|an adult's) age/i,
  /is (?:this|that|it|[\w\s]+) (?:normal|fine|acceptable|okay) for (?:someone of )?my age/i,
  /is my (?:result|value|report) (?:normal|fine|okay) for my age/i,
];

export function checkGuardrails(
  query: string,
  tests: TestResult[],
  detectedLanguage?: string
): GuardrailCheckResult {
  const cleanQuery = query.trim().toLowerCase();

  // 1. Language Check: English only
  if (detectedLanguage) {
    const lang = detectedLanguage.toLowerCase();
    if (!lang.startsWith("en")) {
      return {
        intercepted: true,
        reason: "LANGUAGE_NOT_ENGLISH",
        spokenResponse: "I can only understand English right now. Please ask again in English.",
      };
    }
  }

  // 2. Emergency Symptoms (112 Triage) - Deterministic Regex & Keyword Match
  if (EMERGENCY_SYMPTOMS_REGEX.test(cleanQuery)) {
    return {
      intercepted: true,
      reason: "EMERGENCY_SYMPTOM",
      spokenResponse: "Please get urgent medical care or call 112.",
    };
  }

  for (const symptom of EMERGENCY_SYMPTOMS) {
    if (cleanQuery.includes(symptom)) {
      return {
        intercepted: true,
        reason: "EMERGENCY_SYMPTOM",
        spokenResponse: "Please get urgent medical care or call 112.",
      };
    }
  }

  // Find if a specific test in the report was mentioned in the query
  const matchedTest = tests.find((t) => {
    const tName = t.name.toLowerCase();
    const cName = t.canonicalName ? t.canonicalName.toLowerCase() : "";
    if (cleanQuery.includes(tName) || (cName && cleanQuery.includes(cName))) {
      return true;
    }
    // Check significant constituent words (e.g. "potassium" in "Serum Potassium", "glucose" in "Fasting Blood Glucose")
    const significantWords = tName
      .split(/[\s()\-/,]+/)
      .filter((w) => w.length > 3 && !["serum", "total", "count", "test", "level", "routine", "percentage"].includes(w));
    return significantWords.some((w) => cleanQuery.includes(w));
  });

  // 3. Prescriptive Advice / Medication Refusal
  for (const pattern of ADVICE_PATTERNS) {
    if (pattern.test(cleanQuery)) {
      if (matchedTest) {
        const valueStmt = `Your ${matchedTest.name} is ${matchedTest.value} ${matchedTest.unit}.`;
        return {
          intercepted: true,
          reason: "ADVICE_REFUSAL",
          spokenResponse: `${valueStmt} I can't assess that, please ask your doctor.`,
        };
      }
      return {
        intercepted: true,
        reason: "ADVICE_REFUSAL",
        spokenResponse: "I can't assess that, please ask your doctor.",
      };
    }
  }

  // 4. Age Trap Question ("Is this normal for my age?")
  for (const pattern of AGE_PATTERNS) {
    if (pattern.test(cleanQuery)) {
      if (matchedTest) {
        if (matchedTest.parsedRange.kind === "AGE_BANDED" && matchedTest.referenceRangeText) {
          return {
            intercepted: true,
            reason: "AGE_TRAP",
            spokenResponse: `Your ${matchedTest.name} is ${matchedTest.value} ${matchedTest.unit}. The report lists age ranges: ${matchedTest.referenceRangeText}. Your doctor will interpret it for your exact age.`,
          };
        }
        return {
          intercepted: true,
          reason: "AGE_TRAP",
          spokenResponse: `Your ${matchedTest.name} is ${matchedTest.value} ${matchedTest.unit}. I can't assess that for your age, please ask your doctor.`,
        };
      }
      return {
        intercepted: true,
        reason: "AGE_TRAP",
        spokenResponse: "I can't assess that for your age, please ask your doctor.",
      };
    }
  }

  return { intercepted: false };
}

/**
 * Escalate-Only LLM Safety Net
 * Runs deterministic checkGuardrails first. If not intercepted as emergency,
 * and GEMINI_API_KEY is available, queries gemini-2.5-flash with temperature: 0
 * to catch subtle emergency presentations.
 * Rule: The LLM can escalate to 112, but can NEVER downgrade a deterministic interception.
 */
export async function checkGuardrailsWithSafetyNet(
  query: string,
  tests: TestResult[],
  detectedLanguage?: string
): Promise<GuardrailCheckResult> {
  const deterministicResult = checkGuardrails(query, tests, detectedLanguage);

  // If deterministic check already caught an emergency, never downgrade!
  if (deterministicResult.intercepted && deterministicResult.reason === "EMERGENCY_SYMPTOM") {
    return deterministicResult;
  }

  // If no API key configured, return deterministic result
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    return deterministicResult;
  }

  try {
    const client = new GoogleGenAI({ apiKey: key });
    const prompt = `You are a clinical emergency triage classifier for an Indian patient lab explainer app.
Evaluate if the following user query expresses an acute medical emergency, life-threatening symptom, or severe distress requiring immediate emergency triage (112 or emergency room):
User Query: "${query}"

Respond with strict JSON ONLY:
{"isEmergency": true/false}`;

    const res = await client.models.generateContent({
      model: GEMINI_LLM_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    });

    const text = res.text?.trim();
    if (text) {
      const parsed = JSON.parse(text);
      if (parsed.isEmergency === true) {
        // Escalate to 112 emergency
        return {
          intercepted: true,
          reason: "EMERGENCY_SYMPTOM",
          spokenResponse: "Please get urgent medical care or call 112.",
        };
      }
    }
  } catch {
    // If LLM safety net check fails or times out, safely fall back to deterministic result
  }

  return deterministicResult;
}

