import * as fs from "fs";
import * as path from "path";
import { resolveQuestion } from "../src/lib/engine/qa-ladder";
import { DefaultPDFExtractor } from "../src/lib/pdf/extract";
import { TestResult } from "../src/types/domain";

interface TestCase {
  id: number;
  query: string;
  expectedTestNames: string[];
  expectedStatus?: string;
  expectedValue?: string | number;
  description: string;
}

const QA_TEST_CASES: TestCase[] = [
  // 1. Exact Name Matches
  {
    id: 1,
    query: "What is my Hemoglobin level?",
    expectedTestNames: ["Hemoglobin"],
    expectedStatus: "LOW",
    expectedValue: 9.2,
    description: "Exact match for abnormal low test",
  },
  {
    id: 2,
    query: "Tell me about my Serum Potassium",
    expectedTestNames: ["Serum Potassium"],
    expectedStatus: "HIGH",
    expectedValue: 6.6,
    description: "Exact match for critical alert test",
  },
  {
    id: 3,
    query: "Check my Serum Creatinine",
    expectedTestNames: ["Serum Creatinine"],
    expectedStatus: "NORMAL",
    expectedValue: 0.9,
    description: "Exact match for normal kidney test",
  },

  // 2. Lay Terms - Diabetes & Blood Sugar
  {
    id: 4,
    query: "How is my sugar?",
    expectedTestNames: ["Fasting Blood Glucose", "Postprandial Blood Glucose", "HbA1c"],
    description: "Colloquial term 'sugar' resolving to glycemic markers",
  },
  {
    id: 5,
    query: "What is my blood sugar reading?",
    expectedTestNames: ["Fasting Blood Glucose", "Postprandial Blood Glucose"],
    description: "Phrase 'blood sugar' resolving to fasting and postprandial glucose",
  },
  {
    id: 6,
    query: "What is my HbA1c result?",
    expectedTestNames: ["HbA1c"],
    expectedStatus: "NORMAL",
    expectedValue: 5.4,
    description: "Specific glycated hemoglobin query",
  },

  // 3. Lay Terms - Kidney Function
  {
    id: 7,
    query: "Are my kidney tests normal?",
    expectedTestNames: ["Serum Creatinine", "Blood Urea Nitrogen (BUN)", "Uric Acid", "Estimated Glomerular Filtration Rate (eGFR)", "Blood Urea"],
    description: "Lay term 'kidney' resolving to renal panel",
  },
  {
    id: 8,
    query: "What does my renal profile say?",
    expectedTestNames: ["Serum Creatinine", "Blood Urea Nitrogen (BUN)", "Blood Urea", "Estimated Glomerular Filtration Rate (eGFR)"],
    description: "Term 'renal' mapping to kidney function tests",
  },

  // 4. Lay Terms - Cholesterol & Lipid Profile
  {
    id: 9,
    query: "How is my cholesterol looking?",
    expectedTestNames: ["Total Cholesterol", "HDL Cholesterol", "LDL Cholesterol", "Triglycerides", "VLDL Cholesterol"],
    description: "Lay term 'cholesterol' resolving to lipid markers",
  },
  {
    id: 10,
    query: "What are my lipid test results?",
    expectedTestNames: ["Total Cholesterol", "HDL Cholesterol", "LDL Cholesterol", "Triglycerides", "VLDL Cholesterol"],
    description: "Term 'lipid' resolving to complete lipid profile",
  },
  {
    id: 11,
    query: "Check my triglycerides",
    expectedTestNames: ["Triglycerides"],
    expectedStatus: "NORMAL",
    expectedValue: 140,
    description: "Specific lipid test query",
  },

  // 5. Lay Terms - Thyroid
  {
    id: 12,
    query: "What is my thyroid status?",
    expectedTestNames: ["TSH (Thyroid Stimulating Hormone)", "Free T3 (FT3)", "Free T4 (FT4)"],
    description: "Colloquial term 'thyroid' resolving to TSH and thyroid hormones",
  },
  {
    id: 13,
    query: "What is my TSH reading?",
    expectedTestNames: ["TSH (Thyroid Stimulating Hormone)"],
    expectedStatus: "HIGH",
    expectedValue: 7.8,
    description: "Abnormal TSH inquiry",
  },

  // 6. Lay Terms - Liver & Jaundice
  {
    id: 14,
    query: "How are my liver function results?",
    expectedTestNames: ["SGPT (ALT)", "SGOT (AST)", "Bilirubin Total", "Alkaline Phosphatase (ALP)", "Total Protein", "Serum Albumin"],
    description: "Lay term 'liver' resolving to LFT panel",
  },
  {
    id: 15,
    query: "Do I have jaundice according to the bilirubin test?",
    expectedTestNames: ["Bilirubin Total", "Bilirubin Direct", "Bilirubin Indirect"],
    description: "Lay term 'jaundice' mapping to total and direct bilirubin",
  },

  // 7. Lay Terms - Blood Count / CBC
  {
    id: 16,
    query: "What is my complete blood count?",
    expectedTestNames: ["Hemoglobin", "Total Leukocyte Count (WBC)", "Platelet Count", "RBC Count", "Packed Cell Volume (PCV)"],
    description: "Phrase 'blood count' resolving to CBC core tests",
  },

  // 8. Lay Terms - Electrolytes & Minerals
  {
    id: 17,
    query: "How are my salts and electrolytes?",
    expectedTestNames: ["Serum Sodium", "Serum Potassium", "Serum Chloride"],
    description: "Indian colloquial 'salts / electrolytes' resolving to electrolyte panel",
  },
  {
    id: 18,
    query: "What are my vitamin levels?",
    expectedTestNames: ["Vitamin D (25-OH)", "Vitamin B12"],
    description: "Lay term 'vitamins' mapping to D and B12",
  },
  {
    id: 19,
    query: "Check my uric acid level",
    expectedTestNames: ["Uric Acid"],
    expectedStatus: "NORMAL",
    expectedValue: 5.2,
    description: "Uric acid test inquiry",
  },

  // 9. Qualitative Test
  {
    id: 20,
    query: "What is my urine protein result?",
    expectedTestNames: ["Urine Routine - Protein"],
    expectedStatus: "NORMAL",
    expectedValue: "Negative",
    description: "Qualitative urinalysis inquiry",
  },
];

