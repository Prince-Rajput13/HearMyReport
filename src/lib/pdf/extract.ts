// server-only: imports Node fs/path/url and pdfjs-dist; never import from client components.
import * as fs from "fs";
import * as path from "path";
import * as url from "url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { computeDeviationLevel } from "../../config/clinical-rules";
import { inferClinicalPanel } from "../engine/panel";
import { AgeBucket, ReportMetadata, TestResult, UnparsedRow } from "../../types/domain";
import { evaluateTestStatus, parseReferenceRange } from "./parse-ranges";
import { HEADER_PATTERNS, FOOTER_PATTERNS } from "./patterns";

export { HEADER_PATTERNS, FOOTER_PATTERNS };

// Remap Microsoft Print-to-PDF Private Use Area Unicode (U+F020..U+F0FF) to ASCII
export function remapPrivateUseChars(str: string): string {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xf020 && code <= 0xf0ff) {
      out += String.fromCharCode(code - 0xf000);
    } else {
      out += str[i];
    }
  }
  return out;
}

export function isHeaderLine(text: string, y: number, pageHeight: number): boolean {
  if (y < pageHeight * 0.45) return false;
  return HEADER_PATTERNS.some((p) => p.test(text));
}

export function isFooterLine(text: string, y: number, pageHeight: number): boolean {
  if (y > pageHeight * 0.25) return false;
  return FOOTER_PATTERNS.some((p) => p.test(text));
}

