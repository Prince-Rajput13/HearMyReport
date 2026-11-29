// server-only: calls Gemini LLM provider for narrated briefing; never import from client components.
import { GoogleGenAI } from "@google/genai";
import { BANNED_MEDICAL_WORDS_REGEX } from "@/config/clinical-rules";
import { GEMINI_LLM_MODEL } from "@/config/models";
import {
  BriefingParagraph,
  BriefingParagraphKind,
  BriefingSentence,
  computePartitionCounts,
  ReportMetadata,
  TestResult,
  UnparsedRow,
} from "@/types/domain";
import { getHeadlineRangeDisplay } from "../pdf/parse-ranges";
import { normalizeForSpeech } from "../voice/normalizer";
import { escapeRegExp } from "../voice/verify";
import { inferClinicalPanel } from "./panel";
import { sanitizeMedicalText } from "./sanitizer";
import {
  assembleBriefingSentences,
  buildFactualResultSentence,
  DISCLAIMER_TEXT,
  formatPagesList,
  formatSpokenValue,
} from "./templates";

export interface RAGBriefingInput {
  tests: TestResult[];
  unparsedRows: UnparsedRow[];
  reportLabel: string;
  scannedPages?: number[];
  metadata?: ReportMetadata;
}

export interface DeidentifiedTestFact {
  id: string;
  cleanName: string;
  value: string;
  unit: string;
  headlineRangeText: string;
  status: string;
  deviationWording: string;
  page: number;
  panel: string;
  ageSensitive: boolean;
  templateSentence: string;
}

export interface DeidentifiedFactsPacket {
  counts: {
    totalResults: number;
    inRange: number;
    outsideRange: number;
    high: number;
    low: number;
    critical: number;
    noRangePrinted: number;
    pending: number;
    notIncludedLines: number;
  };
  pageCount: number;
  reportStatus: "Interim" | "Final";
  notIncludedPages: number[];
  tests: DeidentifiedTestFact[];
}

const VALID_PARAGRAPH_KINDS: BriefingParagraphKind[] = [
  "overview",
  "attention",
  "above",
  "below",
  "within",
  "no_range",
  "not_included",
  "closing",
];

const MAX_WORDS_PER_PARAGRAPH = 220;

const REASSURANCE_PHRASES_REGEX =
  /\b(nothing to worry|no need to worry|all clear|completely healthy|totally fine|don't worry|do not worry|you are fine|you're fine)\b/i;

function getDeviationWording(t: TestResult): string {
  if (t.deviationLevel === "CRITICAL") {
    return t.status === "LOW" ? "critically low" : "critically high";
  }
  if (t.status === "HIGH") {
    if (t.deviationLevel === "MILD") return "slightly above";
    if (t.deviationLevel === "MARKED") return "well above";
    return "above";
  }
  if (t.status === "LOW") {
    if (t.deviationLevel === "MILD") return "slightly below";
    if (t.deviationLevel === "MARKED") return "well below";
    return "below";
  }
  if (t.status === "NORMAL") return "within range";
  if (t.status === "RESULT_PENDING") return "pending";
  return "no range printed";
}

function cleanTestDisplayName(t: TestResult): string {
  return (t.canonicalName || t.name).replace(/\s*\([^)]*\)/g, "").trim();
}

