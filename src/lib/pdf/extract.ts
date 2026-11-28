import * as fs from "fs";
import * as path from "path";
import * as url from "url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { computeDeviationLevel } from "../../config/clinical-rules";
import { AgeBucket, TestResult, UnparsedRow } from "../../types/domain";
import { evaluateTestStatus, parseReferenceRange } from "./parse-ranges";

// Configure workerSrc for Node.js / Next.js Turbopack compatibility
if (typeof window === "undefined" && pdfjsLib.GlobalWorkerOptions) {
  try {
    const workerPath = path.resolve(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs");
    if (fs.existsSync(workerPath)) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = url.pathToFileURL(workerPath).href;
    }
  } catch (e) {
    console.warn("Could not set pdfjs workerSrc:", e);
  }
}

// Load glossary for canonical mapping and age-sensitivity lookup
interface GlossaryItem {
  name: string;
  aliases: string[];
  ageSensitive: boolean;
}

let loadedGlossary: GlossaryItem[] | null = null;

function getGlossary(): GlossaryItem[] {
  if (loadedGlossary) return loadedGlossary;
  try {
    const glossaryPath = path.join(process.cwd(), "data", "test-glossary.json");
    if (fs.existsSync(glossaryPath)) {
      loadedGlossary = JSON.parse(fs.readFileSync(glossaryPath, "utf-8"));
      return loadedGlossary || [];
    }
  } catch (err) {
    console.error("Failed to load test-glossary.json:", err);
  }
  return [];
}

export function resolveCanonicalTest(testName: string): { canonicalName: string; ageSensitive: boolean } {
  const glossary = getGlossary();
  const lowerName = testName.trim().toLowerCase();

  for (const item of glossary) {
    if (item.name.toLowerCase() === lowerName) {
      return { canonicalName: item.name, ageSensitive: item.ageSensitive };
    }
    for (const alias of item.aliases) {
      if (alias.toLowerCase() === lowerName) {
        return { canonicalName: item.name, ageSensitive: item.ageSensitive };
      }
    }
  }

  // Fallback: check prefix/partial match
  for (const item of glossary) {
    if (lowerName.includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(lowerName)) {
      return { canonicalName: item.name, ageSensitive: item.ageSensitive };
    }
  }

  return { canonicalName: testName.trim(), ageSensitive: false };
}

export function parseResultField(
  raw: string,
  existingFlag?: string | null
): {
  valueRaw: string | number;
  valueNum: number | null;
  reportFlag: "HIGH" | "LOW" | null;
} {
  let cleaned = raw.trim();
  let flag: "HIGH" | "LOW" | null = null;

  // Check if existing flag passed
  if (existingFlag) {
    const ef = existingFlag.trim().toUpperCase();
    if (ef === "H" || ef === "HIGH" || ef === "\u0397" || ef === "Η") {
      flag = "HIGH";
    } else if (ef === "L" || ef === "LOW") {
      flag = "LOW";
    }
  }

  // Check prefix in result column: Latin H/L, Greek Capital Eta Η (\u0397), \u03B7
  const prefixMatch = cleaned.match(/^([Hh\u0397\u03B7Ll])\s+(.+)$/);
  if (prefixMatch) {
    const prefixChar = prefixMatch[1].toUpperCase();
    if (prefixChar === "H" || prefixChar === "\u0397" || prefixChar === "Η") {
      flag = "HIGH";
    } else if (prefixChar === "L") {
      flag = "LOW";
    }
    cleaned = prefixMatch[2].trim();
  }

  // Check comparator like "< 148", ">= 100", "> 100", "<= 5.7"
  const compMatch = cleaned.match(/^([<>]=?)\s*([\d.]+)/);
  if (compMatch) {
    const num = parseFloat(compMatch[2]);
    return {
      valueRaw: cleaned,
      valueNum: !isNaN(num) ? num : null,
      reportFlag: flag,
    };
  }

  // Check standard numeric string (remove commas)
  const numVal = parseFloat(cleaned.replace(/,/g, ""));
  if (!isNaN(numVal) && isFinite(numVal)) {
    return {
      valueRaw: numVal,
      valueNum: numVal,
      reportFlag: flag,
    };
  }

  // Qualitative string (e.g. "Negative", "Present (+)", "Absent")
  return {
    valueRaw: cleaned,
    valueNum: null,
    reportFlag: flag,
  };
}

