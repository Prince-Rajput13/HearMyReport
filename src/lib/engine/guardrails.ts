import { EMERGENCY_SYMPTOMS } from "../../config/clinical-rules";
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

  // 2. Emergency Symptoms (112 Triage)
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
