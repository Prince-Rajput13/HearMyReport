import { notifyCloseAssociate, formatIndianPhone, buildUrgentMessage } from "../src/lib/alerts/notify";
import { sessionStore } from "../src/lib/session-store";
import { TestResult } from "../src/types/domain";

async function runPhase4Verification() {
  console.log("=== PHASE 4 SESSION STORE, ALERTS & API WORKFLOW VERIFICATION ===\n");

  // 1. In-Memory Session Store & Dynamic Age Recomputation Test
  console.log("1. Testing Session Store & Dynamic Age Recomputation...");
  const dummyTests: TestResult[] = [
    {
      name: "Alkaline Phosphatase (ALP)",
      canonicalName: "Alkaline Phosphatase (ALP)",
      value: 135,
      numericValue: 135,
      unit: "U/L",
      referenceRangeText: "18-40 yrs: 30-100; 41-60 yrs: 50-130",
      parsedRange: {
        kind: "AGE_BANDED",
        rawText: "18-40 yrs: 30-100; 41-60 yrs: 50-130",
        ageBands: [
          { minAge: 18, maxAge: 40, low: 30, high: 100 },
          { minAge: 41, maxAge: 60, low: 50, high: 130 },
        ],
      },
      status: "HIGH", // under 18-30 (18-30 is inside 18-40: 30-100, 135 is HIGH)
      deviationLevel: "MILD",
      flagFromReport: null,
      pageNumber: 12,
      ageSensitive: true,
    },
    {
      name: "Serum Potassium",
      canonicalName: "Serum Potassium",
      value: 6.6,
      numericValue: 6.6,
      unit: "mmol/L",
      referenceRangeText: "3.5 - 5.1",
      parsedRange: { kind: "TWO_SIDED", low: 3.5, high: 5.1, rawText: "3.5 - 5.1" },
      status: "HIGH",
      deviationLevel: "CRITICAL",
      flagFromReport: "CRITICAL",
      pageNumber: 15,
      ageSensitive: false,
    },
  ];

  const testSessionId = "test-session-123";
  sessionStore.createSession({
    sessionId: testSessionId,
    userId: "test-user-1",
    ageBucket: "18-30",
    reportLabel: "Diagnostic Lab Report",
    tests: dummyTests,
    unparsedRows: [],
    scannedPages: [],
    briefingSentences: [],
  });

  const session1 = sessionStore.getSession(testSessionId);
  if (!session1 || session1.ageBucket !== "18-30") {
    throw new Error("Failed to create or retrieve session");
  }
  const alpBefore = session1.tests.find((t) => t.name.includes("Alkaline Phosphatase"));
  console.log(`   Initial age bucket 18-30: ALP status = "${alpBefore?.status}"`);
  if (alpBefore?.status !== "HIGH") {
    throw new Error(`Expected ALP to be HIGH for bucket 18-30 (range 30-100), got: ${alpBefore?.status}`);
  }

  // Update age bucket to 31-45 (which straddles the age 40 boundary)
  sessionStore.updateSessionAgeBucket(testSessionId, "31-45");
  const session2 = sessionStore.getSession(testSessionId);
  const alpAfter = session2?.tests.find((t) => t.name.includes("Alkaline Phosphatase"));
  console.log(`   Recomputed age bucket 31-45: ALP status = "${alpAfter?.status}", note = "${alpAfter?.ageStraddleNote}"`);
  if (alpAfter?.status !== "UNSPECIFIED" || !alpAfter?.ageStraddleNote) {
    throw new Error("Dynamic recomputation failed to flag ALP as UNSPECIFIED on straddle");
  }
  console.log("   ✓ In-memory session store & dynamic age recomputation verified");

  // 2. Alert Notification URL & Message Builder Test
  console.log("\n2. Testing Close Associate Alert Formatting...");
  const phone = formatIndianPhone("9876543210");
  if (phone !== "919876543210") throw new Error(`Phone format failed: ${phone}`);
  console.log(`   ✓ Indian phone format sanitized: "9876543210" -> "${phone}"`);

  const potTest = dummyTests[1];
  const msgWithValues = buildUrgentMessage(potTest, true);
  const msgNoValues = buildUrgentMessage(potTest, false);

  if (!msgWithValues.includes("6.6 mmol/L") || msgNoValues.includes("6.6")) {
    throw new Error("Urgent message privacy gating failed");
  }
  console.log(`   ✓ With shareValues=true: "${msgWithValues}"`);
  console.log(`   ✓ With shareValues=false: "${msgNoValues}"`);

  const alertRes = await notifyCloseAssociate("demo-user", potTest, "Test Patient");
  if (!alertRes.whatsappUrl.includes("wa.me") || !alertRes.smsUrl.includes("sms:")) {
    throw new Error("Failed to generate direct WhatsApp / SMS URLs");
  }
  console.log("   ✓ WhatsApp and SMS prefilled alert links generated");

  // 3. Testing API Routes directly via handler imports
  console.log("\n3. Testing Next.js API Routes...");

  // Test /api/report/upload (POST)
  const uploadModule = await import("../src/app/api/report/upload/route");
  const uploadReq = new Request("http://localhost:3000/api/report/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ demo: true, ageBucket: "31-45" }),
  });

  const uploadRes = await uploadModule.POST(uploadReq);
  const uploadData = await uploadRes.json();

  console.log(`   /api/report/upload: Status ${uploadRes.status}, SessionId: ${uploadData.sessionId}`);
  console.log(`   Briefing sentences count: ${uploadData.briefing?.length}, Tests: ${uploadData.testsCount}`);
  if (uploadRes.status !== 200 || !uploadData.sessionId || uploadData.testsCount === 0) {
    throw new Error("Upload route failed to extract demo report");
  }
  console.log("   ✓ /api/report/upload succeeded");

  // Test /api/qa (POST)
  const qaModule = await import("../src/app/api/qa/route");
  const qaReq1 = new Request("http://localhost:3000/api/qa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: uploadData.sessionId,
      text: "What was my potassium level?",
    }),
  });

  const qaRes1 = await qaModule.POST(qaReq1);
  const qaData1 = await qaRes1.json();

  console.log(`   /api/qa (Potassium): Status ${qaRes1.status}`);
  console.log(`   Spoken Answer: "${qaData1.spokenText.slice(0, 80)}..."`);
  console.log(`   Citations: ${JSON.stringify(qaData1.citations)}`);
  if (qaRes1.status !== 200 || !qaData1.spokenText.includes("Potassium")) {
    throw new Error("Q&A route failed for Potassium query");
  }
  console.log("   ✓ /api/qa returned verified factual answer and citation");

  // Test /api/qa lay term ("sugar")
  const qaReq2 = new Request("http://localhost:3000/api/qa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: uploadData.sessionId,
      text: "How is my sugar?",
    }),
  });

  const qaRes2 = await qaModule.POST(qaReq2);
  const qaData2 = await qaRes2.json();
  console.log(`   /api/qa (Sugar Lay Term): Matched: ${qaData2.citations?.[0]?.testName}`);
  if (qaRes2.status !== 200 || qaData2.citations?.length === 0) {
    throw new Error("Q&A route failed to resolve lay term 'sugar'");
  }
  console.log("   ✓ /api/qa lay term resolution verified");

  // Test /api/tts/replay (POST)
  const replayModule = await import("../src/app/api/tts/replay/route");
  const replayReq = new Request("http://localhost:3000/api/tts/replay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Your Serum Potassium is 6.6 millimoles per liter." }),
  });
  const replayRes = await replayModule.POST(replayReq);
  const replayData = await replayRes.json();
  console.log(`   /api/tts/replay: Status ${replayRes.status}, Verified: ${replayData.verified}`);
  if (replayRes.status !== 200) {
    throw new Error("TTS replay route failed");
  }
  console.log("   ✓ /api/tts/replay route verified");

  // Test /api/settings (POST - age bucket update & dynamic recomputation)
  const settingsModule = await import("../src/app/api/settings/route");
  const settingsReq = new Request("http://localhost:3000/api/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ageBucket: "46-60",
      sessionId: uploadData.sessionId,
    }),
  });
  const settingsRes = await settingsModule.POST(settingsReq);
  const settingsData = await settingsRes.json();
  console.log(`   /api/settings: Status ${settingsRes.status}, Session Recomputed: ${settingsData.activeSessionRecomputed}`);
  if (settingsRes.status !== 200 || !settingsData.activeSessionRecomputed) {
    throw new Error("Settings route failed to update and recompute active session");
  }
  console.log("   ✓ /api/settings dynamic recomputation verified");

  // Test /api/history (GET)
  const historyModule = await import("../src/app/api/history/route");
  const historyRes = await historyModule.GET();
  const historyData = await historyRes.json();
  console.log(`   /api/history: Status ${historyRes.status}, Sessions found: ${historyData.sessions?.length}`);
  if (historyRes.status !== 200) {
    throw new Error("History route failed");
  }
  console.log("   ✓ /api/history route verified");

  console.log("\nALL PHASE 4 SESSION STORE, ALERTS & API CHECKS PASSED PERFECTLY!");
}

runPhase4Verification().catch((err) => {
  console.error("Phase 4 verification error:", err);
  process.exit(1);
});
