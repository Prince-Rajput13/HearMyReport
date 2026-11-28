import { BriefingSentence, TestResult, UnparsedRow } from "../../types/domain";

export const DISCLAIMER_TEXT = "I explain what your report says. I am not a doctor.";

export const QA_PROMPT_TEXT = "You can now press the microphone button and ask questions about any test in your report.";

export function buildHeaderSentence(reportLabel?: string): string {
  const label = reportLabel || "diagnostic lab report";
  return `This is a ${label} with tests performed by the laboratory.`;
}

export function buildHeadlineCountsSentence(totalTests: number, abnormalCount: number, criticalCount: number): string {
  const normalCount = Math.max(0, totalTests - abnormalCount);
  if (abnormalCount === 0) {
    return `Of the ${totalTests} tests I could read, all ${totalTests} are within the report's normal range.`;
  }

  const criticalPart =
    criticalCount > 0
      ? `, including ${criticalCount} critical alert`
      : "";

  return `Of the ${totalTests} tests I could read, ${normalCount} are within the report's normal range and ${abnormalCount} are outside the range${criticalPart}.`;
}

export function buildSkippedRowsSentence(unparsedRows: UnparsedRow[]): string | null {
  if (unparsedRows.length === 0) return null;
  const count = unparsedRows.length;
  const pages = Array.from(new Set(unparsedRows.map((r) => r.pageNumber))).join(", ");
  const rowWord = count === 1 ? "row" : "rows";
  return `Note: ${count} ${rowWord} on page ${pages} could not be read clearly due to print quality.`;
}

export function buildCriticalAlertSentence(test: TestResult): string {
  return `First, an urgent result: your ${test.name} is ${test.value} ${test.unit}, which is marked critical on page ${test.pageNumber}.`;
}

export function buildFactualResultSentence(test: TestResult): string {
  const rangePart = test.referenceRangeText
    ? `The report's normal range is ${test.referenceRangeText}.`
    : "No reference interval is printed on this report.";

  const statusPart =
    test.status === "HIGH" || test.status === "LOW"
      ? `This result is ${test.status}, which is a ${test.deviationLevel || "noted"} deviation.`
      : test.status === "NORMAL"
      ? "This result is within the report's normal range."
      : "The status is unspecified on this report.";

  return `Your ${test.name} is ${test.value} ${test.unit}. ${rangePart} ${statusPart}`.trim();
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
  reportLabel?: string
): BriefingSentence[] {
  const sentences: BriefingSentence[] = [];
  let idx = 1;

  // 1. Disclaimer (always first)
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "DISCLAIMER",
    text: DISCLAIMER_TEXT,
    verified: true,
  });

  // 2. Report type/date header
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "HEADER",
    text: buildHeaderSentence(reportLabel),
    verified: true,
  });

  // 3. Honest Unreadable Content First: Skipped rows notice before counts and results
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
    text: buildHeadlineCountsSentence(tests.length, abnormalTests.length, criticalTests.length),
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

    // If age sensitive flag exists
    if (test.ageSensitive) {
      fullText = `${fullText} ${buildAgeSensitiveSentence()}`;
    }

    sentences.push({
      id: `briefing-${idx++}`,
      kind: "TEST_RESULT",
      text: fullText,
      testResultRef: test,
      verified: false,
    });
  }

  // 7. Q&A Prompt
  sentences.push({
    id: `briefing-${idx++}`,
    kind: "QA_PROMPT",
    text: QA_PROMPT_TEXT,
    verified: true,
  });

  return sentences;
}