export function extractReportMetadata(rawLines: string[]): ReportMetadata {
  const meta: ReportMetadata = { status: "Final" };
  for (const line of rawLines) {
    const clean = line.trim();

    // Age
    const ageMatch =
      clean.match(
        /\b(?:Age|Age\s*\/\s*Sex|Sex\s*\/\s*Age|Age\s*\/\s*Gender)\s*[:/]\s*(?:(?:Male|Female|M|F)\s*[/]\s*)?(\d+)\s*(?:Years?|Y|yrs?)\b/i
      ) ||
      clean.match(/\b(?:Male|Female)\s*\/\s*(\d+)\s*(?:Years?|Y|yrs?)\b/i) ||
      clean.match(/\bAge\s*[:]\s*(\d+)\b/i);
    if (ageMatch && !meta.ageYears) {
      meta.ageYears = parseInt(ageMatch[1], 10);
    }

    // Sex
    const sexMatch =
      clean.match(/\b(?:Gender|Sex|Sex\s*\/\s*Age)\s*[:/]\s*(Male|Female)\b/i) ||
      clean.match(/\b(Male|Female)\s*[/]\s*\d+\s*Y\b/i);
    if (sexMatch && !meta.sex) {
      meta.sex = sexMatch[1].toLowerCase() === "male" ? "Male" : "Female";
    }

    // Status (Interim vs Final)
    if (
      /\b(?:Report\s*Status|Status)\s*[:]\s*Interim\b/i.test(clean) ||
      /\bInterim\s+Report\b/i.test(clean)
    ) {
      meta.status = "Interim";
    }

    // Collection Date
    const collMatch = clean.match(
      /\b(?:Collected\s*on|Collected\s*Date|Collected)\s*[:]\s*([0-9]{1,2}[-/][0-9]{1,2}[-/][0-9]{2,4}(?:\s+[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?\s*(?:AM|PM)?)?|[0-9]{1,2}-[A-Za-z]{3}-[0-9]{4}(?:\s+[0-9]{1,2}:[0-9]{2})?)/i
    );
    if (collMatch && !meta.collectionDate) {
      meta.collectionDate = collMatch[1].trim();
    }

    // Report Date
    const repMatch = clean.match(
      /\b(?:Reported\s*on|Report\s*Date|Reported)\s*[:]\s*([0-9]{1,2}[-/][0-9]{1,2}[-/][0-9]{2,4}(?:\s+[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?\s*(?:AM|PM)?)?|[0-9]{1,2}-[A-Za-z]{3}-[0-9]{4}(?:\s+[0-9]{1,2}:[0-9]{2})?)/i
    );
    if (repMatch && !meta.reportDate) {
      meta.reportDate = repMatch[1].trim();
    }
  }
  return meta;
}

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
    if (ef === "H" || ef === "HIGH" || ef === "\u0397" || ef === "Η" || ef === "*" || ef === "A" || ef === "CRITICAL") {
      flag = "HIGH";
    } else if (ef === "L" || ef === "LOW") {
      flag = "LOW";
    }
  }

  // Separate glued method and flags e.g. "SF Cube cell analysis H 10570" or "analysisH" or "Calculated H 14.00"
  for (const m of METHOD_MARKERS) {
    const mRegex = new RegExp(`^${m}(?:\\s*([Hh\u0397\u03B7Ll*]))?\\s*`, "i");
    const mMatch = cleaned.match(mRegex);
    if (mMatch) {
      if (mMatch[1]) {
        const fc = mMatch[1].toUpperCase();
        if (fc === "H" || fc === "\u0397" || fc === "Η" || fc === "*") flag = "HIGH";
        else if (fc === "L") flag = "LOW";
      }
      cleaned = cleaned.slice(mMatch[0].length).trim();
    }
  }

  // Suffix flag glued to letters e.g. "analysisH"
  const gluedLetterFlag = cleaned.match(/^([A-Za-z\s]+)([Hh\u0397Ll])$/);
  if (gluedLetterFlag) {
    const fc = gluedLetterFlag[2].toUpperCase();
    if (fc === "H" || fc === "\u0397" || fc === "Η") flag = "HIGH";
    else if (fc === "L") flag = "LOW";
    cleaned = gluedLetterFlag[1].trim();
  }

  // Prefix flag in result column: Latin H/L, Greek Capital Eta Η (\u0397), \u03B7, asterisk *
  const prefixMatch = cleaned.match(/^([Hh\u0397\u03B7Ll*])\s+([<>]?\s*[\d.]+|.+)$/);
  if (prefixMatch) {
    const prefixChar = prefixMatch[1].toUpperCase();
    if (prefixChar === "H" || prefixChar === "\u0397" || prefixChar === "Η" || prefixChar === "*") {
      flag = "HIGH";
    } else if (prefixChar === "L") {
      flag = "LOW";
    }
    cleaned = prefixMatch[2].trim();
  }

  // Suffix flag in result column: "10570 H", "14.00*", "10570H"
  const suffixMatch = cleaned.match(/^([<>]?\s*[\d.]+)\s*([Hh\u0397\u03B7Ll*])$/);
  if (suffixMatch) {
    const suffixChar = suffixMatch[2].toUpperCase();
    if (suffixChar === "H" || suffixChar === "\u0397" || suffixChar === "Η" || suffixChar === "*") {
      flag = "HIGH";
    } else if (suffixChar === "L") {
      flag = "LOW";
    }
    cleaned = suffixMatch[1].trim();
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

const KNOWN_METHOD_TERMS = [
  "sf cube cell analysis",
  "cell analysis",
  "calculated",
  "colorimetric",
  "electrical impedance",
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
  "flow cytometry",
  "spectrophotometry",
];

export function sanitizeTestDisplayName(rawName: string): {
  cleanName: string;
  method?: string;
  flag?: string;
} {
  let name = rawName.trim();
  let method: string | undefined;
  let flag: string | undefined;

  // 1. Check for trailing standalone flag letter (H, L, Greek Eta Η, *)
  const flagMatch = name.match(/\s+([Hh\u0397\u03B7Ll*])$/);
  if (flagMatch) {
    flag = flagMatch[1].toUpperCase();
    name = name.slice(0, flagMatch.index).trim();
  }

  // 2. Check for known method phrases inside or at end of name
  for (const term of KNOWN_METHOD_TERMS) {
    const termRegex = new RegExp(`(?:\\s*[-–(]?\\s*${term}\\s*[-–)]?\\s*|\\s+${term}\\b)`, "i");
    const m = name.match(termRegex);
    if (m) {
      method = term;
      name = name.replace(termRegex, " ").trim();
    }
  }

  // Strip dangling brackets or hyphens
  name = name.replace(/\s*\(\s*\)$/, "").replace(/[-–]$/, "").trim();

  return { cleanName: name, method, flag };
}

const METHOD_MARKERS = KNOWN_METHOD_TERMS;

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

export function isNoteOrTechnicalRow(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (
    lower.startsWith("interpretation") ||
    lower.startsWith("note:") ||
    lower.startsWith("note :") ||
    lower.startsWith("comments:") ||
    lower.startsWith("comments :") ||
    lower.startsWith("explanation") ||
    lower.startsWith("limitations") ||
    lower.startsWith("reference:") ||
    lower.startsWith("summary and uses") ||
    lower.startsWith("cvd risk") ||
    lower.startsWith("cardiovascular risk") ||
    lower.startsWith("recommendation") ||
    lower.startsWith("this assay is recommended") ||
    lower.startsWith("recommended hstni") ||
    lower.startsWith("architect hstni") ||
    lower.includes("indian dimension") ||
    lower.includes("international journal") ||
    lower.startsWith("peak name") ||
    lower.startsWith("retention time") ||
    lower.startsWith("calibrated area") ||
    lower.startsWith("area %") ||
    lower.startsWith("---") ||
    lower.startsWith("|---") ||
    lower.startsWith("| card") ||
    lower.startsWith("| hstrop")
  ) {
    return true;
  }
  return false;
}

const ABSOLUTE_COUNT_NAMES: Record<string, string> = {
  neutrophil: "Absolute Neutrophil Count (ANC)",
  lymphocyte: "Absolute Lymphocyte Count (ALC)",
  eosinophil: "Absolute Eosinophil Count (AEC)",
  monocyte: "Absolute Monocyte Count (AMC)",
  basophil: "Absolute Basophil Count (ABC)",
};

function extractAbsoluteCountFromRow(
  testName: string,
  rawRangeStr: string
): {
  cleanRange: string;
  absResult?: {
    name: string;
    value: number | string;
    unit: string;
    range: string;
  };
} {
  const lowerName = testName.toLowerCase();
  const matchedKey = Object.keys(ABSOLUTE_COUNT_NAMES).find((k) => lowerName.includes(k));
  if (!matchedKey) {
    return { cleanRange: rawRangeStr };
  }

  // Look for pattern like "<firstRange> <absVal> <absUnit> <absRange>" in rawRangeStr
  // e.g. "40 - 70 7716 /cmm 2000 - 6700" or "40.0 - 70.0 7716 /cumm 2000 - 6700"
  const absMatch = rawRangeStr.match(
    /^([\d.]+\s*(?:-|to)\s*[\d.]+)\s+([<>]?\s*[\d.]+)\s*(\/c?mm|\/cumm|cells\/(?:cumm|mcL|uL)|\/uL|\/mcL|cumm|cmm)\s*([\d.]+\s*(?:-|to)\s*[\d.]+|[<>]?\s*[\d.]+.*)$/i
  );

  if (absMatch) {
    const cleanRange = absMatch[1].trim();
    const absVal = absMatch[2].trim();
    const absUnit = absMatch[3].trim();
    const absRange = absMatch[4].trim();

    return {
      cleanRange,
      absResult: {
        name: ABSOLUTE_COUNT_NAMES[matchedKey],
        value: absVal,
        unit: absUnit,
        range: absRange,
      },
    };
  }

  const trailingAbsMatch = rawRangeStr.match(
    /(?:^|\s+)([<>]?\s*[\d.]+)\s*(\/c?mm|\/cumm|cells\/(?:cumm|mcL|uL)|\/uL|\/mcL)\s*([\d.]+\s*(?:-|to)\s*[\d.]+)$/i
  );
  if (trailingAbsMatch) {
    const fullMatched = trailingAbsMatch[0];
    const cleanRange = rawRangeStr.slice(0, rawRangeStr.length - fullMatched.length).trim();
    const absVal = trailingAbsMatch[1].trim();
    const absUnit = trailingAbsMatch[2].trim();
    const absRange = trailingAbsMatch[3].trim();

    return {
      cleanRange: cleanRange || rawRangeStr,
      absResult: {
        name: ABSOLUTE_COUNT_NAMES[matchedKey],
        value: absVal,
        unit: absUnit,
        range: absRange,
      },
    };
  }

  return { cleanRange: rawRangeStr };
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
  metadata?: ReportMetadata;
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

    // Pre-pass: Scan all pages to extract document metadata deterministically
    const allDocLines: string[] = [];
    interface PageData {
      pageNum: number;
      pageWidth: number;
      pageHeight: number;
      items: RawTextItem[];
      totalChars: number;
      pageFullText: string;
    }
    const pagesData: PageData[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width;
      const pageHeight = viewport.height;
      const textContent = await page.getTextContent();
      const rawItems = textContent.items as Array<{
        str: string;
        transform: number[];
        width: number;
        height: number;
      }>;

      let totalChars = 0;
      const items: RawTextItem[] = [];
      const pageLinesMap = new Map<number, Array<{ str: string; x: number }>>();

      for (const it of rawItems) {
        // Step 1.a: Private-use area remap (U+F020..U+F0FF to ASCII)
        const remapped = remapPrivateUseChars(it.str || "").trim();
        if (!remapped) continue;
        totalChars += remapped.length;

        const t = it.transform;
        // Step 1.b: Drop rotated or non-horizontal text (Sterling margin leaks)
        const isRotated = Math.abs(t[1]) > 0.05 || Math.abs(t[2]) > 0.05 || t[0] <= 0;
        // Step 1.b: Drop text smaller than 4pt
        const fontSize = Math.hypot(t[0], t[1]);
        const isTiny = fontSize < 4 || it.height < 4;
        // Step 1.b: Drop text outside page box / margin margins
        const x = t[4];
        const y = t[5];
        const isMargin = x < 15 || x > pageWidth - 15 || y < 15 || y > pageHeight - 15;

        // Collect non-rotated items for document metadata extraction before stripping
        if (!isRotated && !isMargin) {
          let lineKey = Array.from(pageLinesMap.keys()).find((k) => Math.abs(k - y) <= 3.5);
          if (lineKey === undefined) {
            lineKey = y;
            pageLinesMap.set(lineKey, []);
          }
          pageLinesMap.get(lineKey)!.push({ str: remapped, x });
        }

        if (isRotated || isTiny || isMargin) {
          continue;
        }

        items.push({
          str: remapped,
          x,
          y,
          width: it.width,
          height: it.height,
        });
      }

      // Group into lines for document metadata
      const sortedKeys = Array.from(pageLinesMap.keys()).sort((a, b) => b - a);
      for (const k of sortedKeys) {
        const lineItems = pageLinesMap.get(k)!;
        lineItems.sort((a, b) => a.x - b.x);
        allDocLines.push(lineItems.map((li) => li.str).join(" "));
      }

      const pageFullText = items.map((i) => i.str).join(" ");
      pagesData.push({
        pageNum,
        pageWidth,
        pageHeight,
        items,
        totalChars,
        pageFullText,
      });
    }

    // Step 1.d: Extract report metadata deterministically without leaking PII
    const metadata = extractReportMetadata(allDocLines);

    // Derive effective age bucket from metadata if available
    let effectiveAgeBucket = ageBucket;
    if (metadata.ageYears) {
      const y = metadata.ageYears;
      if (y <= 30) effectiveAgeBucket = "18-30";
      else if (y <= 45) effectiveAgeBucket = "31-45";
      else if (y <= 60) effectiveAgeBucket = "46-60";
      else if (y <= 75) effectiveAgeBucket = "61-75";
      else effectiveAgeBucket = "76+";
    }

    for (const pData of pagesData) {
      const { pageNum, pageWidth, pageHeight, items, totalChars, pageFullText } = pData;

      // Scanned Detection: strictly mark SCANNED_UNSUPPORTED ONLY if < 40 characters
      if (totalChars < 40) {
        scannedPages.push(pageNum);
        continue;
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
      let inNotesSection = false;
      let pendingTestResult: Partial<TestResult> | null = null;
      let pendingBlockName: { name: string; y: number; method?: string } | null = null;
      let hasTableHeaders = false;

      let colX_name_max = 220;
      let colX_res_min = 220;
      let colX_res_max = 330;
      let colX_flag_min = 320;
      let colX_flag_max = 365;
      let colX_unit_min = 360;
      let colX_unit_max = 440;
      let colX_range_min = 440;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        const lowerRowText = row.text.toLowerCase();

        // Step 1.c: Header and footer stripping
        if (isHeaderLine(row.text, row.y, pageHeight)) {
          continue;
        }
        if (isFooterLine(row.text, row.y, pageHeight)) {
          continue;
        }

        // Step 4.c: Classify everything under Interpretation, Limitations, Explanation, Reference headings as notes until the next table header
        if (
          lowerRowText.startsWith("interpretation") ||
          lowerRowText.startsWith("explanation") ||
          lowerRowText.startsWith("limitations") ||
          lowerRowText.startsWith("reference:") ||
          lowerRowText.startsWith("clinical significance") ||
          /^note\s*:/i.test(lowerRowText) ||
          /^comments?\s*:/i.test(lowerRowText)
        ) {
          inNotesSection = true;
          inTableSection = false;
          continue;
        }

        if (isNoteOrTechnicalRow(row.text)) {
          continue;
        }

        // Detect column headers and update coordinate boundaries
        const isHeaderCandidate =
          (/\b(?:test|investigation|parameter|analyte|component)\b/i.test(lowerRowText) ||
           /\b(?:hb\s+electrophoresis|hemoglobin\s+typing)\b/i.test(lowerRowText)) &&
          /\b(?:results?|observed|value|values|%|area)\b/i.test(lowerRowText);

        if (isHeaderCandidate) {
          inTableSection = true;
          hasTableHeaders = true;
          inNotesSection = false;

          const resHeader = row.items.find((it) => /\b(results?|observed|value|values)\b/i.test(it.str));
          const unitHeader = row.items.find((it) => /\b(units?|%)\b/i.test(it.str));
          const rangeHeader = row.items.find((it) => /\b(bio|ref|interval|range)\b/i.test(it.str));

          if (resHeader) {
            // Derive column x-bands from the header row of each table on each page, never clamped to 180!
            colX_name_max = Math.max(50, resHeader.x - 5);
            colX_res_min = colX_name_max;

            if (unitHeader && unitHeader.x > resHeader.x) {
              colX_res_max = unitHeader.x - 3;
              colX_flag_min = Math.max(colX_res_min + 30, unitHeader.x - 35);
              colX_flag_max = unitHeader.x + 8;
              colX_unit_min = unitHeader.x - 5;
              colX_unit_max = rangeHeader && rangeHeader.x > unitHeader.x ? rangeHeader.x - 8 : unitHeader.x + 80;
            } else if (rangeHeader && rangeHeader.x > resHeader.x) {
              colX_res_max = rangeHeader.x - 5;
              colX_flag_min = Math.max(colX_res_min + 30, rangeHeader.x - 35);
              colX_flag_max = rangeHeader.x;
              colX_unit_min = rangeHeader.x;
              colX_unit_max = rangeHeader.x;
            } else {
              colX_res_max = resHeader.x + 80;
              colX_unit_min = colX_res_max;
              colX_unit_max = colX_res_max;
            }

            if (rangeHeader && rangeHeader.x > resHeader.x) {
              colX_range_min = rangeHeader.x - 8;
            } else {
              colX_range_min = 9999; // Rows without a reference range are valid "no range printed" results
            }
          }
          continue;
        }

        // If currently in an interpretation/notes section, skip until next table header
        if (inNotesSection) {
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

        // Column-based parsing using header coordinates
        const nameItems = row.items.filter((it) => it.x < colX_name_max);
        const resultItems = row.items.filter((it) => it.x >= colX_res_min && it.x < colX_res_max);
        const flagItems = row.items.filter((it) => it.x >= colX_flag_min && it.x < colX_flag_max);
        const unitItems = row.items.filter((it) => it.x >= colX_unit_min && it.x < colX_unit_max);
        const rangeItems = row.items.filter((it) => it.x >= colX_range_min);

        // Separate method text by font size / height and H/L flag in narrow band
        let dominantHeight = 0;
        for (const it of nameItems) {
          if (it.height > dominantHeight) dominantHeight = it.height;
        }

        const trueNameItems: RawTextItem[] = [];
        const methodItems: RawTextItem[] = [];
        let extractedFlag = flagItems.map((i) => i.str).join(" ").trim();

        for (const it of nameItems) {
          const str = it.str.trim();
          if ((str === "H" || str === "L" || str === "\u0397" || str === "Η" || str === "*") && it.x > colX_name_max - 28) {
            extractedFlag = str;
            continue;
          }
          const isSmallFont = dominantHeight > 0 && it.height < dominantHeight * 0.82;
          const isKnownMethod = KNOWN_METHOD_TERMS.some((t) => str.toLowerCase().includes(t));
          if (isSmallFont || isKnownMethod) {
            methodItems.push(it);
          } else {
            trueNameItems.push(it);
          }
        }

        let rawNameStr = trueNameItems.length > 0
          ? trueNameItems.map((i) => i.str).join(" ").trim()
          : nameItems.map((i) => i.str).join(" ").trim();
        let methodStr = methodItems.map((i) => i.str).join(" ").trim() || undefined;

        // Fallback sanitization: strip trailing standalone flag and method phrases
        const sanitized = sanitizeTestDisplayName(rawNameStr);
        let testName = sanitized.cleanName;
        if (sanitized.method && !methodStr) methodStr = sanitized.method;
        if (sanitized.flag && !extractedFlag) extractedFlag = sanitized.flag;

        let rawResult = resultItems.map((i) => i.str).join(" ").trim();
        const rawFlag = extractedFlag;
        let unit = unitItems.map((i) => i.str).join(" ").trim();
        let rawRange = rangeItems.map((i) => i.str).join(" ").trim();

        // Check if this row is part of a multi-line test row block (e.g. Page 13 Vitamin B12 with method CLIA)
        if (pendingBlockName && Math.abs(pendingBlockName.y - row.y) <= 35) {
          const isRowOnlyMethod = isMethodRow(row.text) || (testName.length > 0 && KNOWN_METHOD_TERMS.some((m) => testName.toLowerCase() === m));
          if (isRowOnlyMethod && rawResult.length === 0) {
            pendingBlockName.method = pendingBlockName.method || row.text.trim();
            continue;
          }
          if (rawResult.length > 0 && (testName.length === 0 || isRowOnlyMethod)) {
            testName = pendingBlockName.name;
            if (!methodStr && pendingBlockName.method) methodStr = pendingBlockName.method;
            pendingBlockName = null;
          }
        }

        // Check if this row has test name but NO result (potential start of multi-line row block)
        if (testName.length >= 2 && !rawResult && !unit && !rawRange) {
          pendingBlockName = { name: testName, y: row.y, method: methodStr };
          continue;
        }

        // Detect pending test rows vs unparsed rows
        const isBlankOrAwaited =
          !rawResult ||
          /^(?:pending|result\/?s?\s+to\s+follow|sample\s+received|in\s+process|please\s+refer|awaited|--|-|n\/a)$/i.test(
            rawResult
          );

        if (testName.length >= 2 && isBlankOrAwaited && (unit.length > 0 || rawRange.length > 0)) {
          const isExplicitToFollow = /result\/?s?\s+to\s+follow/i.test(rawResult);
          const isInterim = metadata?.status === "Interim";
          const canBePending = isInterim || isExplicitToFollow;

          if (canBePending) {
            if (pendingTestResult && pendingTestResult.name) {
              finalizeTest(pendingTestResult, effectiveAgeBucket, pageNum, tests);
              pendingTestResult = null;
            }

            const { canonicalName, ageSensitive } = resolveCanonicalTest(testName);
            const parsedRange = parseReferenceRange(rawRange);

            tests.push({
              name: testName,
              canonicalName,
              method: methodStr,
              flag: rawFlag || null,
              value: "Pending",
              numericValue: null,
              unit,
              referenceRangeText: rawRange,
              parsedRange,
              status: "RESULT_PENDING",
              deviationLevel: null,
              flagFromReport: null,
              pageNumber: pageNum,
              ageSensitive,
              bbox: {
                page: pageNum,
                x: 0,
                y: row.y,
                width: 500,
                height: 12,
              },
            });
            continue;
          } else {
            // Final report with blank result: "couldn't read this value", counts as unparsed
            unparsedRows.push({
              rawText: `${testName} [blank] ${unit} ${rawRange}`.trim(),
              pageNumber: pageNum,
              reason: `Could not read result value for ${testName} on page ${pageNum}`,
            });
            continue;
          }
        }

        // Continuation of previous multi-line age-banded or test name row
        if (!rawResult && pendingTestResult && rawRange) {
          pendingTestResult.referenceRangeText = `${pendingTestResult.referenceRangeText || ""} ${rawRange}`.trim();
          continue;
        }

        // Check if this row is an unnamed absolute count row following a differential leukocyte test
        if (
          testName.length === 0 &&
          rawResult.length > 0 &&
          /\b(?:\/c?mm|\/cumm|cells\/(?:cumm|mcL|uL)|\/uL|\/mcL)\b/i.test(unit) &&
          tests.length > 0
        ) {
          const lastTest = tests[tests.length - 1];
          const lowerLast = lastTest.name.toLowerCase();
          const matchedKey = Object.keys(ABSOLUTE_COUNT_NAMES).find((k) => lowerLast.includes(k));
          if (matchedKey) {
            const absName = ABSOLUTE_COUNT_NAMES[matchedKey];
            const { canonicalName: absCanonical, ageSensitive: absAgeSensitive } = resolveCanonicalTest(absName);
            const { valueRaw: absValRaw, valueNum: absValNum, reportFlag: absFlag } = parseResultField(rawResult, rawFlag);
            finalizeTest(
              {
                name: absName,
                canonicalName: absCanonical,
                value: absValRaw,
                numericValue: absValNum,
                unit,
                referenceRangeText: rawRange,
                flag: absFlag,
                flagFromReport: absFlag,
                ageSensitive: absAgeSensitive,
                pageNumber: pageNum,
                bbox: {
                  page: pageNum,
                  x: 0,
                  y: row.y,
                  width: 500,
                  height: 12,
                },
              },
              effectiveAgeBucket,
              pageNum,
              tests
            );
            continue;
          }
        }

        // If we found a valid result
        if (testName.length >= 2 && rawResult.length > 0) {
          pendingBlockName = null;

          // Check if this row also contains an absolute count result (Page 1 side-by-side)
          const { cleanRange, absResult } = extractAbsoluteCountFromRow(testName, rawRange);
          rawRange = cleanRange;

          // Commit previous pending if any
          if (pendingTestResult && pendingTestResult.name) {
            finalizeTest(pendingTestResult, effectiveAgeBucket, pageNum, tests);
            pendingTestResult = null;
          }

          // Parse numeric or qualitative value and normalize flags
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
            method: methodStr,
            flag: reportFlag,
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
          if (nextRow && !nextRow.items.some((it) => it.x >= colX_res_min && it.x < colX_res_max)) {
            continue;
          }

          finalizeTest(pendingTestResult, effectiveAgeBucket, pageNum, tests);
          pendingTestResult = null;

          // If an absolute count result was also present on this row, finalize it immediately
          if (absResult) {
            const { canonicalName: absCanonical, ageSensitive: absAgeSensitive } = resolveCanonicalTest(absResult.name);
            const { valueRaw: absValRaw, valueNum: absValNum, reportFlag: absFlag } = parseResultField(String(absResult.value));
            finalizeTest(
              {
                name: absResult.name,
                canonicalName: absCanonical,
                value: absValRaw,
                numericValue: absValNum,
                unit: absResult.unit,
                referenceRangeText: absResult.range,
                flag: absFlag,
                flagFromReport: absFlag,
                ageSensitive: absAgeSensitive,
                pageNumber: pageNum,
                bbox: {
                  page: pageNum,
                  x: minX,
                  y: minY,
                  width: maxX - minX,
                  height: maxY - minY,
                },
              },
              effectiveAgeBucket,
              pageNum,
              tests
            );
          }
        }
      }

      // Finalize last row if still pending
      if (pendingTestResult && pendingTestResult.name) {
        finalizeTest(pendingTestResult, effectiveAgeBucket, pageNum, tests);
        pendingTestResult = null;
      }

      // Line-pattern fallback parser if column clustering found 0 rows on a page that had table headers
      if (tests.length === testsCountBefore && hasTableHeaders) {
        for (const row of rows) {
          if (isHeaderLine(row.text, row.y, pageHeight)) continue;
          if (isFooterLine(row.text, row.y, pageHeight)) continue;
          if (isNoteOrTechnicalRow(row.text)) continue;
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
              const sanitized = sanitizeTestDisplayName(rawName);
              const { valueRaw, valueNum, reportFlag } = parseResultField(rawVal);
              const { canonicalName, ageSensitive } = resolveCanonicalTest(sanitized.cleanName);
              const parsedRange = parseReferenceRange(rawR);

              const candidate: Partial<TestResult> = {
                name: sanitized.cleanName,
                canonicalName,
                method: sanitized.method,
                flag: sanitized.flag || reportFlag,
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
              finalizeTest(candidate, effectiveAgeBucket, pageNum, tests);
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
      metadata,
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
    method: candidate.method,
    flag: candidate.flag,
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
    panel: candidate.panel || inferClinicalPanel(candidate.name, candidate.canonicalName),
    bbox: candidate.bbox,
  });
}
