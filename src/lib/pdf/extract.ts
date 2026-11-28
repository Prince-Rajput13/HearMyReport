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

function resolveCanonicalTest(testName: string): { canonicalName: string; ageSensitive: boolean } {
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

      // Scanned Detection: < 40 characters on the page
      if (totalChars < 40) {
        scannedPages.push(pageNum);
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
      // Sort items by y descending (top to bottom), then x ascending (left to right)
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

      // Process rows to detect table data
      let inTableSection = false;
      let pendingTestResult: Partial<TestResult> | null = null;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        const lowerRowText = row.text.toLowerCase();

        // Detect column headers
        if (
          (lowerRowText.includes("test") || lowerRowText.includes("investigation") || lowerRowText.includes("parameter")) &&
          (lowerRowText.includes("result") || lowerRowText.includes("observed") || lowerRowText.includes("value"))
        ) {
          inTableSection = true;
          continue;
        }

        // Detect end of table or footer
        if (lowerRowText.includes("end of report") || lowerRowText.includes("doctor signature") || lowerRowText.includes("verified by")) {
          inTableSection = false;
          continue;
        }

        // Header / meta info outside test rows
        if (!inTableSection && (lowerRowText.includes("patient name") || lowerRowText.includes("dr.") || lowerRowText.includes("page "))) {
          continue;
        }

        // Unparseable / corrupted row check
        if (row.text.includes("### UNREADABLE") || row.text.includes("CORRUPT_DATA") || row.text.includes("ERR_PARSE")) {
          unparsedRows.push({
            rawText: row.text,
            pageNumber: pageNum,
            reason: "Row marked as corrupted or unreadable text in laboratory scan",
          });
          continue;
        }

        // Attempt coordinate column parsing:
        // Typical lab layout:
        // Col 1: Test Name (x < 240)
        // Col 2: Result Value (240 <= x < 340)
        // Col 3: Flag / Indicator (320 <= x < 380) e.g. "H", "L", "CRITICAL"
        // Col 4: Unit (370 <= x < 450)
        // Col 5: Reference Range (x >= 450)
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

          // Parse numeric or qualitative value
          const numVal = parseFloat(rawResult.replace(/,/g, ""));
          const isNum = !isNaN(numVal) && isFinite(numVal);

          const { canonicalName, ageSensitive } = resolveCanonicalTest(testName);
          const parsedRange = parseReferenceRange(rawRange);

          const minX = row.items.length > 0 ? Math.min(...row.items.map((it) => it.x)) : 0;
          const maxX = row.items.length > 0 ? Math.max(...row.items.map((it) => it.x + it.width)) : 600;
          const minY = row.items.length > 0 ? Math.min(...row.items.map((it) => it.y)) : row.y;
          const maxY = row.items.length > 0 ? Math.max(...row.items.map((it) => it.y + it.height)) : row.y + 12;

          pendingTestResult = {
            name: testName,
            canonicalName,
            value: isNum ? numVal : rawResult,
            numericValue: isNum ? numVal : null,
            unit,
            referenceRangeText: rawRange,
            flagFromReport: rawFlag.length > 0 ? rawFlag : null,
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
            // Next row has no result, might be continuation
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

  // Always re-parse reference range from the accumulated referenceRangeText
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