export function buildDeidentifiedFactsPacket(
  tests: TestResult[],
  unparsedRows: UnparsedRow[],
  scannedPages: number[] = [],
  metadata?: ReportMetadata,
  totalPagesOverride?: number
): {
  packet: DeidentifiedFactsPacket;
  testsById: Map<string, TestResult>;
  testIdsByName: Map<string, string>;
} {
  const totalPages =
    totalPagesOverride ||
    Math.max(
      ...tests.map((t) => t.pageNumber),
      ...unparsedRows.map((r) => r.pageNumber),
      ...(scannedPages || []),
      1
    );

  const partition = computePartitionCounts(tests);
  const criticalCount = tests.filter((t) => t.deviationLevel === "CRITICAL").length;
  const outsideRange =
    partition.high + partition.low + partition.conflict + partition.qualitativeDiffers;
  const notIncludedPages = Array.from(
    new Set([...unparsedRows.map((r) => r.pageNumber), ...(scannedPages || [])])
  ).sort((a, b) => a - b);

  const testsById = new Map<string, TestResult>();
  const testIdsByName = new Map<string, string>();
  const factTests: DeidentifiedTestFact[] = [];

  tests.forEach((t, idx) => {
    const id = `t${idx + 1}`;
    testsById.set(id, t);
    testIdsByName.set(t.name.toLowerCase(), id);
    if (t.canonicalName) {
      testIdsByName.set(t.canonicalName.toLowerCase(), id);
    }

    const headlineRange =
      getHeadlineRangeDisplay(t.parsedRange, t.referenceRangeText) ||
      t.referenceRangeText ||
      "Not listed";

    factTests.push({
      id,
      cleanName: cleanTestDisplayName(t),
      value: String(t.value),
      unit: t.unit,
      headlineRangeText: headlineRange,
      status: t.status,
      deviationWording: getDeviationWording(t),
      page: t.pageNumber,
      panel: t.panel || inferClinicalPanel(t.name, t.canonicalName),
      ageSensitive: t.ageSensitive,
      templateSentence: buildFactualResultSentence(t),
    });
  });

  return {
    packet: {
      counts: {
        totalResults: partition.totalRead,
        inRange: partition.inRange,
        outsideRange,
        high: partition.high,
        low: partition.low,
        critical: criticalCount,
        noRangePrinted: partition.noRangePrinted,
        pending: partition.pending,
        notIncludedLines: unparsedRows.length,
      },
      pageCount: totalPages,
      reportStatus: metadata?.status === "Interim" ? "Interim" : "Final",
      notIncludedPages,
      tests: factTests,
    },
    testsById,
    testIdsByName,
  };
}

const PANEL_TRANSITIONS = [
  "Starting with",
  "Looking at",
  "Moving to",
  "Next, in",
  "For",
];

function formatPanelTestsSpoken(
  panelName: string,
  items: Array<{ id: string; test: TestResult }>,
  directionWord: "above" | "below",
  transitionIdx: number
): string {
  const opener = PANEL_TRANSITIONS[transitionIdx % PANEL_TRANSITIONS.length];
  const panelLower = panelName.toLowerCase();

  // Check if all items share a unit so we can phrase smoothly without robotic repetition
  const uniqueUnits = Array.from(
    new Set(items.map((x) => x.test.unit.trim()).filter(Boolean))
  );
  const sharedUnit = items.length > 1 && uniqueUnits.length === 1 ? uniqueUnits[0] : null;

  const itemPhrases = items.map(({ test }, idx) => {
    const name = cleanTestDisplayName(test);
    const val = formatSpokenValue(test.value);
    const unitStr = sharedUnit
      ? idx === 0
        ? ` ${sharedUnit}`
        : ""
      : test.unit
      ? ` ${test.unit}`
      : "";
    const hl = getHeadlineRangeDisplay(test.parsedRange, test.referenceRangeText);
    const rangeStr = hl ? `, against ${hl.replace(/-/g, " to ")}` : "";
    const dev = getDeviationWording(test);
    return `${name} is ${val}${unitStr}, which is ${dev} the range${rangeStr}`;
  });

  if (items.length > 1) {
    return `${opener} your ${panelLower} panel, ${items.length} results are ${directionWord} range. ${itemPhrases.join(". ")}.`;
  }
  return `${opener} ${panelLower}, ${itemPhrases[0]}.`;
}

/**
 * Groups items into dynamic panel-based paragraphs (keeping each paragraph <= ~180 words).
 */
function buildPanelGroupedParagraphs(
  items: Array<{ id: string; test: TestResult }>,
  kind: "above" | "below",
  appendAgeNote: boolean
): BriefingParagraph[] {
  if (items.length === 0) return [];

  const directionWord = kind === "above" ? "above" : "below";
  const byPanel = new Map<string, Array<{ id: string; test: TestResult }>>();
  for (const item of items) {
    const panel = item.test.panel || inferClinicalPanel(item.test.name, item.test.canonicalName);
    const list = byPanel.get(panel) || [];
    list.push(item);
    byPanel.set(panel, list);
  }

  const panelEntries = Array.from(byPanel.entries());
  const out: BriefingParagraph[] = [];
  let currentChunks: string[] = [];
  let currentIds: string[] = [];
  let currentWords = 0;
  let transitionIdx = 0;

  const flush = (isLast: boolean) => {
    if (currentChunks.length === 0) return;
    let text = currentChunks.join(" ").trim();
    if (isLast && appendAgeNote) {
      text = `${text} Normal ranges for some of these tests can differ by age.`;
    }
    const paraNum = out.length + 1;
    out.push({
      id: `para-${kind}-${paraNum}`,
      kind,
      text,
      spokenText: normalizeForSpeech(text),
      testIds: [...currentIds],
      source: "template",
      verified: true,
    });
    currentChunks = [];
    currentIds = [];
    currentWords = 0;
  };

  panelEntries.forEach(([panelName, panelItems], idx) => {
    const chunk = formatPanelTestsSpoken(panelName, panelItems, directionWord, transitionIdx++);
    const chunkWords = chunk.split(/\s+/).filter(Boolean).length;

    if (currentChunks.length > 0 && currentWords + chunkWords > 170) {
      flush(false);
    }

    currentChunks.push(chunk);
    currentIds.push(...panelItems.map((x) => x.id));
    currentWords += chunkWords;

    if (idx === panelEntries.length - 1) {
      flush(true);
    }
  });

  return out;
}

