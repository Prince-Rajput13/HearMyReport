import { BriefingSentence, ReportMetadata, TestResult, UnparsedRow } from "../../types/domain";

export const DISCLAIMER_TEXT = "I explain what your report says. I am not a doctor.";

export const QA_PROMPT_TEXT = "You can now press the microphone button and ask questions about any test in your report.";

export function buildHeaderSentence(reportLabel?: string): string {
  const label = reportLabel || "diagnostic lab report";
  return `This is a ${label} with tests performed by the laboratory.`;
}

export function buildHeadlineCountsSentence(
  totalTests: number,
  abnormalCount: number,
  criticalCount: number,
  pendingCount: number = 0
): string {
  const normalCount = Math.max(0, totalTests - abnormalCount - pendingCount);
  if (abnormalCount === 0 && pendingCount === 0) {
    return `Of the ${totalTests} tests I could read, all ${totalTests} are within the report's normal range.`;
  }

  const criticalPart =
    criticalCount > 0
      ? `, including ${criticalCount} critical alert`
      : "";

  const pendingPart =
    pendingCount > 0
      ? `, with ${pendingCount} results still pending`
      : "";

  return `Of the ${totalTests} tests I could read, ${normalCount} are within the report's normal range and ${abnormalCount} are outside the range${criticalPart}${pendingPart}.`;
}

export function buildSkippedRowsSentence(unparsedRows: UnparsedRow[]): string | null {
  if (unparsedRows.length === 0) return null;
  const count = unparsedRows.length;
  const pages = Array.from(new Set(unparsedRows.map((r) => r.pageNumber))).join(", ");
  const rowWord = count === 1 ? "row" : "rows";
  return `I couldn't read ${count} ${rowWord} on page ${pages}. I skipped it instead of guessing.`;
}

export function buildScannedPagesSentence(scannedPages?: number[]): string | null {
  if (!scannedPages || scannedPages.length === 0) return null;
  const pages = scannedPages.join(", ");
  return `Page ${pages} is a scanned image, so I couldn't read it. Please check it with your doctor.`;
}

export function buildCriticalAlertSentence(test: TestResult): string {
  const displayName = test.canonicalName || test.name.replace(/\s*\([^)]*\)/g, "").trim();
  return `First, an urgent result: your ${displayName} is ${test.value} ${test.unit}, which is marked critical on page ${test.pageNumber}.`;
}

export function buildFactualResultSentence(test: TestResult): string {
  const displayName = test.canonicalName || test.name.replace(/\s*\([^)]*\)/g, "").trim();
  const unitPart = test.unit ? ` ${test.unit}` : "";

  // Headline tier range (e.g. "optimal range of under 100" or "range of 74 to 106")
  let rangePhrase = "the expected range";
  if (test.parsedRange?.headlineRangeText) {
    const hl = test.parsedRange.headlineRangeText;
    if (hl.includes("under") || hl.includes("above") || hl.includes("up to")) {
      rangePhrase = `the report's ${hl.replace(/^([a-z]+)\s+/, "$1 range of ")}`;
      if (!rangePhrase.includes("range")) {
        rangePhrase = `the report's range of ${hl}`;
      }
    } else {
      rangePhrase = `the report's range of ${hl.replace(/-/g, " to ")}`;
    }
  } else if (test.referenceRangeText) {
    const cleanRef = test.referenceRangeText.replace(/-/g, " to ").slice(0, 35);
    rangePhrase = `the report's range of ${cleanRef}`;
  }

  if (test.status === "HIGH") {
    let plainDeviation = "above";
    if (test.deviationLevel === "MILD") plainDeviation = "slightly above";
    else if (test.deviationLevel === "MODERATE") plainDeviation = "above";
    else if (test.deviationLevel === "MARKED" || test.deviationLevel === "CRITICAL") plainDeviation = "well above";

    return `Your ${displayName} is ${test.value}${unitPart}, ${plainDeviation} ${rangePhrase}.`;
  }

  if (test.status === "LOW") {
    let plainDeviation = "below";
    if (test.deviationLevel === "MILD") plainDeviation = "slightly below";
    else if (test.deviationLevel === "MODERATE") plainDeviation = "below";
    else if (test.deviationLevel === "MARKED" || test.deviationLevel === "CRITICAL") plainDeviation = "well below";

    return `Your ${displayName} is ${test.value}${unitPart}, ${plainDeviation} ${rangePhrase}.`;
  }

  if (test.status === "NORMAL") {
    return `Your ${displayName} is ${test.value}${unitPart}, within ${rangePhrase}.`;
  }

  return `Your ${displayName} is ${test.value}${unitPart}. The status is unspecified on this report.`;
}

