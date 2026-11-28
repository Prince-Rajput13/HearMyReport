import * as fs from "fs";
import * as path from "path";
import * as url from "url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { DefaultPDFExtractor } from "../src/lib/pdf/extract";

// Configure workerSrc
if (typeof window === "undefined" && pdfjsLib.GlobalWorkerOptions) {
  try {
    const workerPath = path.resolve(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs");
    if (fs.existsSync(workerPath)) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = url.pathToFileURL(workerPath).href;
    }
  } catch (e) {}
}

async function runDumpParse() {
  const targetPdf = process.argv[2];
  if (!targetPdf) {
    console.error("Usage: tsx scripts/dump-parse.ts <path-to-pdf>");
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), targetPdf);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File not found: ${resolvedPath}`);
    process.exit(1);
  }

  console.log(`\n======================================================`);
  console.log(`DUMP PARSE DIAGNOSTIC REPORT FOR: ${path.basename(resolvedPath)}`);
  console.log(`======================================================\n`);

  const buffer = fs.readFileSync(resolvedPath);
  const data = new Uint8Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
  const totalPages = doc.numPages;

  console.log(`Total PDF Pages: ${totalPages}`);

  const extractor = new DefaultPDFExtractor();
  const extractResult = await extractor.extractFromBuffer(buffer, "31-45");

  console.log(`\n--- CURRENT PARSER EXTRACTED: ${extractResult.tests.length} ROWS ---`);
  console.log(`--- UNPARSED ROWS: ${extractResult.unparsedRows.length} ---`);
  console.log(`--- SCANNED PAGES: [${extractResult.scannedPages.join(", ")}] ---`);

  // Print all parsed tests
  console.log(`\n--- ALL PARSED TEST RESULTS ---`);
  extractResult.tests.forEach((t, i) => {
    console.log(
      `[#${i + 1}] p.${t.pageNumber} | Name: "${t.name}" | Val: "${t.value}" | Unit: "${t.unit}" | Range: "${t.referenceRangeText}" | Flag: ${t.flagFromReport || "none"} | Status: ${t.status}`
    );
  });

  // Now inspect raw page lines and see what lines were dropped / not matched
  console.log(`\n======================================================`);
  console.log(`PAGE-BY-PAGE RAW LINE ANALYSIS & DROP REASONS`);
  console.log(`======================================================`);

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = textContent.items as Array<{
      str: string;
      transform: number[];
      width: number;
      height: number;
    }>;

    // Check for private-use unicode (U+F020 to U+F0FF)
    let privateUseCount = 0;
    let totalChars = 0;
    for (const it of items) {
      for (let c = 0; c < it.str.length; c++) {
        const code = it.str.charCodeAt(c);
        if (code >= 0xf020 && code <= 0xf0ff) privateUseCount++;
        totalChars++;
      }
    }

    console.log(`\n--- PAGE ${pageNum} (${totalChars} chars, private-use count: ${privateUseCount}) ---`);

    // Group items into lines
    const lineMap = new Map<number, Array<{ str: string; x: number; y: number; height: number }>>();
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4];
      const y = it.transform[5];
      let matchedY: number | null = null;
      for (const k of lineMap.keys()) {
        if (Math.abs(k - y) <= 4.0) {
          matchedY = k;
          break;
        }
      }
      if (matchedY === null) {
        matchedY = y;
        lineMap.set(matchedY, []);
      }
      lineMap.get(matchedY)!.push({ str: it.str.trim(), x, y, height: it.height });
    }

    const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);

    for (const y of sortedYs) {
      const lineItems = lineMap.get(y)!.sort((a, b) => a.x - b.x);
      const lineText = lineItems.map((i) => i.str).join(" ");

      // Check if line matched a parsed test
      const matched = extractResult.tests.find(
        (t) => t.pageNumber === pageNum && lineText.toLowerCase().includes(t.name.toLowerCase())
      );

      if (matched) {
        console.log(`  [PARSED]  y=${y.toFixed(1)}: "${lineText}" -> Test: ${matched.name} = ${matched.value}`);
      } else {
        // Classify drop reason
        let reason = "UNKNOWN / NOT MATCHED";
        const lower = lineText.toLowerCase();

        if (lower.includes("name") && (lower.includes("patient") || lower.includes("age") || lower.includes("sex") || lower.includes("mr."))) {
          reason = "PATIENT / DEMOGRAPHIC HEADER";
        } else if (lower.includes("sample") || lower.includes("collected") || lower.includes("received") || lower.includes("reported")) {
          reason = "SAMPLE METADATA / DATE";
        } else if (lower.includes("dr.") || lower.includes("pathologist") || lower.includes("biochemist") || lower.includes("signature")) {
          reason = "DOCTOR / SIGNATURE BLOCK";
        } else if (lower.includes("method") || lower.includes("colorimetric") || lower.includes("impedance") || lower.includes("clia")) {
          reason = "METHOD ROW";
        } else if (lower.includes("interpretation") || lower.includes("note:") || lower.includes("comments:") || lower.includes("reference:")) {
          reason = "NOTE / INTERPRETATION BLOCK";
        } else if (lower.includes("test") && (lower.includes("result") || lower.includes("unit") || lower.includes("biological"))) {
          reason = "TABLE COLUMN HEADER";
        } else if (lower.includes("page ") || lower.includes("authenticated") || lower.includes("end of report")) {
          reason = "PAGE FOOTER / SYSTEM LINE";
        }

        console.log(`  [DROPPED] y=${y.toFixed(1)} [${reason}]: "${lineText}"`);
      }
    }
  }
}

runDumpParse().catch((err) => {
  console.error("Dump parse error:", err);
  process.exit(1);
});