const METHOD_MARKERS = [
  "colorimetric",
  "electrical impedance",
  "calculated",
  "chemiluminescence",
  "clia",
  "god-pod",
  "god-pob",
  "direct-ise",
  "microscopic",
  "immunoassay",
  "hexokinase",
  "enzymatic",
  "immunoturbidimetry",
  "eclia",
];

export function isMethodRow(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (/^method\s*:/i.test(lower)) return true;
  for (const m of METHOD_MARKERS) {
    if (lower === m || lower === `(${m})` || lower === `method: ${m}` || lower.startsWith(`method : ${m}`)) {
      return true;
    }
  }
  return false;
}

export function isInstrumentOrChromatogramPage(pageText: string): boolean {
  const lower = pageText.toLowerCase();
  return (
    (lower.includes("bio-rad") && lower.includes("peak")) ||
    (lower.includes("chromatogram") && lower.includes("retention time")) ||
    (lower.includes("variant ii") && lower.includes("area %"))
  );
}

interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TextRow {
  y: number;
  items: RawTextItem[];
  text: string;
}

export interface PDFExtractResult {
  tests: TestResult[];
  unparsedRows: UnparsedRow[];
  scannedPages: number[];
  isFullyScanned: boolean;
  totalPages: number;
}

export interface PDFExtractor {
  extractFromBuffer(buffer: Buffer | Uint8Array, ageBucket: AgeBucket): Promise<PDFExtractResult>;
}

