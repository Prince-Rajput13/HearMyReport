import * as fs from "fs";
import * as path from "path";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

interface TestRowDef {
  name: string;
  result: string;
  flag: string;
  unit: string;
  refRange: string;
  isUnparsed?: boolean;
}

// Exactly: 45 Normal + 5 Abnormal + 1 Critical + 1 Age-Straddling + 1 Qualitative + 1 Unparsed Row = 54 items across 21 pages
const testDistribution: TestRowDef[][] = [
  // Page 1: CBC Part 1 (1 abnormal, 2 normal)
  [
    { name: "Hemoglobin", result: "9.2", flag: "L", unit: "g/dL", refRange: "13.0 - 17.0" }, // Abnormal 1 (Low)
    { name: "Total Leukocyte Count (WBC)", result: "7200", flag: "", unit: "/cumm", refRange: "4000 - 11000" }, // Normal 1
    { name: "Platelet Count", result: "240", flag: "", unit: "10^3/uL", refRange: "150 - 450" }, // Normal 2
  ],
  // Page 2: CBC Part 2 (3 normal)
  [
    { name: "RBC Count", result: "4.8", flag: "", unit: "mill/cumm", refRange: "4.5 - 5.5" }, // Normal 3
    { name: "Packed Cell Volume (PCV)", result: "42.0", flag: "", unit: "%", refRange: "38.0 - 50.0" }, // Normal 4
    { name: "Mean Corpuscular Volume (MCV)", result: "88.0", flag: "", unit: "fL", refRange: "80.0 - 100.0" }, // Normal 5
  ],
  // Page 3: CBC Part 3 (3 normal)
  [
    { name: "Mean Corpuscular Hemoglobin (MCH)", result: "29.5", flag: "", unit: "pg", refRange: "27.0 - 33.0" }, // Normal 6
    { name: "Mean Corpuscular Hemoglobin Concentration (MCHC)", result: "33.5", flag: "", unit: "g/dL", refRange: "32.0 - 36.0" }, // Normal 7
    { name: "Red Cell Distribution Width (RDW-CV)", result: "13.2", flag: "", unit: "%", refRange: "11.5 - 14.5" }, // Normal 8
  ],
  // Page 4: CBC Differential (3 normal)
  [
    { name: "Neutrophils Percentage", result: "62", flag: "", unit: "%", refRange: "40 - 75" }, // Normal 9
    { name: "Lymphocytes Percentage", result: "30", flag: "", unit: "%", refRange: "20 - 45" }, // Normal 10
    { name: "Monocytes Percentage", result: "5", flag: "", unit: "%", refRange: "2 - 10" }, // Normal 11
  ],
  // Page 5: CBC Differential & Absolutes (3 normal)
  [
    { name: "Eosinophils Percentage", result: "2.5", flag: "", unit: "%", refRange: "1.0 - 6.0" }, // Normal 12
    { name: "Basophils Percentage", result: "0.5", flag: "", unit: "%", refRange: "0.0 - 1.0" }, // Normal 13
    { name: "Absolute Neutrophil Count (ANC)", result: "4460", flag: "", unit: "/cumm", refRange: "2000 - 7000" }, // Normal 14
  ],
  // Page 6: CBC Absolutes Continued (3 normal)
  [
    { name: "Absolute Lymphocyte Count (ALC)", result: "2160", flag: "", unit: "/cumm", refRange: "1000 - 3000" }, // Normal 15
    { name: "Absolute Eosinophil Count (AEC)", result: "180", flag: "", unit: "/cumm", refRange: "40 - 440" }, // Normal 16
    { name: "Erythrocyte Sedimentation Rate (ESR)", result: "12", flag: "", unit: "mm/hr", refRange: "0 - 15" }, // Normal 17
  ],
  // Page 7: Diabetes & Glycemic (1 abnormal, 2 normal)
  [
    { name: "Fasting Blood Glucose", result: "145", flag: "H", unit: "mg/dL", refRange: "70 - 99" }, // Abnormal 2 (High)
    { name: "Postprandial Blood Glucose", result: "135", flag: "", unit: "mg/dL", refRange: "< 140" }, // Normal 18
    { name: "HbA1c", result: "5.4", flag: "", unit: "%", refRange: "< 5.7" }, // Normal 19
  ],
  // Page 8: Lipid Profile Part 1 (1 abnormal, 2 normal)
  [
    { name: "Total Cholesterol", result: "245", flag: "H", unit: "mg/dL", refRange: "< 200" }, // Abnormal 3 (High)
    { name: "HDL Cholesterol", result: "48", flag: "", unit: "mg/dL", refRange: "> 40" }, // Normal 20
    { name: "LDL Cholesterol", result: "125", flag: "", unit: "mg/dL", refRange: "< 130" }, // Normal 21
  ],
  // Page 9: Lipid Profile Part 2 (3 normal)
  [
    { name: "Triglycerides", result: "140", flag: "", unit: "mg/dL", refRange: "< 150" }, // Normal 22
    { name: "VLDL Cholesterol", result: "28", flag: "", unit: "mg/dL", refRange: "< 30" }, // Normal 23
    { name: "Non-HDL Cholesterol", result: "145", flag: "", unit: "mg/dL", refRange: "< 160" }, // Normal 24
  ],
  // Page 10: Liver Function Part 1 (1 abnormal, 2 normal)
  [
    { name: "SGPT (ALT)", result: "68", flag: "H", unit: "U/L", refRange: "< 45" }, // Abnormal 4 (High)
    { name: "SGOT (AST)", result: "28", flag: "", unit: "U/L", refRange: "< 40" }, // Normal 25
    { name: "Bilirubin Total", result: "0.8", flag: "", unit: "mg/dL", refRange: "0.2 - 1.2" }, // Normal 26
  ],
  // Page 11: Liver Function Part 2 (3 normal)
  [
    { name: "Bilirubin Direct", result: "0.2", flag: "", unit: "mg/dL", refRange: "0.0 - 0.3" }, // Normal 27
    { name: "Bilirubin Indirect", result: "0.6", flag: "", unit: "mg/dL", refRange: "0.2 - 0.9" }, // Normal 28
    { name: "Gamma Glutamyl Transferase (GGT)", result: "32", flag: "", unit: "U/L", refRange: "< 55" }, // Normal 29
  ],
  // Page 12: Liver Proteins & Age-Straddling Test (2 normal, 1 age-straddling)
  [
    { name: "Total Protein", result: "7.2", flag: "", unit: "g/dL", refRange: "6.4 - 8.3" }, // Normal 30
    { name: "Serum Albumin", result: "4.2", flag: "", unit: "g/dL", refRange: "3.5 - 5.2" }, // Normal 31
    // Age Straddling Test: 18-40 vs 41-60 splits bucket 31-45!
    { name: "Alkaline Phosphatase (ALP)", result: "135", flag: "", unit: "U/L", refRange: "18-40 yrs: 30-100; 41-60 yrs: 50-130" },
  ],
  // Page 13: Kidney Function Part 1 (3 normal)
  [
    { name: "Serum Creatinine", result: "0.9", flag: "", unit: "mg/dL", refRange: "0.7 - 1.3" }, // Normal 32
    { name: "Blood Urea", result: "26", flag: "", unit: "mg/dL", refRange: "17 - 43" }, // Normal 33
    { name: "Blood Urea Nitrogen (BUN)", result: "12", flag: "", unit: "mg/dL", refRange: "7 - 20" }, // Normal 34
  ],
  // Page 14: Kidney Function Part 2 (3 normal)
  [
    { name: "Uric Acid", result: "5.2", flag: "", unit: "mg/dL", refRange: "3.5 - 7.2" }, // Normal 35
    { name: "Estimated Glomerular Filtration Rate (eGFR)", result: "98", flag: "", unit: "mL/min", refRange: "> 90" }, // Normal 36
    { name: "Serum Calcium", result: "9.4", flag: "", unit: "mg/dL", refRange: "8.8 - 10.2" }, // Normal 37
  ],
  // Page 15: Electrolytes & CRITICAL Potassium (2 normal, 1 critical)
  [
    { name: "Serum Sodium", result: "141", flag: "", unit: "mmol/L", refRange: "136 - 145" }, // Normal 38
    // Critical 1: Potassium 6.6 with explicit CRITICAL flag
    { name: "Serum Potassium", result: "6.6", flag: "CRITICAL", unit: "mmol/L", refRange: "3.5 - 5.1" },
    { name: "Serum Chloride", result: "102", flag: "", unit: "mmol/L", refRange: "98 - 107" }, // Normal 39
  ],
  // Page 16: Minerals (2 normal)
  [
    { name: "Serum Phosphorus", result: "3.6", flag: "", unit: "mg/dL", refRange: "2.5 - 4.5" }, // Normal 40
    { name: "Serum Magnesium", result: "2.1", flag: "", unit: "mg/dL", refRange: "1.7 - 2.4" }, // Normal 41
  ],
  // Page 17: Thyroid Profile (1 abnormal, 2 normal)
  [
    { name: "TSH (Thyroid Stimulating Hormone)", result: "7.8", flag: "H", unit: "uIU/mL", refRange: "0.40 - 4.20" }, // Abnormal 5 (High)
    { name: "Free T3 (FT3)", result: "3.1", flag: "", unit: "pg/mL", refRange: "2.0 - 4.4" }, // Normal 42
    { name: "Free T4 (FT4)", result: "1.2", flag: "", unit: "ng/dL", refRange: "0.9 - 1.7" }, // Normal 43
  ],
  // Page 18: Vitamins (2 normal)
  [
    { name: "Vitamin D (25-OH)", result: "32.0", flag: "", unit: "ng/mL", refRange: "30.0 - 100.0" }, // Normal 44
    { name: "Vitamin B12", result: "380", flag: "", unit: "pg/mL", refRange: "211 - 911" }, // Normal 45
  ],
  // Page 19: Unparsed Malformed Row (1 item)
  [
    { name: "### UNREADABLE CORRUPT_DATA ###", result: "", flag: "", unit: "", refRange: "", isUnparsed: true },
  ],
  // Page 20: Qualitative Urine Protein (1 qualitative item)
  [
    { name: "Urine Routine - Protein", result: "Negative", flag: "", unit: "", refRange: "Negative" },
  ],
  // Page 21: Spacer Final Table Summary (Blank row placeholder)
  [
    { name: "Specimen Integrity", result: "Satisfactory", flag: "", unit: "", refRange: "Satisfactory" },
  ],
];