/**
 * Builds dynamic, panel-grouped paragraphs from templates.
 * Typically yields 4-10 natural paragraphs depending on report complexity.
 */
export function buildDeterministicBriefingParagraphs(
  tests: TestResult[],
  unparsedRows: UnparsedRow[],
  reportLabel?: string,
  scannedPages: number[] = [],
  metadata?: ReportMetadata,
  totalPagesOverride?: number
): BriefingParagraph[] {
  const { packet, testsById } = buildDeidentifiedFactsPacket(
    tests,
    unparsedRows,
    scannedPages,
    metadata,
    totalPagesOverride
  );

  const paragraphs: BriefingParagraph[] = [];
  const allPaired = Array.from(testsById.entries()).map(([id, test]) => ({ id, test }));

  const criticalItems = allPaired.filter((x) => x.test.deviationLevel === "CRITICAL");
  const highItems = allPaired.filter(
    (x) => x.test.status === "HIGH" && x.test.deviationLevel !== "CRITICAL"
  );
  const lowItems = allPaired.filter(
    (x) => x.test.status === "LOW" && x.test.deviationLevel !== "CRITICAL"
  );
  const normalItems = allPaired.filter((x) => x.test.status === "NORMAL");
  const noRangeItems = allPaired.filter(
    (x) =>
      x.test.status === "UNSPECIFIED" ||
      !x.test.referenceRangeText ||
      x.test.status === "RESULT_PENDING"
  );

  // 1. Overview paragraph
  const interimNote =
    packet.reportStatus === "Interim"
      ? " This report is marked interim, so some pending results may follow."
      : "";
  const noRangeNote =
    packet.counts.noRangePrinted > 0
      ? ` Another ${packet.counts.noRangePrinted} do not list a reference range.`
      : "";
  const overviewText =
    packet.counts.outsideRange === 0
      ? `This report has ${packet.counts.totalResults} results across ${packet.pageCount} pages. All ${packet.counts.inRange} tests with ranges are within the lab's normal range.${noRangeNote}${interimNote}`
      : `This report has ${packet.counts.totalResults} results across ${packet.pageCount} pages. ${packet.counts.inRange} are within the lab's range, and ${packet.counts.outsideRange} are outside.${noRangeNote}${interimNote}`;

  paragraphs.push({
    id: "para-overview",
    kind: "overview",
    text: overviewText.trim(),
    spokenText: normalizeForSpeech(overviewText),
    testIds: [],
    source: "template",
    verified: true,
  });

  // 2. Attention paragraph (critical tests only; omit page numbers)
  if (criticalItems.length > 0) {
    const critParts = criticalItems.map(({ test }) => {
      const name = cleanTestDisplayName(test);
      const val = formatSpokenValue(test.value);
      const unit = test.unit ? ` ${test.unit}` : "";
      const dirWord = test.status === "LOW" ? "well below range" : "well above range";
      return `First, an important result: your ${name} is ${val}${unit}, which is ${dirWord} and marked critical.`;
    });
    const attentionText = `${critParts.join(" ")} Please contact your doctor soon.`;

    paragraphs.push({
      id: "para-attention",
      kind: "attention",
      text: attentionText,
      spokenText: normalizeForSpeech(attentionText),
      testIds: criticalItems.map((x) => x.id),
      source: "template",
      verified: true,
    });
  }

  const anyAbnormalAgeSensitive = [...highItems, ...lowItems].some((x) => x.test.ageSensitive);

  // 3. Dynamic panel-grouped "above" paragraphs (non-critical HIGH)
  if (highItems.length > 0) {
    const aboveParagraphs = buildPanelGroupedParagraphs(
      highItems,
      "above",
      anyAbnormalAgeSensitive && lowItems.length === 0
    );
    paragraphs.push(...aboveParagraphs);
  }

  // 4. Dynamic panel-grouped "below" paragraphs (non-critical LOW)
  if (lowItems.length > 0) {
    const belowParagraphs = buildPanelGroupedParagraphs(
      lowItems,
      "below",
      anyAbnormalAgeSensitive
    );
    paragraphs.push(...belowParagraphs);
  }

  // 5. Within-range summary paragraph when normal results exist
  if (normalItems.length > 0) {
    const withinSample = normalItems
      .slice(0, 3)
      .map((x) => cleanTestDisplayName(x.test))
      .join(", ");
    const withinText =
      normalItems.length > 3
        ? `On the reassuring side, ${normalItems.length} results—including ${withinSample}, and others—are within the lab's expected intervals.`
        : `Your remaining ${normalItems.length} measured results with ranges—${withinSample}—are within the lab's expected intervals.`;
    paragraphs.push({
      id: "para-within",
      kind: "within",
      text: withinText,
      spokenText: normalizeForSpeech(withinText),
      testIds: [],
      source: "template",
      verified: true,
    });
  }

  // 6. No-range printed summary when applicable
  if (noRangeItems.length > 0) {
    const noRangeText = `${noRangeItems.length} entries in this report did not list a printed reference range, so you can review those together with your doctor.`;
    paragraphs.push({
      id: "para-no-range",
      kind: "no_range",
      text: noRangeText,
      spokenText: normalizeForSpeech(noRangeText),
      testIds: [],
      source: "template",
      verified: true,
    });
  }

  // 7. Not included paragraph (only paragraph allowed to mention page numbers)
  if (packet.notIncludedPages.length > 0) {
    const pagesText = formatPagesList(packet.notIncludedPages);
    const notIncText = `Some lines on ${pagesText} could not be matched to a test, so they are not in this briefing. Please check those pages in your original report.`;
    paragraphs.push({
      id: "para-not-included",
      kind: "not_included",
      text: notIncText,
      spokenText: normalizeForSpeech(notIncText),
      testIds: [],
      source: "template",
      verified: true,
    });
  }

  // 8. Closing paragraph
  const closingText = `Please discuss these results with your doctor, who can interpret them alongside your health history. Whenever you're ready, you can ask questions about any test below. ${DISCLAIMER_TEXT}`;
  paragraphs.push({
    id: "para-closing",
    kind: "closing",
    text: closingText,
    spokenText: normalizeForSpeech(closingText),
    testIds: [],
    source: "template",
    verified: true,
  });

  return paragraphs;
}

