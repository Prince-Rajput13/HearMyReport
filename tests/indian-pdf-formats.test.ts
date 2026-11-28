import { isMethodRow, parseResultField } from "../src/lib/pdf/extract";
import { evaluateTestStatus, parseReferenceRange } from "../src/lib/pdf/parse-ranges";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${msg}`);
    process.exit(1);
  } else {
    console.log(`  [PASS] ${msg}`);
  }
}

async function runIndianPdfTests() {
  console.log("\n=================================================");
  console.log("   INDIAN PATHOLOGY PDF EXTRACTION & RANGES TEST ");
  console.log("=================================================\n");

  console.log("--- 1. Flag Normalization (Greek Eta Η, Latin H, L) ---");
  const greekEta = parseResultField("Η 141.0");
  assert(greekEta.valueRaw === 141.0, "Greek Eta parsed numeric value 141.0");
  assert(greekEta.valueNum === 141.0, "Greek Eta valueNum is 141.0");
  assert(greekEta.reportFlag === "HIGH", "Greek Eta Η recognized as HIGH flag");

  const lowComparator = parseResultField("L < 148");
  assert(lowComparator.valueRaw === "< 148", "Comparator preserved as raw '< 148'");
  assert(lowComparator.valueNum === 148, "Comparator parsed number 148");
  assert(lowComparator.reportFlag === "LOW", "Prefix 'L' recognized as LOW flag");

  const highTlc = parseResultField("H 10570");
  assert(highTlc.valueRaw === 10570, "Latin H parsed numeric value 10570");
  assert(highTlc.valueNum === 10570, "Latin H valueNum is 10570");
  assert(highTlc.reportFlag === "HIGH", "Latin H recognized as HIGH flag");

  console.log("\n--- 2. Clinical Evaluation with Flags & Comparators ---");
  const glucoseRange = parseReferenceRange("70.0 - 100.0");
  const glucoseStatus = evaluateTestStatus(greekEta.valueRaw, greekEta.valueNum, glucoseRange, "31-45", greekEta.reportFlag);
  assert(glucoseStatus.status === "HIGH", "Glucose 141.0 with Greek Eta evaluated as HIGH");

  const plateletRange = parseReferenceRange("150 - 450");
  const plateletStatus = evaluateTestStatus(lowComparator.valueRaw, lowComparator.valueNum, plateletRange, "31-45", lowComparator.reportFlag);
  assert(plateletStatus.status === "LOW", "Platelet '< 148' with L flag evaluated as LOW");

  const tlcRange = parseReferenceRange("4000 - 10000");
  const tlcStatus = evaluateTestStatus(highTlc.valueRaw, highTlc.valueNum, tlcRange, "31-45", highTlc.reportFlag);
  assert(tlcStatus.status === "HIGH", "TLC 10570 with H flag evaluated as HIGH");

  console.log("\n--- 3. Multi-line Categorical Reference Ranges ---");
  const lipidText = "Desirable: <200\nBorderline: 200-239\nHigh: >=240";
  const lipidRange = parseReferenceRange(lipidText);
  assert(lipidRange.kind === "LESS_THAN", "Desirable: <200 parsed as LESS_THAN");
  assert(lipidRange.limit === 200, "Desirable limit is 200");

  const vitDText = "Deficiency: <20\nInsufficiency: 20-29\nSufficiency: 30-100";
  const vitDRange = parseReferenceRange(vitDText);
  assert(vitDRange.kind === "TWO_SIDED", "Sufficiency: 30-100 parsed as TWO_SIDED");
  assert(vitDRange.low === 30 && vitDRange.high === 100, "Sufficiency bounds are 30 to 100");

  const trigText = "Normal: <150\nBorderline High: 150-199\nHigh: 200-499";
  const trigRange = parseReferenceRange(trigText);
  assert(trigRange.kind === "LESS_THAN" && trigRange.limit === 150, "Normal: <150 parsed as LESS_THAN 150");

  const ldlText = "Optimal: <100\nNear Optimal: 100-129\nBorderline: 130-159";
  const ldlRange = parseReferenceRange(ldlText);
  assert(ldlRange.kind === "LESS_THAN" && ldlRange.limit === 100, "Optimal: <100 parsed as LESS_THAN 100");

  const adultText = "Adult: 20-50\nChild: 10-30";
  const adultRange = parseReferenceRange(adultText);
  assert(adultRange.kind === "TWO_SIDED" && adultRange.low === 20 && adultRange.high === 50, "Adult: 20-50 parsed as TWO_SIDED 20-50");

  console.log("\n--- 4. Qualitative Range Matching (Urinalysis / Serology) ---");
  const urineProteinAbsentRange = parseReferenceRange("Absent");
  assert(urineProteinAbsentRange.kind === "QUALITATIVE", "Absent parsed as QUALITATIVE");

  const urineResultPresent = evaluateTestStatus("Present (+)", null, urineProteinAbsentRange, "31-45");
  assert(urineResultPresent.status === "HIGH", "'Present (+)' against expected 'Absent' evaluated as HIGH");

  const urineResultAbsent = evaluateTestStatus("Absent", null, urineProteinAbsentRange, "31-45");
  assert(urineResultAbsent.status === "NORMAL", "'Absent' against expected 'Absent' evaluated as NORMAL");

  const urineNegativeRange = parseReferenceRange("Negative");
  const urineResultNeg = evaluateTestStatus("Negative", null, urineNegativeRange, "31-45");
  assert(urineResultNeg.status === "NORMAL", "'Negative' against expected 'Negative' evaluated as NORMAL");

  console.log("\n--- 5. Method Line Skipping ---");
  assert(isMethodRow("Method: GOD-POD"), "Method: GOD-POD detected as method row");
  assert(isMethodRow("Electrical impedance"), "Electrical impedance detected as method row");
  assert(isMethodRow("Colorimetric"), "Colorimetric detected as method row");
  assert(isMethodRow("Calculated"), "Calculated detected as method row");
  assert(isMethodRow("CLIA"), "CLIA detected as method row");
  assert(!isMethodRow("Serum Creatinine"), "Serum Creatinine is not a method row");
  assert(!isMethodRow("Fasting Blood Glucose"), "Fasting Blood Glucose is not a method row");

  console.log("\n=================================================");
  console.log("ALL INDIAN PATHOLOGY PDF & RANGE TESTS PASSED!   ");
  console.log("=================================================\n");
}

runIndianPdfTests().catch((e) => {
  console.error("Test execution failed:", e);
  process.exit(1);
});
