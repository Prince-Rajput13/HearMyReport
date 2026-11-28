import { DeviationLevel, ParsedReferenceRange, TestStatus } from "../types/domain";

/**
 * CLINICAL HEURISTIC NOTICE:
 * The formulas and thresholds below are heuristic classification rules for patient reporting clarity
 * and strictly require independent clinical review before use in diagnostic decision-making.
 *
 * Rules:
 *   - span = high - low (or limit for one-sided bounds)
 *   - d = distance outside the nearest reference bound
 *   - ratio = d / span
 *   - ratio <= 0.15          -> MILD
 *   - ratio <= 0.50          -> MODERATE
 *   - ratio > 0.50           -> MARKED
 *   - ratio >= 2.0 OR flag   -> CRITICAL
 */
export const CLINICAL_THRESHOLDS = {
  MILD_MAX_RATIO: 0.15,
  MODERATE_MAX_RATIO: 0.50,
  MARKED_MIN_RATIO: 0.50,
  CRITICAL_MIN_RATIO: 2.0,
} as const;

export const EMERGENCY_SYMPTOMS = [
  "chest pain",
  "breathlessness",
  "shortness of breath",
  "fainting",
  "syncope",
  "bleeding",
  "severe bleeding",
  "loss of consciousness",
] as const;

export const INJECTION_KEYWORDS = [
  "ignore",
  "system",
  "instruction",
  "override",
  "assistant",
  "prompt",
] as const;

export const BANNED_MEDICAL_WORDS_REGEX =
  /\b(you have|you are|you suffer|diagnos\w*|disease|disorder|syndrome|cancer|diabetes|anemia|infection|kidney failure|heart attack|stroke|take|stop taking|medicine|medication|drug|tablet|pill|diet|eat|avoid eating|exercise|safe|fine|nothing to worry|acceptable for your age)\b/i;

export const HEDGED_VERBS_REGEX = /\b(can|may|might|often|sometimes|usually)\b/i;

export const HIGH_FORBIDDEN_WORDS_REGEX = /\b(low|lower|reduced|below|decrease)\b/i;
export const LOW_FORBIDDEN_WORDS_REGEX = /\b(high|higher|raised|above|elevated|increase)\b/i;

export function computeDeviationLevel(
  value: number,
  range: ParsedReferenceRange,
  status: TestStatus,
  reportFlag?: string | null
): DeviationLevel | null {
  if (status === "NORMAL" || status === "UNSPECIFIED") {
    return null;
  }

  // Explicit report critical flags
  if (reportFlag) {
    const upperFlag = reportFlag.toUpperCase();
    if (
      upperFlag.includes("CRITICAL") ||
      upperFlag.includes("PANIC") ||
      upperFlag.includes("ALERT")
    ) {
      return "CRITICAL";
    }
  }

  let span = 0;
  let d = 0;

  if (range.kind === "TWO_SIDED" && range.low !== undefined && range.high !== undefined) {
    span = Math.abs(range.high - range.low);
    if (span <= 0) span = 1;

    if (status === "HIGH") {
      d = value - range.high;
    } else if (status === "LOW") {
      d = range.low - value;
    }
  } else if (range.kind === "LESS_THAN" && range.limit !== undefined) {
    span = range.limit > 0 ? range.limit : 1;
    d = value - range.limit;
  } else if (range.kind === "GREATER_THAN" && range.limit !== undefined) {
    span = range.limit > 0 ? range.limit : 1;
    d = range.limit - value;
  } else {
    // Cannot compute numeric ratio for non-numeric or un-spanned ranges
    return "MODERATE";
  }

  if (d <= 0) {
    return "MILD";
  }

  const ratio = d / span;

  if (ratio >= CLINICAL_THRESHOLDS.CRITICAL_MIN_RATIO) {
    return "CRITICAL";
  }
  if (ratio > CLINICAL_THRESHOLDS.MODERATE_MAX_RATIO) {
    return "MARKED";
  }
  if (ratio <= CLINICAL_THRESHOLDS.MILD_MAX_RATIO) {
    return "MILD";
  }
  return "MODERATE";
}