interface RawLlmParagraph {
  kind: BriefingParagraphKind;
  text: string;
  testIds?: string[];
}

function extractNumbers(str: string): string[] {
  const withoutCommas = str.replace(/(?<=\d),(?=\d{3}\b)/g, "");
  return withoutCommas.match(/\b\d+(?:\.\d+)?\b/g) || [];
}

function stripAllowedTestNameDigits(text: string, tests: TestResult[]): string {
  let cleaned = text;
  const commonTokens = [
    /\bvitamin\s*b\s*12\b/gi,
    /\bb\s*12\b/gi,
    /\bhba1c\b/gi,
    /\bhaemoglobin\s*a1c\b/gi,
    /\bhemoglobin\s*a1c\b/gi,
    /\bhb\s*a2\b/gi,
    /\bp2\s*peak\b/gi,
    /\bp3\s*peak\b/gi,
    /\bt3\b/gi,
    /\bt4\b/gi,
    /\bft3\b/gi,
    /\bft4\b/gi,
    /\bd3\b/gi,
    /\b25-oh\b/gi,
    /\b112\b/gi,
  ];
  for (const tok of commonTokens) {
    cleaned = cleaned.replace(tok, " ");
  }
  for (const t of tests) {
    const clean = cleanTestDisplayName(t);
    if (/\d/.test(clean)) {
      cleaned = cleaned.replace(new RegExp(escapeRegExp(clean), "gi"), " ");
    }
  }
  return cleaned;
}

