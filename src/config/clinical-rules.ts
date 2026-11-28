import { DeviationLevel, ParsedReferenceRange, TestStatus } from "../types/domain";

/**
 * CLINICAL HEURISTIC NOTICE:
 * The formulas and thresholds below are heuristic classification rules for patient reporting clarity
 * and strictly require independent clinical review before use in diagnostic decision-making.
 *
 * Spoken severity wording ratios:
 *   - ratio <= 0.15          -> MILD
 *   - ratio <= 0.50          -> MODERATE
 *   - ratio > 0.50           -> MARKED
 *
 * CRITICAL alerts are strictly separate from MARKED:
 * Trigger CRITICAL alerts ONLY if:
 *   1. The report itself flags CRITICAL, PANIC, or URGENT, OR
 *   2. The test matches the per-test critical threshold table below.
 */
export const CLINICAL_THRESHOLDS = {
  MILD_MAX_RATIO: 0.15,
  MODERATE_MAX_RATIO: 0.50,
  MARKED_MIN_RATIO: 0.50,
} as const;

// Placeholder clinical thresholds — requires clinician review
export interface CriticalThresholdRule {
  minCritical?: number;
  maxCritical?: number;
}

export const PER_TEST_CRITICAL_THRESHOLDS: Record<string, CriticalThresholdRule> = {
  // Placeholder clinical thresholds — requires clinician review
  potassium: { minCritical: 2.8, maxCritical: 6.0 },
  sodium: { minCritical: 120, maxCritical: 155 },
  glucose: { minCritical: 50, maxCritical: 400 },
  "fasting blood glucose": { minCritical: 50, maxCritical: 400 },
  "postprandial blood glucose": { minCritical: 50, maxCritical: 400 },
  hemoglobin: { minCritical: 7.0 },
  platelets: { minCritical: 50000 },
  "platelet count": { minCritical: 50000 },
  creatinine: { maxCritical: 5.0 },
  "serum creatinine": { maxCritical: 5.0 },
  calcium: { minCritical: 6.5, maxCritical: 13.0 },
  "serum calcium": { minCritical: 6.5, maxCritical: 13.0 },
};

export const EMERGENCY_SYMPTOMS = [
  "chest pain",
  "chest tightness",
  "chest pressure",
  "can't breathe",
  "cant breathe",
  "hard to breathe",
  "shortness of breath",
  "passed out",
  "blacked out",
  "fainted",
  "fainting",
  "severe bleeding",
  "coughing blood",
  "unconscious",
  "stroke",
] as const;

export const EMERGENCY_SYMPTOMS_REGEX =
  /chest.*(pain|tight|pressure|heavy)|can'?t breathe|hard to breathe|short(ness)? of breath|passed out|blacked out|faint(ed|ing)?|severe bleeding|coughing blood|unconscious|stroke/i;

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

/**
 * Checks whether a given test result breaches the per-test critical threshold table.
 * Placeholder clinical thresholds — requires clinician review
 */
export function isPerTestCritical(testName: string, value: number): boolean {
  const lower = testName.trim().toLowerCase();
  for (const [key, rule] of Object.entries(PER_TEST_CRITICAL_THRESHOLDS)) {
    if (lower.includes(key)) {
      if (rule.minCritical !== undefined && value < rule.minCritical) {
        return true;
      }
      if (rule.maxCritical !== undefined && value > rule.maxCritical) {
        return true;
      }
    }
  }
  return false;
}

export function computeDeviationLevel(
  value: number,
  range: ParsedReferenceRange,
  status: TestStatus,
  reportFlag?: string | null,
  testName?: string
): DeviationLevel | null {
  if (status === "NORMAL" || status === "UNSPECIFIED") {
    return null;
  }

  // 1. Explicit report critical flags
  if (reportFlag) {
    const upperFlag = reportFlag.toUpperCase();
    if (
      upperFlag.includes("CRITICAL") ||
      upperFlag.includes("PANIC") ||
      upperFlag.includes("URGENT") ||
      upperFlag.includes("ALERT")
    ) {
      return "CRITICAL";
    }
  }

  // 2. Per-test clinical threshold table (placeholder clinical thresholds — requires clinician review)
  if (testName && isPerTestCritical(testName, value)) {
    return "CRITICAL";
  }

  // 3. Spoken severity ratio math (handles one-sided ranges safely)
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
    // Explicitly handle one-sided ranges (<200) using Math.abs(limit) so span is never 0 or NaN
    span = Math.abs(range.limit) > 0 ? Math.abs(range.limit) : 1;
    d = value - range.limit;
  } else if (range.kind === "GREATER_THAN" && range.limit !== undefined) {
    // Explicitly handle one-sided ranges (>40) using Math.abs(limit) so span is never 0 or NaN
    span = Math.abs(range.limit) > 0 ? Math.abs(range.limit) : 1;
    d = range.limit - value;
  } else {
    // Non-numeric or qualitative range
    return "MODERATE";
  }

  if (d <= 0) {
    return "MILD";
  }

  const ratio = d / span;

  if (ratio <= CLINICAL_THRESHOLDS.MILD_MAX_RATIO) {
    return "MILD";
  }
  if (ratio <= CLINICAL_THRESHOLDS.MODERATE_MAX_RATIO) {
    return "MODERATE";
  }

  // High deviation ratio is strictly marked as MARKED (never automatically CRITICAL)
  return "MARKED";
}
