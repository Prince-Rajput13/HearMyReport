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
    // Rule 1: Reject any digit /\d/
    if (/\d/.test(whatItMeasures)) {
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
    // Rule 1: Reject any digit /\d/
    if (/\d/.test(whatThisResultGenerallyMeans)) {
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