export function buildExplanationFrame(
  testName: string,
  whatItMeasures: string | null,
  whatThisResultGenerallyMeans: string | null
): string {
  const measuresClause = whatItMeasures
    ? whatItMeasures.startsWith("measures") || whatItMeasures.startsWith("evaluates") || whatItMeasures.startsWith("checks")
      ? whatItMeasures
      : `measures ${whatItMeasures}`
    : "is an established medical diagnostic parameter";

  if (whatThisResultGenerallyMeans) {
    return `In general, ${testName} ${measuresClause}. A result in this direction ${whatThisResultGenerallyMeans}. Please discuss this with your doctor.`;
  }

  return `In general, ${testName} ${measuresClause}. Please discuss this with your doctor.`;
}

export function buildAgeSensitiveSentence(): string {
  return "Normal ranges for this test can differ by age, so your doctor will interpret it for your age group.";
}

// Order briefing items deterministically:
// Disclaimer -> Header -> Headline counts -> Skipped rows -> Critical Alerts -> Abnormal results (by deviation) -> Q&A prompt
export function assembleBriefingSentences(
  tests: TestResult[],
  unparsedRows: UnparsedRow[],
  reportLabel?: string,
  scannedPages?: number[],
  metadata?: ReportMetadata
): BriefingSentence[] {
  const sentences: BriefingSentence[] = [];
  let idx = 1;

  // 1. Report type/date header
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "HEADER",
    text: buildHeaderSentence(reportLabel),
    verified: true,
  });

  // 2. Pending results announcement (if report is interim or pending results exist)
  const pendingTests = tests.filter((t) => t.status === "RESULT_PENDING");
  if (pendingTests.length > 0) {
    const isInterim = metadata?.status === "Interim";
    const pendingText = isInterim
      ? `This report is marked Interim and ${pendingTests.length} results are not in it yet.`
      : `${pendingTests.length} results in this report are still pending from the laboratory.`;
    sentences.push({
      id: `briefing-${idx++}`,
      kind: "HEADER",
      text: pendingText,
      verified: true,
    });
  }

  // 3. Honest Unreadable Content First: Scanned pages and skipped rows notice
  const scannedText = buildScannedPagesSentence(scannedPages);
  if (scannedText) {
    sentences.push({
      id: `briefing-${idx++}`,
      kind: "SKIPPED",
      text: scannedText,
      verified: true,
    });
  }

  const skippedText = buildSkippedRowsSentence(unparsedRows);
  if (skippedText) {
    sentences.push({
      id: `briefing-${idx++}`,
      kind: "SKIPPED",
      text: skippedText,
      verified: true,
    });
  }

  // 4. Headline counts ("Of the [N] tests I could read...")
  const abnormalTests = tests.filter((t) => t.status === "HIGH" || t.status === "LOW");
  const criticalTests = tests.filter((t) => t.deviationLevel === "CRITICAL");
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "COUNTS",
    text: buildHeadlineCountsSentence(tests.length, abnormalTests.length, criticalTests.length, pendingTests.length),
    verified: true,
  });

  // 5. Critical Alerts
  for (const crit of criticalTests) {
    sentences.push({
      id: `briefing-${idx++}`,
      kind: "ALERT",
      text: buildCriticalAlertSentence(crit),
      testResultRef: crit,
      verified: false,
    });
  }

  // 6. Abnormal Results sorted by severity: CRITICAL > MARKED > MODERATE > MILD
  const severityRank: Record<string, number> = {
    CRITICAL: 4,
    MARKED: 3,
    MODERATE: 2,
    MILD: 1,
  };

  const sortedAbnormals = [...abnormalTests].sort((a, b) => {
    const rankA = a.deviationLevel ? severityRank[a.deviationLevel] || 0 : 0;
    const rankB = b.deviationLevel ? severityRank[b.deviationLevel] || 0 : 0;
    return rankB - rankA;
  });

  for (const test of sortedAbnormals) {
    // Factual statement
    let fullText = buildFactualResultSentence(test);

    // If age straddle note exists
    if (test.ageStraddleNote) {
      fullText = `${fullText} ${test.ageStraddleNote}`;
    }

    sentences.push({
      id: `briefing-${idx++}`,
      kind: "TEST_RESULT",
      text: fullText,
      testResultRef: test,
      verified: false,
    });
  }

  // Say the age note ONCE after the last abnormal result if any abnormal test is age-sensitive
  const hasAgeSensitiveAbnormal = sortedAbnormals.some((t) => t.ageSensitive);
  if (hasAgeSensitiveAbnormal) {
    sentences.push({
      id: `briefing-${idx++}`,
      kind: "HEADER",
      text: buildAgeSensitiveSentence(),
      verified: true,
    });
  }

  // 7. Q&A Prompt
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "QA_PROMPT",
    text: QA_PROMPT_TEXT,
    verified: true,
  });

  // 8. Mandatory clinical disclaimer (last spoken sentence)
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "DISCLAIMER",
    text: DISCLAIMER_TEXT,
    verified: true,
  });

  return sentences;
}
