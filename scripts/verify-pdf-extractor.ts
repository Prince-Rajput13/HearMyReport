import * as fs from "fs";
import { DefaultPDFExtractor } from "../src/lib/pdf/extract";

async function runVerification() {
  const buffer = fs.readFileSync("./data/sample-report.pdf");
  const extractor = new DefaultPDFExtractor();
  const res = await extractor.extractFromBuffer(buffer, "31-45");

  console.log("=== PDF EXTRACTION VERIFICATION ===");
  console.log("Total Pages:", res.totalPages);
  console.log("Scanned Pages Flagged:", res.scannedPages);
  console.log("Unparsed Rows Count:", res.unparsedRows.length);
  console.log("Total Parsed Tests:", res.tests.length);

  const normals = res.tests.filter((t) => t.status === "NORMAL");
  const highs = res.tests.filter((t) => t.status === "HIGH");
  const lows = res.tests.filter((t) => t.status === "LOW");
  const unspec = res.tests.filter((t) => t.status === "UNSPECIFIED");

  console.log("=== ALL PARSED TESTS ===");
  res.tests.forEach((t, i) => {
    console.log(`${i + 1}. [${t.name}] = ${t.value} ${t.unit} (Ref: "${t.referenceRangeText}", Status: ${t.status}, Kind: ${t.parsedRange.kind})`);
  });

  // 1. Critical Potassium Check
  const potassium = res.tests.find((t) => t.name.includes("Potassium"));
  console.log("\n1. Critical Potassium Test:");
  console.log(`   Name: ${potassium?.name}, Value: ${potassium?.value} ${potassium?.unit}`);
  console.log(`   Status: ${potassium?.status}, Deviation: ${potassium?.deviationLevel}`);
  if (potassium?.deviationLevel !== "CRITICAL") {
    throw new Error(`Expected Potassium deviation to be CRITICAL, got: ${potassium?.deviationLevel}`);
  }

  // 2. Age-Straddling Alkaline Phosphatase Check
  const alp = res.tests.find((t) => t.name.includes("Alkaline Phosphatase"));
  console.log("\n2. Age-Straddling Test (Alkaline Phosphatase):");
  console.log(`   Name: ${alp?.name}, Status: ${alp?.status}`);
  console.log(`   Straddle Note: "${alp?.ageStraddleNote}"`);
  if (alp?.status !== "UNSPECIFIED" || !alp?.ageStraddleNote) {
    throw new Error(`Expected ALP to be UNSPECIFIED with straddle note, got status: ${alp?.status}`);
  }

  // 3. Qualitative Urine Protein Check
  const protein = res.tests.find((t) => t.name.includes("Protein") && t.name.includes("Urine"));
  console.log("\n3. Qualitative Test (Urine Protein):");
  console.log(`   Name: ${protein?.name}, Value: ${protein?.value}, Status: ${protein?.status}`);
  if (protein?.status !== "NORMAL") {
    throw new Error(`Expected Urine Protein to be NORMAL, got: ${protein?.status}`);
  }

  // 4. Scanned Page Check
  console.log("\n4. Scanned Page Detection:");
  console.log(`   Scanned pages detected: ${JSON.stringify(res.scannedPages)}`);
  if (!res.scannedPages.includes(22)) {
    throw new Error(`Expected page 22 to be detected as SCANNED_UNSUPPORTED`);
  }

  // 5. Unparsed Row Check
  console.log("\n5. Unparsed Malformed Row Detection:");
  console.log(`   Unparsed rows: ${res.unparsedRows.map((u) => u.rawText).join(", ")}`);
  if (res.unparsedRows.length !== 1) {
    throw new Error(`Expected exactly 1 unparsed row, got: ${res.unparsedRows.length}`);
  }

  console.log("\nALL PHASE 2 PDF EXTRACTION CHECKS PASSED PERFECTLY!");
}

runVerification().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
