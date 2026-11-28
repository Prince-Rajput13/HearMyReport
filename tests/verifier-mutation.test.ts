import { applyLexiconRespellings, recordWinningRespelling, winningLexiconCache } from "../src/lib/voice/lexicon";
import { normalizeSpokenNumbers } from "../src/lib/voice/number-parser";
import {
  getCachedClip,
  setCachedClip,
  sharedGenericClips,
  verifyClaimText,
  verifyTranscriptMatch,
} from "../src/lib/voice/verify";
import { assembleBriefingSentences, buildAgeSensitiveSentence } from "../src/lib/engine/templates";
import { TestResult } from "../src/types/domain";

async function runVerifierMutationTests() {
  console.log("=================================================");
  console.log("    HEARMYREPORT INDEPENDENT VERIFIER MUTATIONS   ");
  console.log("=================================================\n");

  let totalTests = 0;
  let passedTests = 0;

  function assert(condition: boolean, description: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${description}`);
    } else {
      console.error(`  [FAIL] ${description}`);
      throw new Error(`Assertion failed: ${description}`);
    }
  }

  const hemoglobinTest: TestResult = {
    name: "Hemoglobin",
    canonicalName: "Hemoglobin",
    value: 7.4,
    numericValue: 7.4,
    unit: "g/dL",
    referenceRangeText: "12.0 - 16.0",
    parsedRange: { kind: "TWO_SIDED", low: 12.0, high: 16.0, rawText: "12.0 - 16.0" },
    status: "LOW",
    deviationLevel: "CRITICAL",
    flagFromReport: "LOW",
    pageNumber: 3,
    ageSensitive: false,
  };

  const plateletTest: TestResult = {
    name: "Platelets",
    canonicalName: "Platelets",
    value: 142,
    numericValue: 142,
    unit: "10^3/uL",
    referenceRangeText: "150 - 450",
    parsedRange: { kind: "TWO_SIDED", low: 150, high: 450, rawText: "150 - 450" },
    status: "LOW",
    deviationLevel: "MILD",
    flagFromReport: "LOW",
    pageNumber: 3,
    ageSensitive: false,
  };

  const potassiumTest: TestResult = {
    name: "Serum Potassium",
    canonicalName: "Serum Potassium",
    value: 6.2,
    numericValue: 6.2,
    unit: "mmol/L",
    referenceRangeText: "3.5 - 5.1",
    parsedRange: { kind: "TWO_SIDED", low: 3.5, high: 5.1, rawText: "3.5 - 5.1" },
    status: "HIGH",
    deviationLevel: "CRITICAL",
    flagFromReport: "CRITICAL",
    pageNumber: 15,
    ageSensitive: false,
  };

  // 1. Spoken number normalization
  console.log("--- 1. Deterministic Spoken Number Parsing ---");
  assert(normalizeSpokenNumbers("seven point one") === "7.1", "Normalizes 'seven point one' -> 7.1");
  assert(normalizeSpokenNumbers("seven point four") === "7.4", "Normalizes 'seven point four' -> 7.4");
  assert(normalizeSpokenNumbers("one hundred forty two") === "142", "Normalizes 'one hundred forty two' -> 142");
  
  const validSpokenTranscript = "your hemoglobin is seven point four grams, which is low";
  const validRes = verifyTranscriptMatch(validSpokenTranscript, "Your Hemoglobin is 7.4 g/dL, which is low.", hemoglobinTest);
  assert(validRes.passed === true, "Valid transcript with spoken number words matches truth");

  // 2. Mutation (a): Wrong number ("7.1" vs "7.4")
  console.log("\n--- 2. Mutation (a): Wrong Number Rejection ---");
  const mutatedNumberRes = verifyTranscriptMatch(
    "your hemoglobin is 7.1 g/dL, which is low",
    "Your Hemoglobin is 7.4 g/dL, which is low.",
    hemoglobinTest
  );
  assert(mutatedNumberRes.passed === false && mutatedNumberRes.isNumericMismatch === true, "Rejects mutated number '7.1' when expected '7.4'");

  const mutatedSpokenRes = verifyTranscriptMatch(
    "your hemoglobin is seven point one grams, which is low",
    "Your Hemoglobin is 7.4 g/dL, which is low.",
    hemoglobinTest
  );
  assert(mutatedSpokenRes.passed === false && mutatedSpokenRes.isNumericMismatch === true, "Rejects spoken 'seven point one' when expected 7.4");

  // 3. Mutation (b): Dropped digit ("14" vs "142")
  console.log("\n--- 3. Mutation (b): Dropped Digit Rejection ---");
  const droppedDigitRes = verifyTranscriptMatch(
    "your platelets are 14, which is low",
    "Your Platelets are 142, which is low.",
    plateletTest
  );
  assert(droppedDigitRes.passed === false && droppedDigitRes.isNumericMismatch === true, "Rejects dropped digit ('14' vs expected '142')");

  const droppedDigitSpoken = verifyTranscriptMatch(
    "your platelets are fourteen, which is low",
    "Your Platelets are 142, which is low.",
    plateletTest
  );
  assert(droppedDigitSpoken.passed === false && droppedDigitSpoken.isNumericMismatch === true, "Rejects spoken dropped digit ('fourteen' vs expected 142)");

  // 4. Mutation (c): Flipped Polarity ("LOW" vs "HIGH")
  console.log("\n--- 4. Mutation (c): Polarity Flip Rejection ---");
  const flippedLowToHigh = verifyTranscriptMatch(
    "your hemoglobin is 7.4 g/dL, which is high",
    "Your Hemoglobin is 7.4 g/dL, which is low.",
    hemoglobinTest
  );
  assert(flippedLowToHigh.passed === false && flippedLowToHigh.reason?.includes("Polarity inversion") === true, "Rejects claiming 'high' for a LOW test");

  const flippedHighToLow = verifyTranscriptMatch(
    "your potassium is 6.2 mmol/L, which is low",
    "Your Potassium is 6.2 mmol/L, which is high.",
    potassiumTest
  );
  assert(flippedHighToLow.passed === false && flippedHighToLow.reason?.includes("Polarity inversion") === true, "Rejects claiming 'low' for a HIGH test");

  // 5. Mutation (d): Swapped values between tests
  console.log("\n--- 5. Mutation (d): Swapped Values Rejection ---");
  const otherTests = [plateletTest, potassiumTest];
  const swappedRes = verifyTranscriptMatch(
    "your hemoglobin is 142 g/dL, which is low",
    "Your Hemoglobin is 7.4 g/dL, which is low.",
    hemoglobinTest,
    otherTests
  );
  assert(swappedRes.passed === false && swappedRes.isNumericMismatch === true, "Rejects Hemoglobin read with Platelet value 142");

  const claimSwap = verifyClaimText("Your Hemoglobin is 142, which is low.", hemoglobinTest, [plateletTest]);
  assert(claimSwap.valid === false && claimSwap.errors.some((e) => e.includes("swapped value")), "verifyClaimText catches cross-test swapped values");

  // 6. Medical Pronunciation Lexicon & Winning Cache
  console.log("\n--- 6. Medical Pronunciation Lexicon & Winning Cache ---");
  const { respelledText, appliedTerms } = applyLexiconRespellings("Serum Creatinine is high.");
  assert(appliedTerms.includes("Creatinine"), "Lexicon identifies 'Creatinine' for phonetic respelling");
  assert(respelledText.includes("kree-AT-uh-neen"), "Phonetic respelling substituted");

  recordWinningRespelling("Creatinine", "kree-AH-tih-neen");
  assert(winningLexiconCache.get("creatinine") === "kree-AH-tih-neen", "Winning respelling recorded in cache");

  // 7. Generic Non-PII Shared Clips & Bounded Cache
  console.log("\n--- 7. Generic Non-PII Clips & Bounded Cache ---");
  const disclaimerText = "I explain what your report says. I am not a doctor.";
  const fakeWav = Buffer.from("RIFF1234WAVEfmt ");
  setCachedClip("generic-test-clip-1", fakeWav, disclaimerText, "session-test");
  assert(sharedGenericClips.has("generic-test-clip-1"), "Generic disclaimer stored in shared generic cache");
  assert(getCachedClip("generic-test-clip-1") !== undefined, "Cached clip retrieved successfully");

  // 8. Phase B: Age-Sensitive Single Note & Plain Status Words ("well above/below")
  console.log("\n--- 8. Phase B: Age Note Once & Plain English Status Word Checks ---");
  const ageSensitiveTest1: TestResult = {
    ...potassiumTest,
    ageSensitive: true,
  };
  const ageSensitiveTest2: TestResult = {
    ...hemoglobinTest,
    name: "Alkaline Phosphatase",
    canonicalName: "ALP",
    value: 160,
    numericValue: 160,
    unit: "U/L",
    status: "HIGH",
    deviationLevel: "MARKED",
    ageSensitive: true,
  };

  // When multiple abnormal tests are age-sensitive, age note appears exactly once
  const briefingWithAge = assembleBriefingSentences([ageSensitiveTest1, ageSensitiveTest2], []);
  const ageNotePattern = buildAgeSensitiveSentence();
  const ageNoteCount = briefingWithAge.filter((s) => s.text.includes(ageNotePattern)).length;
  assert(ageNoteCount === 1, "If any abnormal result is age-sensitive, note appears exactly once");

  // When no abnormal tests are age-sensitive, age note does not appear
  const briefingWithoutAge = assembleBriefingSentences([potassiumTest, hemoglobinTest], []);
  const noAgeCount = briefingWithoutAge.filter((s) => s.text.includes(ageNotePattern)).length;
  assert(noAgeCount === 0, "If no abnormal result is age-sensitive, note does not appear");

  // Verifier status-word check accepts 'well above' and 'slightly below'
  const claimAboveRes = verifyClaimText(
    "Your Serum Potassium is 6.2, well above the report's range of 3.5 - 5.1.",
    potassiumTest
  );
  assert(claimAboveRes.valid === true, "verifyClaimText passes with 'well above'");

  const claimBelowRes = verifyClaimText(
    "Your Platelets is 142, slightly below the report's range of 150 - 450.",
    plateletTest
  );
  assert(claimBelowRes.valid === true, "verifyClaimText passes with 'slightly below'");

  // Mutation check: Flipped direction with 'well below' for a HIGH test is strictly rejected
  const mutatedWellBelow = verifyTranscriptMatch(
    "your potassium is 6.2, well below the report's range",
    "Your Potassium is 6.2, well above the report's range.",
    potassiumTest
  );
  assert(
    mutatedWellBelow.passed === false && mutatedWellBelow.reason?.includes("Polarity inversion") === true,
    "Mutation rejected: 'well below' rejected for HIGH test"
  );

  // Mutation check: Flipped direction with 'well above' for a LOW test is strictly rejected
  const mutatedWellAbove = verifyTranscriptMatch(
    "your hemoglobin is 7.4, well above the report's range",
    "Your Hemoglobin is 7.4, well below the report's range.",
    hemoglobinTest
  );
  assert(
    mutatedWellAbove.passed === false && mutatedWellAbove.reason?.includes("Polarity inversion") === true,
    "Mutation rejected: 'well above' rejected for LOW test"
  );

  console.log("\n=================================================");
  console.log(`VERIFIER MUTATION SCORE: ${passedTests} / ${totalTests} (100% MUTATIONS REJECTED)`);
  console.log("=================================================\n");
}

runVerifierMutationTests().catch((err) => {
  console.error("Verifier mutation suite failed:", err);
  process.exit(1);
});