async function runAccuracyTest() {
  console.log("=================================================");
  console.log("       HEARMYREPORT CLINICAL ACCURACY TEST        ");
  console.log("=================================================\n");

  const pdfPath = path.join(process.cwd(), "data", "sample-report.pdf");
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`Sample PDF not found at ${pdfPath}. Run generate-sample-pdf script first.`);
  }

  const pdfBuffer = fs.readFileSync(pdfPath);
  const extractor = new DefaultPDFExtractor();

  console.log("Step 1: Parsing 22-page synthetic diagnostic lab report...");
  const extracted = await extractor.extractFromBuffer(pdfBuffer, "31-45");

  // Validate Report Composition
  console.log(`   - Total Pages: ${extracted.totalPages} (Expected: 22)`);
  if (extracted.totalPages !== 22) throw new Error(`Expected 22 pages, got: ${extracted.totalPages}`);

  console.log(`   - Scanned Pages: ${JSON.stringify(extracted.scannedPages)} (Expected: [22])`);
  if (!extracted.scannedPages.includes(22)) throw new Error("Failed to detect page 22 as SCANNED_UNSUPPORTED");

  console.log(`   - Unparsed Rows: ${extracted.unparsedRows.length} (Expected: 1)`);
  if (extracted.unparsedRows.length !== 1) throw new Error("Failed to detect exactly 1 unparsed row");

  const potassium = extracted.tests.find((t) => t.name.includes("Potassium"));
  console.log(`   - Critical Potassium Flag: ${potassium?.value} ${potassium?.unit} (Deviation: ${potassium?.deviationLevel})`);
  if (potassium?.deviationLevel !== "CRITICAL") throw new Error("Potassium not marked CRITICAL");

  const alp = extracted.tests.find((t) => t.name.includes("Alkaline Phosphatase"));
  console.log(`   - Age Straddling ALP Status: ${alp?.status} (Expected: UNSPECIFIED)`);
  if (alp?.status !== "UNSPECIFIED" || !alp?.ageStraddleNote) {
    throw new Error("Age straddling ALP failed to evaluate as UNSPECIFIED with explanation");
  }

  console.log("\nStep 2: Executing 20 Standard Voice Q&A Test Cases against Report Data...\n");

  let passedCases = 0;

  for (const tc of QA_TEST_CASES) {
    const ladderResult = await resolveQuestion(tc.query, extracted.tests);

    const matchedNames = ladderResult.matchedTests.map((t) => t.name);
    const hasExpectedTest = tc.expectedTestNames.some((expected) =>
      matchedNames.some((actual) => actual.toLowerCase().includes(expected.toLowerCase()))
    );

    if (!hasExpectedTest) {
      console.error(`❌ Case ${tc.id} FAILED: "${tc.query}"`);
      console.error(`   Expected one of: [${tc.expectedTestNames.join(", ")}]`);
      console.error(`   Got matches: [${matchedNames.join(", ")}]`);
      console.error(`   Trace: ${ladderResult.resolutionTrace.join(" -> ")}`);
      throw new Error(`Accuracy test case ${tc.id} failed`);
    }

    // Verify value and status if specified
    if (tc.expectedStatus || tc.expectedValue !== undefined) {
      const primary = ladderResult.matchedTests[0];
      if (tc.expectedStatus && primary.status !== tc.expectedStatus) {
        throw new Error(`Case ${tc.id}: Expected status ${tc.expectedStatus}, got ${primary.status}`);
      }
      if (tc.expectedValue !== undefined && String(primary.value) !== String(tc.expectedValue)) {
        throw new Error(`Case ${tc.id}: Expected value ${tc.expectedValue}, got ${primary.value}`);
      }
    }

    console.log(`✓ Case ${tc.id.toString().padStart(2, " ")}: "${tc.query}" -> Matched: [${matchedNames.slice(0, 3).join(", ")}${matchedNames.length > 3 ? "..." : ""}]`);
    passedCases++;
  }

  console.log(`\n=================================================`);
  console.log(`ACCURACY SCORE: ${passedCases} / ${QA_TEST_CASES.length} (${((passedCases / QA_TEST_CASES.length) * 100).toFixed(1)}%) PASS RATE`);
  console.log(`=================================================\n`);
}

runAccuracyTest().catch((err) => {
  console.error("Clinical accuracy test failed:", err);
  process.exit(1);
});
