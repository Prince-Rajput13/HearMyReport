/**
 * Deterministic clinical panel grouping helper for lab tests.
 * Used when assembling narrated briefing facts packets and summary groupings.
 */
export function inferClinicalPanel(testName: string, canonicalName?: string): string {
  const n = `${testName} ${canonicalName || ""}`.toLowerCase();

  if (/\b(cholesterol|triglyceride|hdl|ldl|vldl|non-hdl|lipid)\b/i.test(n)) {
    return "Cholesterol and lipids";
  }
  if (/\b(glucose|sugar|hba1c|eag|estimated average glucose|fasting|postprandial|ppbs|fbs)\b/i.test(n)) {
    return "Blood sugar";
  }
  if (/\b(hemoglobin|haemoglobin|rbc|wbc|platelet|hematocrit|pcv|mcv|mch|mchc|rdw|neutrophil|lymphocyte|monocyte|eosinophil|basophil|esr|mpv|pdw|pct)\b/i.test(n) && !/\b(electrophoresis|hb\s*a|hb\s*a2|hb\s*f|foetal|fetal|p2|p3|hba1c)\b/i.test(n)) {
    return "Complete blood count";
  }
  if (/\b(hb\s*a|hb\s*a2|hb\s*f|foetal|fetal|p2\s*peak|p3\s*peak|electrophoresis|hplc)\b/i.test(n)) {
    return "Hemoglobin electrophoresis";
  }
  if (/\b(sgot|sgpt|ast|alt|alp|alkaline phosphatase|bilirubin|ggt|albumin|globulin|total protein|a\/g ratio|liver)\b/i.test(n)) {
    return "Liver function";
  }
  if (/\b(creatinine|urea|bun|uric acid|egfr|cystatin|kidney|renal|microalbumin)\b/i.test(n)) {
    return "Kidney function";
  }
  if (/\b(tsh|t3|t4|thyroid|ft3|ft4|anti-tpo)\b/i.test(n)) {
    return "Thyroid";
  }
  if (/\b(sodium|potassium|chloride|bicarbonate|calcium|phosphorus|magnesium|electrolyte)\b/i.test(n)) {
    return "Electrolytes and minerals";
  }
  if (/\b(vitamin|b12|folate|folic|ferritin|iron|tibc|transferrin|25-oh)\b/i.test(n)) {
    return "Vitamins and iron";
  }
  if (/\b(ige|immunoglobulin|crp|hs-crp|rheumatoid|aso|ana)\b/i.test(n)) {
    return "Allergy and inflammation";
  }
  if (/\b(urine|urinalysis|pus cells|epithelial|specific gravity|ketone|urobilinogen)\b/i.test(n)) {
    return "Urine examination";
  }

  return "Other laboratory tests";
}
