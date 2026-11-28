import { GoogleGenAI } from "@google/genai";
import { GEMINI_LLM_MODEL } from "@/config/models";
import { BriefingSentence, ReportMetadata, TestResult, UnparsedRow } from "@/types/domain";
import { assembleBriefingSentences, DISCLAIMER_TEXT, QA_PROMPT_TEXT } from "./templates";
import { verifyClaimText } from "../voice/verify";

export interface RAGBriefingInput {
  tests: TestResult[];
  unparsedRows: UnparsedRow[];
  reportLabel: string;
  scannedPages?: number[];
  metadata?: ReportMetadata;
}

export async function generateRAGBriefing(
  input: RAGBriefingInput
): Promise<BriefingSentence[]> {
  const { tests, unparsedRows, reportLabel, scannedPages = [], metadata } = input;

  // Always generate fallback deterministic briefing as baseline
  const fallbackBriefing = assembleBriefingSentences(tests, unparsedRows, reportLabel, scannedPages, metadata);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fallbackBriefing;
  }

  try {
    const client = new GoogleGenAI({ apiKey });

    // Prepare strictly de-identified structured context
    const criticalTests = tests.filter((t) => t.deviationLevel === "CRITICAL");
    const abnormalTests = tests.filter(
      (t) => (t.status === "HIGH" || t.status === "LOW") && t.deviationLevel !== "CRITICAL"
    );
    const normalCount = tests.filter((t) => t.status === "NORMAL").length;

    const reportContext = {
      reportType: reportLabel,
      totalTests: tests.length,
      normalCount,
      abnormalCount: abnormalTests.length + criticalTests.length,
      criticalTests: criticalTests.map((t) => ({
        name: t.canonicalName || t.name,
        value: t.value,
        unit: t.unit,
        range: t.referenceRangeText,
        status: t.status,
        deviation: t.deviationLevel,
        page: t.pageNumber,
      })),
      abnormalTests: abnormalTests.map((t) => ({
        name: t.canonicalName || t.name,
        value: t.value,
        unit: t.unit,
        range: t.referenceRangeText,
        status: t.status,
        deviation: t.deviationLevel,
        page: t.pageNumber,
        ageSensitive: t.ageSensitive,
      })),
      unparsedRowsCount: unparsedRows.length,
      unparsedPages: Array.from(new Set(unparsedRows.map((r) => r.pageNumber))),
      scannedPages,
    };

    const prompt = `You are an expert clinical briefing assistant for Indian patients listening to audio of their lab report.
Generate a calm, structured spoken briefing script strictly grounded in the de-identified lab report data below.

Strict Requirements:
1. Sentence 1 MUST state the report type.
2. Sentence 2 MUST state the test counts (total, normal count within range, outside range count, and critical alerts if any).
3. If there is a critical alert, highlight it immediately with test name, value, unit, page number, and instruct to contact doctor soon.
4. For each abnormal test, state test name, exact value, plain English deviation (mild: "slightly above/below", moderate: "above/below", marked: "well above/below"), and reference range.
5. If any abnormal test is age-sensitive, include exactly one note at the end of the abnormal section: "Normal ranges for some tests can differ by age, so your doctor will interpret them for your age group."
6. If unparsed rows or scanned pages exist, state them factually (skipped instead of guessing).
7. Include prompt for Q&A: "${QA_PROMPT_TEXT}"
8. The final sentence MUST be strictly: "${DISCLAIMER_TEXT}"
9. NEVER change, round, or invert numbers. Do not invent diagnoses (no "you have diabetes/disease").

Report Data:
${JSON.stringify(reportContext, null, 2)}

Return strict JSON:
{
  "sentences": [
    {
      "kind": "DISCLAIMER" | "HEADER" | "COUNTS" | "ALERT" | "RESULT" | "AGE_NOTE" | "UNPARSED" | "SCANNED" | "PROMPT",
      "text": "sentence text here",
      "testName": "optional matching test name or null"
    }
  ]
}`;

    const response = await client.models.generateContent({
      model: GEMINI_LLM_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    });

    const responseText = response.text?.trim();
    if (!responseText) {
      return fallbackBriefing;
    }

    const parsed = JSON.parse(responseText);
    if (!parsed.sentences || !Array.isArray(parsed.sentences) || parsed.sentences.length < 4) {
      return fallbackBriefing;
    }

    // Verify generated sentences against factual data
    const sentences: BriefingSentence[] = [];
    for (let i = 0; i < parsed.sentences.length; i++) {
      const s = parsed.sentences[i];
      const matchedTest = s.testName
        ? tests.find((t) => (t.canonicalName || t.name).toLowerCase() === s.testName.toLowerCase())
        : undefined;

      // Verify numbers and polarities if associated with a test
      if (matchedTest) {
        const verifyRes = verifyClaimText(s.text, matchedTest);
        if (!verifyRes.valid) {
          console.warn(`[RAGBriefing] Sentence verification rejected for ${matchedTest.name}: "${s.text}"`);
          return fallbackBriefing; // Safety fallback if any clinical claim fails verification
        }
      }

      sentences.push({
        id: `rag-sent-${i + 1}`,
        kind: s.kind || "TEST_RESULT",
        text: s.text,
        testResultRef: matchedTest,
        verified: true,
      });
    }

    return sentences;
  } catch (err: any) {
    console.warn(
      `[RAGBriefing] Gemini briefing generation fallback to deterministic (model: ${GEMINI_LLM_MODEL}, status: ${err?.status || err?.statusCode || "unknown"}):`,
      err?.message || err
    );
    return fallbackBriefing;
  }
}
