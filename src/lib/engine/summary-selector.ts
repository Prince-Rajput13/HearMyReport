import { computePartitionCounts, TestResult, UnparsedRow } from "@/types/domain";
import { formatMedicalUnit } from "@/components/ui/ResultCard";

export interface SummaryReportInput {
  tests: TestResult[];
  unparsedRows?: UnparsedRow[];
  scannedPages?: number[];
  reportLabel?: string | null;
  createdAt?: number | string | null;
}

export interface SummaryBullet {
  text: string;
  test?: TestResult;
}

export interface ReportSummaryView {
  aboutBullets: string[];
  highResults: SummaryBullet[];
  lowResults: SummaryBullet[];
  otherFindings: SummaryBullet[];
  couldntRead: string[];
  validTests: TestResult[];
  counts: {
    total: number;
    outside: number;
    within: number;
    noRange: number;
    critical: number;
    conflict: number;
    qualitativeDiffers: number;
    pending: number;
  };
}

/**
 * Builds an editorial summary view from report data.
 * Strictly excludes rows with missing names or missing values.
 */
export function buildSummary(input: SummaryReportInput): ReportSummaryView {
  const rawTests = input.tests || [];
  const unparsedRows = input.unparsedRows || [];
  const scannedPages = input.scannedPages || [];

  // Exclude rows that have no test name or no result value
  const validTests = rawTests.filter((t) => {
    if (!t.name || t.name.trim().length === 0) return false;
    if (t.value === undefined || t.value === null) return false;
    const str = String(t.value).trim();
    return str.length > 0 && str !== "undefined" && str !== "null";
  });

  const criticalTests = validTests.filter((t) => t.deviationLevel === "CRITICAL");
  const highTestsRaw = validTests.filter((t) => t.status === "HIGH");
  const lowTestsRaw = validTests.filter((t) => t.status === "LOW");
  const normalTests = validTests.filter((t) => t.status === "NORMAL");

  // Tests with no reference range listed
  const noRangeTests = validTests.filter(
    (t) =>
      !t.referenceRangeText ||
      t.referenceRangeText.trim() === "" ||
      t.referenceRangeText.toLowerCase().includes("not specified") ||
      t.referenceRangeText.toLowerCase().includes("none")
  );

  const outsideTests = validTests.filter(
    (t) => t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL"
  );

  // Sorting helper: Critical first, then marked, moderate, mild; secondary sort by deviation percentage
  const severityRank: Record<string, number> = {
    CRITICAL: 4,
    MARKED: 3,
    MODERATE: 2,
    MILD: 1,
    NONE: 0,
  };

  const getDeviationPercent = (t: TestResult): number => {
    if (t.numericValue === null || isNaN(t.numericValue)) return 0;
    if (t.parsedRange?.high && t.numericValue > t.parsedRange.high) {
      return (t.numericValue - t.parsedRange.high) / (t.parsedRange.high || 1);
    }
    if (t.parsedRange?.low && t.numericValue < t.parsedRange.low) {
      return (t.parsedRange.low - t.numericValue) / (t.parsedRange.low || 1);
    }
    return 0;
  };

  const sortAbnormals = (list: TestResult[]): TestResult[] => {
    return [...list].sort((a, b) => {
      const rankA = a.deviationLevel ? severityRank[a.deviationLevel] || 0 : 0;
      const rankB = b.deviationLevel ? severityRank[b.deviationLevel] || 0 : 0;
      if (rankB !== rankA) return rankB - rankA;
      return getDeviationPercent(b) - getDeviationPercent(a);
    });
  };

  const sortedHigh = sortAbnormals(highTestsRaw);
  const sortedLow = sortAbnormals(lowTestsRaw);

  // Plain English deviation description helper
  const getDeviationWord = (t: TestResult): string => {
    if (t.status === "HIGH") {
      if (t.deviationLevel === "MILD") return "slightly above";
      if (t.deviationLevel === "MARKED" || t.deviationLevel === "CRITICAL") return "well above";
      return "above";
    }
    if (t.status === "LOW") {
      if (t.deviationLevel === "MILD") return "slightly below";
      if (t.deviationLevel === "MARKED" || t.deviationLevel === "CRITICAL") return "well below";
      return "below";
    }
    return "within";
  };

  const formatResultBullet = (t: TestResult): SummaryBullet => {
    const formattedUnit = formatMedicalUnit(t.unit);
    const unitPart = formattedUnit ? ` ${formattedUnit}` : "";
    const devWord = getDeviationWord(t);
    const rangePart = t.referenceRangeText ? ` (${t.referenceRangeText})` : "";

    return {
      text: `${t.name}: ${t.value}${unitPart}, ${devWord} the report's range${rangePart}. Page ${t.pageNumber}.`,
      test: t,
    };
  };

  // 1. "About this report" bullets (3 to 4 bullets)
  const aboutBullets: string[] = [
    `Diagnostic report: ${input.reportLabel || "Laboratory pathology analysis"}.`,
    `${validTests.length} laboratory test results were read digitally from this report.`,
    `${outsideTests.length} results are outside the report's reference intervals${
      criticalTests.length > 0 ? `, with ${criticalTests.length} requiring immediate clinical attention` : ""
    }.`,
    `${noRangeTests.length} results have no reference range listed on this printed report.`,
  ];

  // 2. High & Low results
  const highResults: SummaryBullet[] = sortedHigh.map(formatResultBullet);
  const lowResults: SummaryBullet[] = sortedLow.map(formatResultBullet);

  // 3. "Other findings": Qualitative results that differ from printed expectation
  const otherFindings: SummaryBullet[] = validTests
    .filter(
      (t) =>
        t.parsedRange?.kind === "QUALITATIVE" &&
        (t.status === "HIGH" || t.status === "LOW" || t.status === "UNSPECIFIED")
    )
    .map((t) => ({
      text: `${t.name}: reported as "${t.value}" against expectation of "${t.referenceRangeText || "Negative/Absent"}". Page ${t.pageNumber}.`,
      test: t,
    }));

  // 4. "Couldn't read" bullets
  const couldntRead: string[] = [];
  if (unparsedRows.length > 0) {
    const pages = Array.from(new Set(unparsedRows.map((r) => r.pageNumber))).join(", ");
    const rowWord = unparsedRows.length === 1 ? "row" : "rows";
    couldntRead.push(`Could not clearly read ${unparsedRows.length} ${rowWord} on page ${pages} due to scan clarity. It was skipped instead of guessing.`);
  }
  if (scannedPages.length > 0) {
    const pages = scannedPages.join(", ");
    couldntRead.push(`Page ${pages} is a scanned image, so it could not be read digitally. Please review it directly with your doctor.`);
  }

  return {
    aboutBullets,
    highResults,
    lowResults,
    otherFindings,
    couldntRead,
    validTests,
    counts: {
      total: computePartitionCounts(validTests).totalRead,
      outside:
        computePartitionCounts(validTests).high +
        computePartitionCounts(validTests).low +
        computePartitionCounts(validTests).conflict +
        computePartitionCounts(validTests).qualitativeDiffers,
      within: computePartitionCounts(validTests).inRange,
      noRange: computePartitionCounts(validTests).noRangePrinted,
      critical: criticalTests.length,
      conflict: computePartitionCounts(validTests).conflict,
      qualitativeDiffers: computePartitionCounts(validTests).qualitativeDiffers,
      pending: computePartitionCounts(validTests).pending,
    },
  };
}