export class DefaultPDFExtractor implements PDFExtractor {
  async extractFromBuffer(buffer: Buffer | Uint8Array, ageBucket: AgeBucket): Promise<PDFExtractResult> {
    const data = new Uint8Array(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
    );
    const loadingTask = pdfjsLib.getDocument({
      data,
      useSystemFonts: true,
    });

    const doc = await loadingTask.promise;
    const totalPages = doc.numPages;

    const tests: TestResult[] = [];
    const unparsedRows: UnparsedRow[] = [];
    const scannedPages: number[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const rawItems = textContent.items as Array<{
        str: string;
        transform: number[];
        width: number;
        height: number;
      }>;

      // Calculate total characters on this page
      const totalChars = rawItems.reduce((acc, it) => acc + (it.str ? it.str.trim().length : 0), 0);

      // Scanned Detection: strictly mark SCANNED_UNSUPPORTED ONLY if < 40 characters
      if (totalChars < 40) {
        scannedPages.push(pageNum);
        continue;
      }

      // Check if instrument-only or chromatogram page
      const pageFullText = rawItems.map((i) => i.str || "").join(" ");
      if (isInstrumentOrChromatogramPage(pageFullText)) {
        continue;
      }

      // Collect positional text items
      const items: RawTextItem[] = [];
      for (const it of rawItems) {
        if (!it.str || it.str.trim().length === 0) continue;
        const x = it.transform[4];
        const y = it.transform[5];
        items.push({
          str: it.str.trim(),
          x,
          y,
          width: it.width,
          height: it.height,
        });
      }

      // Group items into rows with 4pt y-tolerance
      const rows: TextRow[] = [];
      items.sort((a, b) => b.y - a.y || a.x - b.x);

      for (const item of items) {
        let matchedRow = rows.find((r) => Math.abs(r.y - item.y) <= 4.0);
        if (!matchedRow) {
          matchedRow = { y: item.y, items: [], text: "" };
          rows.push(matchedRow);
        }
        matchedRow.items.push(item);
      }

      // For each row, sort items by x ascending and combine text
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        row.text = row.items.map((i) => i.str).join(" ");
      }

      // Sort rows top-to-bottom
      rows.sort((a, b) => b.y - a.y);

      const testsCountBefore = tests.length;
      let inTableSection = false;
      let pendingTestResult: Partial<TestResult> | null = null;
      let hasTableHeaders = false;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        const lowerRowText = row.text.toLowerCase();

        // Detect column headers
        if (
          (lowerRowText.includes("test") || lowerRowText.includes("investigation") || lowerRowText.includes("parameter")) &&
          (lowerRowText.includes("result") || lowerRowText.includes("observed") || lowerRowText.includes("value"))
        ) {
          inTableSection = true;
          hasTableHeaders = true;
          continue;
        }

        // Detect end of table or footer
        if (
          lowerRowText.includes("end of report") ||
          lowerRowText.includes("doctor signature") ||
          lowerRowText.includes("verified by")
        ) {
          inTableSection = false;
          continue;
        }

        // Skip method sub-lines
        if (isMethodRow(row.text)) {
          continue;
        }

        // Header / meta info outside test rows
        if (
          !inTableSection &&
          (lowerRowText.includes("patient name") || lowerRowText.includes("dr.") || lowerRowText.includes("page "))
        ) {
          continue;
        }

        // Unparseable / corrupted row check
        if (
          row.text.includes("### UNREADABLE") ||
          row.text.includes("CORRUPT_DATA") ||
          row.text.includes("ERR_PARSE")
        ) {
          unparsedRows.push({
            rawText: row.text,
            pageNumber: pageNum,
            reason: "Row marked as corrupted or unreadable text in laboratory scan",
          });
          continue;
        }

        // Attempt coordinate column parsing:
        // Col 1: Test Name (x < 240)
        // Col 2: Result Value (240 <= x < 340)
        // Col 3: Flag / Indicator (320 <= x < 380) e.g. "H", "L", "CRITICAL", "Η"
        // Col 4: Unit (370 <= x < 450)
        // Col 5: Reference Range (x >= 445)
        const nameItems = row.items.filter((it) => it.x < 235);
        const resultItems = row.items.filter((it) => it.x >= 235 && it.x < 340);
        const flagItems = row.items.filter((it) => it.x >= 335 && it.x < 375);
        const unitItems = row.items.filter((it) => it.x >= 370 && it.x < 445);
        const rangeItems = row.items.filter((it) => it.x >= 445);

        const testName = nameItems.map((i) => i.str).join(" ").trim();
        const rawResult = resultItems.map((i) => i.str).join(" ").trim();
        const rawFlag = flagItems.map((i) => i.str).join(" ").trim();
        const unit = unitItems.map((i) => i.str).join(" ").trim();
        const rawRange = rangeItems.map((i) => i.str).join(" ").trim();

        // Continuation of previous multi-line age-banded or test name row
        if (!rawResult && pendingTestResult && rawRange) {
          pendingTestResult.referenceRangeText = `${pendingTestResult.referenceRangeText || ""} ${rawRange}`.trim();
          continue;
        }

        // If we found a valid result
        if (testName.length >= 2 && rawResult.length > 0) {
          // Commit previous pending if any
          if (pendingTestResult && pendingTestResult.name) {
            finalizeTest(pendingTestResult, ageBucket, pageNum, tests);
            pendingTestResult = null;
          }

          // Parse numeric or qualitative value and normalize flags (H, L, Greek Eta Η)
          const { valueRaw, valueNum, reportFlag } = parseResultField(rawResult, rawFlag);
          const { canonicalName, ageSensitive } = resolveCanonicalTest(testName);
          const parsedRange = parseReferenceRange(rawRange);

          const minX = row.items.length > 0 ? Math.min(...row.items.map((it) => it.x)) : 0;
          const maxX = row.items.length > 0 ? Math.max(...row.items.map((it) => it.x + it.width)) : 600;
          const minY = row.items.length > 0 ? Math.min(...row.items.map((it) => it.y)) : row.y;
          const maxY = row.items.length > 0 ? Math.max(...row.items.map((it) => it.y + it.height)) : row.y + 12;

          pendingTestResult = {
            name: testName,
            canonicalName,
            value: valueRaw,
            numericValue: valueNum,
            unit,
            referenceRangeText: rawRange,
            flagFromReport: reportFlag,
            ageSensitive,
            pageNumber: pageNum,
            bbox: {
              page: pageNum,
              x: minX,
              y: minY,
              width: maxX - minX,
              height: maxY - minY,
            },
          };

          // If the range might be multi-line (e.g. age banded), check next line
          const nextRow = rows[rIdx + 1];
          if (nextRow && !nextRow.items.some((it) => it.x >= 235 && it.x < 340)) {
            continue;
          }

          finalizeTest(pendingTestResult, ageBucket, pageNum, tests);
          pendingTestResult = null;
        }
      }