export async function generateSampleReportPdf(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Pages 1 through 21: Diagnostic Table rows
  for (let pageIdx = 0; pageIdx < testDistribution.length; pageIdx++) {
    const pageNum = pageIdx + 1;
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 dimensions
    const rows = testDistribution[pageIdx];

    // Header banner
    page.drawRectangle({
      x: 30,
      y: 775,
      width: 535,
      height: 45,
      color: rgb(0.05, 0.35, 0.6),
    });

    page.drawText("METRO-HEALTH DIAGNOSTIC CENTER (NABL ACCREDITED)", {
      x: 45,
      y: 800,
      size: 13,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText("Patient: DEMO PATIENT | Age: 42 Yrs | Gender: Male | Sample ID: MH-2026-99214", {
      x: 45,
      y: 784,
      size: 9,
      font: fontRegular,
      color: rgb(0.9, 0.95, 1.0),
    });

    // Column headers
    const headerY = 740;
    page.drawRectangle({
      x: 30,
      y: headerY - 6,
      width: 535,
      height: 22,
      color: rgb(0.92, 0.94, 0.97),
    });

    page.drawText("Test Name", { x: 45, y: headerY, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
    page.drawText("Result", { x: 250, y: headerY, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
    page.drawText("Flag", { x: 345, y: headerY, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
    page.drawText("Unit", { x: 385, y: headerY, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
    page.drawText("Bio. Ref. Interval", { x: 460, y: headerY, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.2) });

    // Draw rows
    let currentY = 705;
    for (const row of rows) {
      if (row.isUnparsed) {
        // Draw unparsed corrupt line
        page.drawText("### UNREADABLE CORRUPT_DATA ###", {
          x: 45,
          y: currentY,
          size: 9,
          font: fontRegular,
          color: rgb(0.8, 0.1, 0.1),
        });
        currentY -= 35;
        continue;
      }

      page.drawText(row.name, {
        x: 45,
        y: currentY,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.1, 0.1, 0.1),
      });

      page.drawText(row.result, {
        x: 250,
        y: currentY,
        size: 9,
        font: row.flag ? fontBold : fontRegular,
        color: row.flag === "CRITICAL" ? rgb(0.8, 0, 0) : row.flag ? rgb(0.7, 0.2, 0) : rgb(0.1, 0.1, 0.1),
      });

      if (row.flag) {
        page.drawText(row.flag, {
          x: 345,
          y: currentY,
          size: 8.5,
          font: fontBold,
          color: row.flag === "CRITICAL" ? rgb(0.8, 0, 0) : rgb(0.7, 0.2, 0),
        });
      }

      if (row.unit) {
        page.drawText(row.unit, {
          x: 385,
          y: currentY,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.3, 0.3, 0.3),
        });
      }

      // Handle multi-line age bands in ref range display
      if (row.refRange.includes(";")) {
        const parts = row.refRange.split(";");
        page.drawText(parts[0].trim(), {
          x: 460,
          y: currentY,
          size: 8,
          font: fontRegular,
          color: rgb(0.3, 0.3, 0.3),
        });
        if (parts[1]) {
          page.drawText(parts[1].trim(), {
            x: 460,
            y: currentY - 12,
            size: 8,
            font: fontRegular,
            color: rgb(0.3, 0.3, 0.3),
          });
        }
        currentY -= 15;
      } else {
        page.drawText(row.refRange, {
          x: 460,
          y: currentY,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.3, 0.3, 0.3),
        });
      }

      currentY -= 35;
    }

    // Page footer
    page.drawText(`Page ${pageNum} of 22 | Automated Laboratory Information System`, {
      x: 180,
      y: 35,
      size: 8,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5),
    });
  }

  // Page 22: Scanned Image Page (< 40 characters of text total + large image rectangle)
  const scannedPage = pdfDoc.addPage([595.28, 841.89]);
  
  // Exactly 18 characters of text (< 40 characters)
  scannedPage.drawText("SCANNED ATTACHMENT", {
    x: 210,
    y: 780,
    size: 12,
    font: fontBold,
    color: rgb(0.3, 0.3, 0.3),
  });

  // Large gray rectangle representing embedded bitmap image scan
  scannedPage.drawRectangle({
    x: 50,
    y: 120,
    width: 495,
    height: 620,
    color: rgb(0.88, 0.88, 0.88),
    borderColor: rgb(0.6, 0.6, 0.6),
    borderWidth: 2,
  });

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}

// CLI direct run
if (require.main === module || process.argv[1]?.includes("generate-sample-pdf")) {
  generateSampleReportPdf().then((bytes) => {
    const outPath = path.join(process.cwd(), "data", "sample-report.pdf");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(bytes));
    console.log(`Successfully generated 22-page synthetic PDF at: ${outPath} (${bytes.length} bytes)`);
  });
}
