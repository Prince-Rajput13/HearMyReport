import { db } from "@/db";
import { ensureDemoUser } from "@/db/ensure-demo-user";
import { historyItems, reportSessions } from "@/db/schema";
import { encryptField } from "@/lib/crypto";
import { explainTestResult } from "@/lib/engine/explain";
import { resolveQuestion } from "@/lib/engine/qa-ladder";
import { buildFactualResultSentence } from "@/lib/engine/templates";
import { sttProvider } from "@/lib/providers";
import { sessionStore } from "@/lib/session-store";
import { verifyAudioRoundTrip } from "@/lib/voice/verify";
import { Citation, QAResponse } from "@/types/domain";
import * as crypto from "crypto";
import { eq } from "drizzle-orm";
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

    // 1. Retrieve Active In-Memory Session (Serverless resilient fallback)
    let session = sessionStore.getSession(sessionId);
    if (!session && clientTests && Array.isArray(clientTests) && clientTests.length > 0) {
      session = sessionStore.createSession({
        sessionId,
        userId: "anonymous",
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
    if (audioBuffer && audioBuffer.length > 0) {
      const testNamesHint = session.tests.map((t) => t.name);
      const sttRes = await sttProvider.transcribe(audioBuffer, audioMimeType, testNamesHint);

      if (sttRes.ok && sttRes.data) {
        transcript = sttRes.data.transcript;
        detectedLanguage = sttRes.data.detectedLanguage;
        confidence = sttRes.data.confidence;
      } else if (!userText) {
        // Fallback if no text provided and STT unavailable/failed
        transcript = "";
      }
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
    } else {
      spokenText = "I could not find that test in your report. Please check the spelling or ask about tests shown on screen.";
    }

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
