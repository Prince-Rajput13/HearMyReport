import assert from "node:assert";
import { sanitizeMedicalText, parseAnswerList } from "../src/lib/engine/sanitizer";

console.log("=================================================");
console.log("      MEDICAL TEXT & SPEECH SANITIZER TESTS       ");
console.log("=================================================\n");

// Test 1: Specified requirement test case
const rawInput1 = "* **Fasting Blood Sugar**: Your value is 141";
const sanitized1 = sanitizeMedicalText(rawInput1);
console.log("1. Testing specified requirement test case:");
console.log(`   Raw:       "${rawInput1}"`);
console.log(`   Sanitized: "${sanitized1}"`);
assert.strictEqual(
  sanitized1,
  "Fasting Blood Sugar: Your value is 141",
  "Must strip bullet and bold markdown cleanly"
);
console.log("   ✓ Specified test case passed.\n");

// Test 2: Multi-line bullet list into clean spoken sentences
const rawInput2 = `
- **Hemoglobin**: 13.5 g/dL, within normal range
- **Total Leukocytes**: 10570 /uL, slightly elevated
- **Platelets**: 250 10^3/uL, normal
`;
const sanitized2 = sanitizeMedicalText(rawInput2);
console.log("2. Testing multi-line bullet conversion:");
console.log(`   Sanitized: "${sanitized2}"`);
assert.strictEqual(
  sanitized2,
  "Hemoglobin: 13.5 g/dL, within normal range. Total Leukocytes: 10570 /uL, slightly elevated. Platelets: 250 10^3/uL, normal",
  "Must convert multi-line bullets into proper sentences"
);
console.log("   ✓ Multi-line bullet conversion passed.\n");

// Test 3: Markdown headers and backticks
const rawInput3 = "### Diagnostic Summary\nYour `Serum Potassium` is **6.6 mmol/L** #critical";
const sanitized3 = sanitizeMedicalText(rawInput3);
console.log("3. Testing headers, backticks, and inline markdown:");
console.log(`   Sanitized: "${sanitized3}"`);
assert.strictEqual(
  sanitized3,
  "Diagnostic Summary. Your Serum Potassium is 6.6 mmol/L #critical",
  "Must strip headers and backticks while preserving clinical symbols"
);
console.log("   ✓ Headers and code backticks passed.\n");

// Test 4: Repeated whitespace and line collapses
const rawInput4 = "  Your   TSH   is    7.8  uIU/mL  ,   above   normal .  ";
const sanitized4 = sanitizeMedicalText(rawInput4);
console.log("4. Testing repeated whitespace collapsing:");
console.log(`   Sanitized: "${sanitized4}"`);
assert.strictEqual(
  sanitized4,
  "Your TSH is 7.8 uIU/mL, above normal.",
  "Must collapse repeated whitespace and fix punctuation spacing"
);
console.log("   ✓ Whitespace collapse passed.\n");

// Test 5: UI multi-test answer parsing
const answerList = parseAnswerList(sanitized2);
console.log("5. Testing parseAnswerList for multi-test UI display:");
console.log(`   List items (${answerList.length}):`, answerList);
assert.strictEqual(answerList.length, 3, "Must split 3 distinct test sentences");
console.log("   ✓ Multi-test list parsing passed.\n");

console.log("=================================================");
console.log("ALL MEDICAL TEXT SANITIZER UNIT TESTS PASSED!    ");
console.log("=================================================\n");
