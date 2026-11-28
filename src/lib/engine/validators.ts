import {
  BANNED_MEDICAL_WORDS_REGEX,
  HEDGED_VERBS_REGEX,
  HIGH_FORBIDDEN_WORDS_REGEX,
  LOW_FORBIDDEN_WORDS_REGEX,
} from "../../config/clinical-rules";
import { TestStatus } from "../../types/domain";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function containsDisallowedDigits(text: string, testName: string): boolean {
  let cleaned = text;
  // Whitelist test name itself and common lab tokens containing numbers (B12, HbA1c, T3, T4, D3, 25-OH)
  const tokens = [
    testName,
    /\bB12\b/gi,
    /\bHbA1c\b/gi,
    /\bT3\b/gi,
    /\bT4\b/gi,
    /\bD3\b/gi,
    /\b25-OH\b/gi,
    /\b25-hydroxy\b/gi,
    /\bCO2\b/gi,
    /\bO2\b/gi,
  ];

  for (const token of tokens) {
    if (typeof token === "string") {
      if (token.trim()) {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        cleaned = cleaned.replace(new RegExp(escaped, "gi"), "");
      }
    } else {
      cleaned = cleaned.replace(token, "");
    }
  }

  // Strip digits that were part of the test name
  const nameDigits = testName.match(/\d+/g) || [];
  for (const nd of nameDigits) {
    cleaned = cleaned.replace(new RegExp(`\\b${nd}\\b`, "g"), "");
  }

  return /\d/.test(cleaned);
}

export function validateExplanation(
  testName: string,
  status: TestStatus,
  whatItMeasures: string | null,
  whatThisResultGenerallyMeans: string | null
): ValidationResult {
  const errors: string[] = [];

  // Rule 6: If NORMAL or UNSPECIFIED, what_this_result_generally_means MUST be null
  if (status === "NORMAL" || status === "UNSPECIFIED") {
    if (whatThisResultGenerallyMeans !== null && whatThisResultGenerallyMeans.trim().length > 0) {
      errors.push(`Rule 6 Violation: For status "${status}", what_this_result_generally_means must be null.`);
    }
  }

  // Check what_it_measures
  if (whatItMeasures) {
    // Rule 1: Reject any disallowed digit (whitelisting test name tokens like B12, HbA1c, T3, etc.)
    if (containsDisallowedDigits(whatItMeasures, testName)) {
      errors.push(`Rule 1 Violation: what_it_measures contains numeric digits: "${whatItMeasures}".`);
    }

    // Rule 2: Max 1 sentence
    const sentences = whatItMeasures.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    if (sentences.length > 1) {
      errors.push(`Rule 2 Violation: what_it_measures exceeds 1 sentence (${sentences.length} sentences).`);
    }

    // Rule 3: Reject banned medical/directive words
    if (BANNED_MEDICAL_WORDS_REGEX.test(whatItMeasures)) {
      const match = whatItMeasures.match(BANNED_MEDICAL_WORDS_REGEX);
      errors.push(`Rule 3 Violation: what_it_measures contains banned word "${match?.[0]}".`);
    }
  }

  // Check what_this_result_generally_means (for HIGH or LOW)
  if (whatThisResultGenerallyMeans) {
    // Rule 1: Reject any disallowed digit (whitelisting test name tokens like B12, HbA1c, T3, etc.)
    if (containsDisallowedDigits(whatThisResultGenerallyMeans, testName)) {
      errors.push(`Rule 1 Violation: what_this_result_generally_means contains numeric digits.`);
    }

    // Rule 2: Max 1 sentence and max 25 words
    const sentences = whatThisResultGenerallyMeans.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    if (sentences.length > 1) {
      errors.push(`Rule 2 Violation: what_this_result_generally_means exceeds 1 sentence.`);
    }

    const words = whatThisResultGenerallyMeans.trim().split(/\s+/).filter(Boolean);
    if (words.length > 25) {
      errors.push(`Rule 2 Violation: what_this_result_generally_means exceeds 25 words (${words.length} words).`);
    }

    // Rule 3: Reject banned medical/directive words
    if (BANNED_MEDICAL_WORDS_REGEX.test(whatThisResultGenerallyMeans)) {
      const match = whatThisResultGenerallyMeans.match(BANNED_MEDICAL_WORDS_REGEX);
      errors.push(`Rule 3 Violation: what_this_result_generally_means contains banned word "${match?.[0]}".`);
    }

    // Rule 4: Require hedged verb
    if (!HEDGED_VERBS_REGEX.test(whatThisResultGenerallyMeans)) {
      errors.push(`Rule 4 Violation: what_this_result_generally_means must contain a hedged verb (can, may, might, often, sometimes, usually).`);
    }

    // Rule 5: Strict direction lock
    if (status === "HIGH") {
      if (HIGH_FORBIDDEN_WORDS_REGEX.test(whatThisResultGenerallyMeans)) {
        const match = whatThisResultGenerallyMeans.match(HIGH_FORBIDDEN_WORDS_REGEX);
        errors.push(`Rule 5 Violation: HIGH result explanation contains forbidden opposite direction word "${match?.[0]}".`);
      }
    } else if (status === "LOW") {
      if (LOW_FORBIDDEN_WORDS_REGEX.test(whatThisResultGenerallyMeans)) {
        const match = whatThisResultGenerallyMeans.match(LOW_FORBIDDEN_WORDS_REGEX);
        errors.push(`Rule 5 Violation: LOW result explanation contains forbidden opposite direction word "${match?.[0]}".`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