export function verifyNarratedParagraphs(
  rawParagraphs: RawLlmParagraph[],
  packet: DeidentifiedFactsPacket,
  testsById: Map<string, TestResult>
): { valid: boolean; errors: string[]; paragraphErrors: Map<number, string[]> } {
  const errors: string[] = [];
  const paragraphErrors = new Map<number, string[]>();

  if (!Array.isArray(rawParagraphs) || rawParagraphs.length === 0) {
    errors.push("No paragraphs returned.");
    return { valid: false, errors, paragraphErrors };
  }

  const allowedCountStrings = new Set<string>([
    String(packet.counts.totalResults),
    String(packet.counts.inRange),
    String(packet.counts.outsideRange),
    String(packet.counts.high),
    String(packet.counts.low),
    String(packet.counts.critical),
    String(packet.counts.noRangePrinted),
    String(packet.counts.pending),
    String(packet.counts.notIncludedLines),
    String(packet.pageCount),
    String(packet.notIncludedPages.length),
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
  ]);

  const seenAbnormalIds = new Map<string, number>();

  rawParagraphs.forEach((p, idx) => {
    const pErrs: string[] = [];
    const text = (p.text || "").trim();

    if (!VALID_PARAGRAPH_KINDS.includes(p.kind)) {
      pErrs.push(`Invalid paragraph kind "${p.kind}".`);
    }
    if (!text) {
      pErrs.push(`Paragraph ${idx + 1} (${p.kind}) is empty.`);
    }

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (wordCount > MAX_WORDS_PER_PARAGRAPH) {
      pErrs.push(
        `Paragraph ${idx + 1} (${p.kind}) has ${wordCount} words (max ${MAX_WORDS_PER_PARAGRAPH}).`
      );
    }

    if (/[*_`#]/.test(text)) {
      pErrs.push(`Paragraph ${idx + 1} (${p.kind}) contains markdown formatting.`);
    }

    if (BANNED_MEDICAL_WORDS_REGEX.test(text)) {
      const m = text.match(BANNED_MEDICAL_WORDS_REGEX);
      pErrs.push(
        `Paragraph ${idx + 1} (${p.kind}) contains banned medical/advice phrase "${m?.[0]}".`
      );
    }
    if (REASSURANCE_PHRASES_REGEX.test(text)) {
      const m = text.match(REASSURANCE_PHRASES_REGEX);
      pErrs.push(
        `Paragraph ${idx + 1} (${p.kind}) contains disallowed reassurance phrase "${m?.[0]}".`
      );
    }

    if (p.kind !== "not_included" && /\b(?:page|pages|pg)\s+\d+/i.test(text)) {
      pErrs.push(
        `Paragraph ${idx + 1} (${p.kind}) reads a page number; page numbers are only allowed in not_included.`
      );
    }

    const allowedNumbers = new Set<string>(allowedCountStrings);
    const listedTests: TestResult[] = [];

    if (p.kind === "not_included") {
      for (const pg of packet.notIncludedPages) {
        allowedNumbers.add(String(pg));
      }
    }

    for (const tid of p.testIds || []) {
      const t = testsById.get(tid);
      if (!t) {
        pErrs.push(`Paragraph ${idx + 1} references unknown testId "${tid}".`);
        continue;
      }
      listedTests.push(t);

      for (const n of extractNumbers(String(t.value))) {
        allowedNumbers.add(n);
      }
      if (t.parsedRange?.low !== undefined) allowedNumbers.add(String(t.parsedRange.low));
      if (t.parsedRange?.high !== undefined) allowedNumbers.add(String(t.parsedRange.high));
      if (t.parsedRange?.limit !== undefined) allowedNumbers.add(String(t.parsedRange.limit));
      for (const n of extractNumbers(t.referenceRangeText || "")) {
        allowedNumbers.add(n);
      }
      const hl = getHeadlineRangeDisplay(t.parsedRange, t.referenceRangeText);
      if (hl) {
        for (const n of extractNumbers(hl)) {
          allowedNumbers.add(n);
        }
      }

      if (t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL") {
        seenAbnormalIds.set(tid, (seenAbnormalIds.get(tid) || 0) + 1);

        const textNoCommas = text.replace(/(?<=\d),(?=\d{3}\b)/g, "");
        const valRegex = new RegExp(`\\b${escapeRegExp(String(t.value))}\\b`, "i");
        if (!valRegex.test(textNoCommas)) {
          pErrs.push(
            `Paragraph ${idx + 1} (${p.kind}) lists ${t.name} without its exact value "${t.value}".`
          );
        }

        if (p.kind === "above" && t.status !== "HIGH") {
          pErrs.push(
            `Paragraph ${idx + 1} (above) includes non-HIGH test "${t.name}" (${t.status}).`
          );
        }
        if (p.kind === "below" && t.status !== "LOW") {
          pErrs.push(
            `Paragraph ${idx + 1} (below) includes non-LOW test "${t.name}" (${t.status}).`
          );
        }
      }
    }

    const stripped = stripAllowedTestNameDigits(text, listedTests);
    const foundNums = extractNumbers(stripped);
    for (const num of foundNums) {
      if (!allowedNumbers.has(num)) {
        pErrs.push(`Paragraph ${idx + 1} (${p.kind}) contains ungrounded number "${num}".`);
      }
    }

    const lowerText = text.toLowerCase();
    if (p.kind === "above") {
      if (!/\b(above|higher|high|elevated)\b/i.test(lowerText)) {
        pErrs.push(`Paragraph ${idx + 1} (above) lacks high/above direction wording.`);
      }
      if (/\b(below|lower|low|reduced|decreased)\b/i.test(lowerText)) {
        pErrs.push(`Paragraph ${idx + 1} (above) contains opposite low/below direction wording.`);
      }
    } else if (p.kind === "below") {
      if (!/\b(below|lower|low|reduced|decreased)\b/i.test(lowerText)) {
        pErrs.push(`Paragraph ${idx + 1} (below) lacks low/below direction wording.`);
      }
      if (/\b(above|higher|high|elevated|increased)\b/i.test(lowerText)) {
        pErrs.push(
          `Paragraph ${idx + 1} (below) contains opposite high/above direction wording.`
        );
      }
    } else if (p.kind === "attention" && listedTests.length > 0) {
      const hasHigh = listedTests.some((t) => t.status === "HIGH");
      const hasLow = listedTests.some((t) => t.status === "LOW");
      if (hasHigh && !hasLow && !/\b(above|higher|high|elevated|critical)\b/i.test(lowerText)) {
        pErrs.push(`Paragraph ${idx + 1} (attention) lacks high/above direction wording.`);
      }
      if (hasLow && !hasHigh && !/\b(below|lower|low|reduced|critical)\b/i.test(lowerText)) {
        pErrs.push(`Paragraph ${idx + 1} (attention) lacks low/below direction wording.`);
      }
    }

    if (pErrs.length > 0) {
      paragraphErrors.set(idx, pErrs);
      errors.push(...pErrs);
    }
  });

  // Check every abnormal test appears in exactly one paragraph
  for (const fact of packet.tests) {
    const isAbnormal =
      fact.status === "HIGH" ||
      fact.status === "LOW" ||
      fact.deviationWording.includes("critically");
    if (!isAbnormal) continue;
    const count = seenAbnormalIds.get(fact.id) || 0;
    if (count === 0) {
      errors.push(`Abnormal test "${fact.cleanName}" (${fact.id}) is missing from all paragraphs.`);
    } else if (count > 1) {
      errors.push(
        `Abnormal test "${fact.cleanName}" (${fact.id}) appears in ${count} paragraphs (must appear once).`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    paragraphErrors,
  };
}

async function requestGeminiNarratedParagraphs(
  client: GoogleGenAI,
  packet: DeidentifiedFactsPacket,
  retryErrors?: string[]
): Promise<RawLlmParagraph[] | null> {
  const systemInstruction = `You are a calm, warm nurse reading a lab report to a patient.
Write in second person ("you", "your"), using plain words and short, natural sentences. Contractions are allowed. Vary your sentence openers and use natural transitions between panels (for example, "Starting with your blood sugar...", "Looking at your cholesterol panel...", "Moving to your vitamin levels...") so the briefing sounds like a caring nurse speaking aloud. Never make jokes.
Group outside-range results naturally by clinical panel (e.g., Blood Count, Lipid Profile, Blood Sugar, Liver, Kidney, Vitamins, Other), presenting the most important findings first. Multiple paragraphs of kind "above" or "below" are encouraged when a report has multiple panels, with up to 180-220 words per paragraph. Where natural and clear, you may group shared units cleanly across a panel without dropping any test's exact value.
Use ONLY the facts given in the JSON packet: never add numbers, tests, causes, or clinical meanings. No diagnosis, no medical advice, and no reassurance phrases such as "nothing to worry about".
Do NOT read page numbers except in the paragraph about lines that were not included ("not_included").
Close by suggesting they discuss the results with their doctor and inviting questions. Include no markdown symbols (*, _, #, \`).

Output strict JSON with key "paragraphs":
{
  "paragraphs": [
    { "kind": "overview" | "attention" | "above" | "below" | "within" | "no_range" | "not_included" | "closing", "text": "...", "testIds": ["t1"] }
  ]
}

Rules:
- Omit any kind with nothing to say.
- Use as many logical panel paragraphs as needed (typically 4 to 10 paragraphs), each under 220 words.
- Every abnormal test (HIGH, LOW, or CRITICAL) MUST appear in exactly one paragraph, with its exact ID in "testIds" and exact value in "text".
- Put critical alerts in "attention". Put non-critical high tests in "above" (using words like above/higher). Put non-critical low tests in "below" (using words like below/lower).`;

  const userContent = `De-identified Lab Report Facts Packet:
${JSON.stringify(packet, null, 2)}
${
  retryErrors && retryErrors.length > 0
    ? `\nPREVIOUS OUTPUT FAILED VERIFICATION. Fix all of these issues strictly:\n- ${retryErrors.join("\n- ")}`
    : ""
}`;

  const response = await client.models.generateContent({
    model: GEMINI_LLM_MODEL,
    contents: [{ role: "user", parts: [{ text: userContent }] }],
    config: {
      systemInstruction,
      temperature: 0.3,
      responseMimeType: "application/json",
      responseSchema: {
        type: "object",
        properties: {
          paragraphs: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: {
                  type: "string",
                  enum: VALID_PARAGRAPH_KINDS,
                },
                text: { type: "string" },
                testIds: {
                  type: "array",
                  items: { type: "string" },
                },
              },
              required: ["kind", "text", "testIds"],
            },
          },
        },
        required: ["paragraphs"],
      },
    },
  });

  const responseText = response.text?.trim();
  if (!responseText) return null;

  const parsed = JSON.parse(responseText);
  if (!parsed?.paragraphs || !Array.isArray(parsed.paragraphs)) {
    return null;
  }

  return parsed.paragraphs.map((p: any) => ({
    kind: p.kind,
    text: sanitizeMedicalText(String(p.text || "")),
    testIds: Array.isArray(p.testIds) ? p.testIds.map(String) : [],
  }));
}

/**
 * Generates dynamic, panel-grouped narrated briefing paragraphs via Gemini
 * (with 1 error-guided retry and per-paragraph deterministic fallback),
 * alongside deterministic template sentences used as grounding and History "Facts".
 */
export async function generateNarratedBriefing(
  input: RAGBriefingInput
): Promise<{ paragraphs: BriefingParagraph[]; templateSentences: BriefingSentence[] }> {
  const { tests, unparsedRows, reportLabel, scannedPages = [], metadata } = input;

  const totalPages = Math.max(
    ...tests.map((t) => t.pageNumber),
    ...unparsedRows.map((r) => r.pageNumber),
    ...(scannedPages || []),
    1
  );

  const templateSentences = assembleBriefingSentences(
    tests,
    unparsedRows,
    reportLabel,
    scannedPages,
    metadata,
    totalPages
  );

  const deterministicParagraphs = buildDeterministicBriefingParagraphs(
    tests,
    unparsedRows,
    reportLabel,
    scannedPages,
    metadata,
    totalPages
  );

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      paragraphs: deterministicParagraphs,
      templateSentences,
    };
  }

  const { packet, testsById } = buildDeidentifiedFactsPacket(
    tests,
    unparsedRows,
    scannedPages,
    metadata,
    totalPages
  );

  try {
    const client = new GoogleGenAI({ apiKey });

    let candidate = await requestGeminiNarratedParagraphs(client, packet);
    if (!candidate) {
      return { paragraphs: deterministicParagraphs, templateSentences };
    }

    let check = verifyNarratedParagraphs(candidate, packet, testsById);

    if (!check.valid) {
      console.warn("[NarratedBriefing] Attempt 1 rejected, retrying once:", check.errors);
      const retryCandidate = await requestGeminiNarratedParagraphs(client, packet, check.errors);
      if (retryCandidate) {
        candidate = retryCandidate;
        check = verifyNarratedParagraphs(candidate, packet, testsById);
      }
    }

    if (check.valid) {
      const llmParagraphs: BriefingParagraph[] = candidate.map((p, idx) => ({
        id: `para-${p.kind}-${idx + 1}`,
        kind: p.kind,
        text: p.text,
        spokenText: normalizeForSpeech(p.text),
        testIds: p.testIds || [],
        source: "llm",
        verified: true,
      }));

      return {
        paragraphs: llmParagraphs,
        templateSentences,
      };
    }

    // Per-paragraph fallback: retain every valid LLM paragraph, replace only failed paragraphs/kinds
    console.warn(
      "[NarratedBriefing] Retry had errors; applying per-paragraph fallback:",
      check.errors
    );

    const validLlmParagraphs: BriefingParagraph[] = [];
    const coveredAbnormalIds = new Set<string>();

    candidate.forEach((p, idx) => {
      if (check.paragraphErrors.has(idx)) return;
      // Avoid duplicate abnormal IDs across kept paragraphs
      const pTestIds = p.testIds || [];
      const hasDup = pTestIds.some((tid) => coveredAbnormalIds.has(tid));
      if (hasDup) return;

      pTestIds.forEach((tid) => coveredAbnormalIds.add(tid));
      validLlmParagraphs.push({
        id: `para-${p.kind}-${idx + 1}`,
        kind: p.kind,
        text: p.text,
        spokenText: normalizeForSpeech(p.text),
        testIds: pTestIds,
        source: "llm",
        verified: true,
      });
    });

    // Identify any abnormal tests not covered by valid LLM paragraphs and fall back for them cleanly
    const missingHighItems: Array<{ id: string; test: TestResult }> = [];
    const missingLowItems: Array<{ id: string; test: TestResult }> = [];
    const missingCriticalItems: Array<{ id: string; test: TestResult }> = [];

    for (const [tid, t] of testsById.entries()) {
      if (coveredAbnormalIds.has(tid)) continue;
      if (t.deviationLevel === "CRITICAL") {
        missingCriticalItems.push({ id: tid, test: t });
      } else if (t.status === "HIGH") {
        missingHighItems.push({ id: tid, test: t });
      } else if (t.status === "LOW") {
        missingLowItems.push({ id: tid, test: t });
      }
    }

    const resultParagraphs: BriefingParagraph[] = [];
    const pushKindOrDeterministic = (kind: BriefingParagraphKind) => {
      const llmForKind = validLlmParagraphs.filter((p) => p.kind === kind);
      if (llmForKind.length > 0) {
        resultParagraphs.push(...llmForKind);
      } else {
        const detForKind = deterministicParagraphs.filter((p) => p.kind === kind);
        resultParagraphs.push(...detForKind);
      }
    };

    pushKindOrDeterministic("overview");

    if (missingCriticalItems.length > 0) {
      const detCrit = deterministicParagraphs.filter((p) => p.kind === "attention");
      resultParagraphs.push(...detCrit);
    } else {
      resultParagraphs.push(...validLlmParagraphs.filter((p) => p.kind === "attention"));
    }

    // Above: valid LLM "above" + deterministic paragraphs for any missing high items
    resultParagraphs.push(...validLlmParagraphs.filter((p) => p.kind === "above"));
    if (missingHighItems.length > 0) {
      resultParagraphs.push(...buildPanelGroupedParagraphs(missingHighItems, "above", false));
    }

    // Below: valid LLM "below" + deterministic paragraphs for any missing low items
    resultParagraphs.push(...validLlmParagraphs.filter((p) => p.kind === "below"));
    if (missingLowItems.length > 0) {
      const anyAgeSens = missingLowItems.some((x) => x.test.ageSensitive);
      resultParagraphs.push(...buildPanelGroupedParagraphs(missingLowItems, "below", anyAgeSens));
    }

    pushKindOrDeterministic("within");
    pushKindOrDeterministic("no_range");
    pushKindOrDeterministic("not_included");
    pushKindOrDeterministic("closing");

    return {
      paragraphs: resultParagraphs.length > 0 ? resultParagraphs : deterministicParagraphs,
      templateSentences,
    };
  } catch (err: any) {
    console.warn(
      `[NarratedBriefing] Gemini generation fallback to deterministic (model: ${GEMINI_LLM_MODEL}, status: ${err?.status || err?.statusCode || "unknown"}):`,
      err?.message || err
    );
    return {
      paragraphs: deterministicParagraphs,
      templateSentences,
    };
  }
}

/**
 * Legacy sentence-list entry point retained for backwards compatibility.
 */
export async function generateRAGBriefing(
  input: RAGBriefingInput
): Promise<BriefingSentence[]> {
  const { templateSentences } = await generateNarratedBriefing(input);
  return templateSentences;
}