      // Finalize last row if still pending
      if (pendingTestResult && pendingTestResult.name) {
        finalizeTest(pendingTestResult, ageBucket, pageNum, tests);
        pendingTestResult = null;
      }

      // Line-pattern fallback parser if column clustering found 0 rows on a page that had table headers
      if (tests.length === testsCountBefore && hasTableHeaders) {
        for (const row of rows) {
          if (isMethodRow(row.text)) continue;
          if (row.text.includes("### UNREADABLE")) continue;

          // Check if line matches "<Test Name> [H/L/Η] <Value> [Unit] <Range>"
          const lineMatch = row.text.match(
            /^([A-Za-z0-9\s,()-]{3,35}?)\s+([Hh\u0397Ll]\s+[<>]?\s*[\d.]+|[<>]?\s*[\d.]+|Present\s*(?:\(\+*\))?|Absent|Negative|Positive)\s*([A-Za-z/%³⁶µ0-9^.-]*)\s*(.*)$/
          );

          if (lineMatch) {
            const rawName = lineMatch[1].trim();
            const rawVal = lineMatch[2].trim();
            const rawU = lineMatch[3].trim();
            const rawR = lineMatch[4].trim();

            if (rawName.length >= 2 && !rawName.toLowerCase().includes("page")) {
              const { valueRaw, valueNum, reportFlag } = parseResultField(rawVal);
              const { canonicalName, ageSensitive } = resolveCanonicalTest(rawName);
              const parsedRange = parseReferenceRange(rawR);

              const candidate: Partial<TestResult> = {
                name: rawName,
                canonicalName,
                value: valueRaw,
                numericValue: valueNum,
                unit: rawU,
                referenceRangeText: rawR,
                flagFromReport: reportFlag,
                ageSensitive,
                pageNumber: pageNum,
                bbox: {
                  page: pageNum,
                  x: 0,
                  y: row.y,
                  width: 500,
                  height: 12,
                },
              };
              finalizeTest(candidate, ageBucket, pageNum, tests);
            }
          }
        }
      }
    }

    const isFullyScanned = scannedPages.length === totalPages && totalPages > 0;

    return {
      tests,
      unparsedRows,
      scannedPages,
      isFullyScanned,
      totalPages,
    };
  }
}

function finalizeTest(
  candidate: Partial<TestResult>,
  ageBucket: AgeBucket,
  pageNum: number,
  testsList: TestResult[]
) {
  if (!candidate.name) return;

  // Re-parse reference range from candidate's referenceRangeText
  const parsedRange = parseReferenceRange(candidate.referenceRangeText || "");
  const { status, ageStraddleNote } = evaluateTestStatus(
    candidate.value ?? "",
    candidate.numericValue ?? null,
    parsedRange,
    ageBucket,
    candidate.flagFromReport
  );

  let deviationLevel = null;
  if (candidate.numericValue !== null && candidate.numericValue !== undefined) {
    deviationLevel = computeDeviationLevel(
      candidate.numericValue,
      parsedRange,
      status,
      candidate.flagFromReport,
      candidate.canonicalName || candidate.name
    );
  }

  testsList.push({
    name: candidate.name,
    canonicalName: candidate.canonicalName || candidate.name,
    value: candidate.value ?? "",
    numericValue: candidate.numericValue ?? null,
    unit: candidate.unit || "",
    referenceRangeText: candidate.referenceRangeText || "",
    parsedRange,
    status,
    deviationLevel,
    flagFromReport: candidate.flagFromReport || null,
    pageNumber: pageNum,
    ageSensitive: candidate.ageSensitive ?? false,
    ageStraddleNote,
    bbox: candidate.bbox,
  });
}
