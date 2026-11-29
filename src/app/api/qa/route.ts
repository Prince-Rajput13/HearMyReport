import { db } from "@/db";
import { ensureDemoUser } from "@/db/ensure-demo-user";
import { historyItems, reportSessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sanitizeMedicalText } from "@/lib/engine/sanitizer";
import { encryptField } from "@/lib/crypto";
import { explainTestResult } from "@/lib/engine/explain";
import { resolveQuestion } from "@/lib/engine/qa-ladder";
import { buildFactualResultSentence } from "@/lib/engine/templates";
import { sttProvider } from "@/lib/providers";
import { sessionStore } from "@/lib/session-store";
import { verifyAudioRoundTrip, verifyClaimText } from "@/lib/voice/verify";
import { Citation, QAResponse } from "@/types/domain";
import { GEMINI_LLM_MODEL } from "@/config/models";
import { GoogleGenAI } from "@google/genai";
import * as crypto from "crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

const jsonQaSchema = z.object({
  sessionId: z.string().min(1),
  text: z.string().optional(),
  tests: z.array(z.any()).optional(),
  ageBucket: z.any().optional(),
  reportLabel: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    let sessionId = "";
    let userText: string | undefined = undefined;
    let audioBuffer: Buffer | null = null;
    let audioMimeType: "audio/webm" | "audio/wav" = "audio/webm";
    let clientTests: any[] | undefined = undefined;
    let clientAgeBucket: any = undefined;
    let clientReportLabel: string | undefined = undefined;

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const json = await req.json();
      const parsed = jsonQaSchema.parse(json);
      sessionId = parsed.sessionId;
      userText = parsed.text;
      clientTests = parsed.tests;
      clientAgeBucket = parsed.ageBucket;
      clientReportLabel = parsed.reportLabel;
    } else {
      const formData = await req.formData();
      sessionId = (formData.get("sessionId") as string) || "";
      userText = (formData.get("text") as string) || undefined;
      const testsStr = formData.get("tests") as string | null;
      if (testsStr) {
        try {
          clientTests = JSON.parse(testsStr);
        } catch {}
      }
      clientAgeBucket = formData.get("ageBucket") as string | null;
      clientReportLabel = (formData.get("reportLabel") as string) || undefined;

      const audioFile = formData.get("audio") as File | null;
      if (audioFile) {
        const arrayBuf = await audioFile.arrayBuffer();
        audioBuffer = Buffer.from(arrayBuf);
        if (audioFile.type.includes("wav")) {
          audioMimeType = "audio/wav";
        }
      }
    }

    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
    }

    let authUserId: string | null = null;
    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        authUserId = authSession.user.id;
      }
    } catch {}

    // Enforce user isolation if report session exists in DB
    try {
      const existingDbSession = await db
        .select({ id: reportSessions.id, userId: reportSessions.userId })
        .from(reportSessions)
        .where(eq(reportSessions.id, sessionId))
        .limit(1);

      if (
        existingDbSession.length > 0 &&
        existingDbSession[0].userId !== "demo-user" &&
        authUserId &&
        existingDbSession[0].userId !== authUserId
      ) {
        return NextResponse.json(
          { error: "Unauthorized access to this report session" },
          { status: 403 }
        );
      }
    } catch {}

    // 1. Retrieve Active In-Memory Session (Serverless resilient fallback)
    let session = sessionStore.getSession(sessionId);
    if (!session && clientTests && Array.isArray(clientTests) && clientTests.length > 0) {
      session = sessionStore.createSession({
        sessionId,
        userId: authUserId || "anonymous",
        ageBucket: clientAgeBucket || "31-45",
        reportLabel: clientReportLabel || "Medical Lab Report",
        tests: clientTests,
        unparsedRows: [],
        scannedPages: [],
        briefingSentences: [],
      });
    }

    if (!session) {
      return NextResponse.json(
        { error: "Session expired or not found. Please upload your report again." },
        { status: 404 }
      );
    }

    let transcript = userText || "";
    let detectedLanguage = "en";
    let confidence = 1.0;

    // 2. Audio Speech-to-Text Transcription if audio was uploaded
    if (audioBuffer && audioBuffer.length >= 500) {
      try {
        const testNamesHint = session.tests.map((t) => t.name);
        const sttRes = await sttProvider.transcribe(audioBuffer, audioMimeType, testNamesHint);

        if (sttRes.ok && sttRes.data && sttRes.data.transcript && sttRes.data.transcript.trim().length > 0) {
          transcript = sttRes.data.transcript;
          detectedLanguage = sttRes.data.detectedLanguage;
          confidence = sttRes.data.confidence;
        } else if (userText && userText.trim().length > 0) {
          // Fallback to client-side real-time transcript if server audio STT returned empty
          transcript = userText.trim();
        }
      } catch (sttErr) {
        console.warn("[QARoute] STT audio decode fallback:", sttErr);
        if (userText && userText.trim().length > 0) {
          transcript = userText.trim();
        }
      }
    } else if (userText && userText.trim().length > 0) {
      transcript = userText.trim();
    }

    if (!transcript.trim()) {
      return NextResponse.json(
        {
          error: "Could not detect any speech in the audio recording. Please speak clearly or type your question.",
        },
        { status: 400 }
      );
    }

    // 3. Execute 5-Stage Q&A Resolution Ladder
    const ladderResult = await resolveQuestion(transcript, session.tests, detectedLanguage);

    let spokenText = "";
    const citations: Citation[] = [];

    if (ladderResult.spokenResponse) {
      // Guardrail refusal, emergency triage, or disambiguation prompt
      spokenText = ladderResult.spokenResponse;
    } else if (ladderResult.matchedTests.length > 0) {
      // Build response for each matched test
      const responseParts: string[] = [];

      for (const test of ladderResult.matchedTests) {
        // Deterministic factual statement
        let fact = buildFactualResultSentence(test);
        if (test.ageStraddleNote) {
          fact += ` ${test.ageStraddleNote}`;
        }

        // De-identified clinical explanation
        const explanation = await explainTestResult(
          test.name,
          test.status,
          test.deviationLevel,
          session.ageBucket
        );

        responseParts.push(`${fact} ${explanation.spokenExplanation}`);

        citations.push({
          testName: test.name,
          value: String(test.value),
          unit: test.unit,
          range: test.referenceRangeText,
          status: test.status,
          page: test.pageNumber,
        });
      }

      spokenText = responseParts.join(" ");

      // Grounded RAG spoken Q&A with Gemini when API key is active
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (apiKey) {
        try {
          const client = new GoogleGenAI({ apiKey });
          const testContext = ladderResult.matchedTests.map((t) => ({
            name: t.name,
            value: t.value,
            unit: t.unit,
            range: t.referenceRangeText,
            status: t.status,
            page: t.pageNumber,
          }));
          const prompt = `You are a medical lab explainer answering an Indian patient's question about their lab report.
Strict Rules:
1. Use ONLY the clean test name (do NOT include method text, analyzer flags, or letters like H or L in the spoken name).
2. Never mention a condition or say what a result indicates for the user.
3. If the report prints bands for people who have a condition (such as diabetic control or therapeutic target ranges), state them ONLY when explicitly asked and NEVER apply them to the user.
4. Answer using ONLY the retrieved test results below. Never invent numbers, units, tests, or normal ranges.
5. State the clean test name, exact value, unit, and whether it is within or outside the report's headline range.
6. In 1 sentence, explain what the test biologically measures.
7. Do NOT diagnose diseases or prescribe medicines. Use hedged verbs (can, may, might, usually).
8. Include a reminder to discuss with their doctor.
9. Keep the answer concise and clear so it is comfortable to listen to.

Retrieved Tests:
${JSON.stringify(testContext, null, 2)}

User Question: "${transcript}"

Spoken Answer:`;

          const response = await client.models.generateContent({
            model: GEMINI_LLM_MODEL,
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              temperature: 0,
            },
          });

          const candidateText = response.text?.trim();
          if (candidateText) {
            const verifyCheck = verifyClaimText(candidateText, ladderResult.matchedTests[0]);
            if (verifyCheck.valid) {
              spokenText = candidateText;
            }
          }
        } catch (ragErr: any) {
          console.warn(`[RAG-QA] Falling back to deterministic ladder explanation:`, ragErr?.message);
        }
      }
    } else {
      spokenText = "I could not find that test in your report. Please check the spelling or ask about tests shown on screen.";
    }

    // Sanitize speech & display text
    spokenText = sanitizeMedicalText(spokenText);

    // 4. Voice Accuracy Verification & Clip Caching
    const primaryTest = ladderResult.matchedTests[0];
    const verifyRes = await verifyAudioRoundTrip(spokenText, primaryTest);

    // 5. Persist History Item in Drizzle
    try {
      if (session.userId === "demo-user") {
        await ensureDemoUser();
      }

      // Ensure reportSession exists before inserting historyItem
      const existingSession = await db
        .select({ id: reportSessions.id })
        .from(reportSessions)
        .where(eq(reportSessions.id, sessionId))
        .limit(1);

      if (existingSession.length === 0) {
        await db
          .insert(reportSessions)
          .values({
            id: sessionId,
            userId: session.userId || "demo-user",
            reportLabel: session.reportLabel || "Lab Report",
            createdAt: new Date(),
          })
          .onConflictDoNothing();
      }

      await db.insert(historyItems).values({
        id: crypto.randomUUID(),
        reportSessionId: sessionId,
        userId: session.userId,
        kind: "QA",
        userQuestionText: encryptField(transcript),
        spokenText: encryptField(spokenText) || spokenText,
        citationsJson: JSON.stringify(citations),
        verified: verifyRes.verified,
        createdAt: new Date(),
      });
    } catch (dbErr) {
      console.warn("Could not persist historyItem to DB (running offline/in-memory):", dbErr);
    }

    const responsePayload: QAResponse = {
      transcript,
      detectedLanguage,
      confidence,
      clarificationNeeded: ladderResult.clarificationNeeded,
      disambiguationOptions: ladderResult.disambiguationOptions,
      spokenText,
      verified: verifyRes.verified,
      clipId: verifyRes.clipId,
      citations,
      resolutionTrace: ladderResult.resolutionTrace,
    };

    return NextResponse.json(responsePayload);
  } catch (error: any) {
    console.error("Error in /api/qa:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process Q&A question" },
      { status: 500 }
    );
  }
}
