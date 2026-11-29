import { db } from "@/db";
import { ensureDemoUser } from "@/db/ensure-demo-user";
import { historyItems, reportSessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { encryptField } from "@/lib/crypto";
import { notifyCloseAssociate } from "@/lib/alerts/notify";
import {
  buildDeterministicBriefingParagraphs,
  generateNarratedBriefing,
} from "@/lib/engine/rag-briefing";
import { DefaultPDFExtractor } from "@/lib/pdf/extract";
import { sessionStore } from "@/lib/session-store";
import { verifyBatchParagraphs } from "@/lib/voice/verify";
import { AgeBucket } from "@/types/domain";
import * as crypto from "crypto";
import { eq } from "drizzle-orm";
import * as fs from "fs";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import * as path from "path";

export async function POST(req: Request) {
  try {
    // 1. Identify User (Better Auth or fallback)
    let userId = "demo-user";
    let userName = "Demo Patient";
    let userAgeBucket: AgeBucket = "31-45";

    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user) {
        userId = authSession.user.id;
        userName = authSession.user.name || "Patient";
        if (authSession.user.ageBucket) {
          userAgeBucket = authSession.user.ageBucket as AgeBucket;
        }
      }
    } catch (e) {
      // Proceed with fallback demo credentials
    }

    // 2. Read Request Payload (Multipart FormData or JSON Demo)
    let pdfBuffer: Buffer | null = null;
    let reportLabel = "Diagnostic Laboratory Report";
    let requestedAgeBucket: AgeBucket = userAgeBucket;

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const json = await req.json();
      if (json.demo) {
        const samplePath = path.join(process.cwd(), "data", "sample-report.pdf");
        if (!fs.existsSync(samplePath)) {
          return NextResponse.json(
            { error: "Sample demo report not found on server" },
            { status: 404 }
          );
        }
        pdfBuffer = fs.readFileSync(samplePath);
        reportLabel = "Synthetic Indian Diagnostic Lab Report (22 Pages)";
      }
      if (json.ageBucket) {
        requestedAgeBucket = json.ageBucket as AgeBucket;
      }
    } else {
      const formData = await req.formData();
      const file = formData.get("pdf") as File | null;
      const demoFlag = formData.get("demo");
      const ageBucketForm = formData.get("ageBucket");

      if (ageBucketForm) {
        requestedAgeBucket = ageBucketForm as AgeBucket;
      }

      if (demoFlag === "true" || !file) {
        const samplePath = path.join(process.cwd(), "data", "sample-report.pdf");
        if (fs.existsSync(samplePath)) {
          pdfBuffer = fs.readFileSync(samplePath);
          reportLabel = "Synthetic Indian Diagnostic Lab Report (22 Pages)";
        }
      } else if (file) {
        const arrayBuf = await file.arrayBuffer();
        pdfBuffer = Buffer.from(arrayBuf);
        reportLabel = file.name || "Uploaded Pathology Report";
      }
    }

    if (!pdfBuffer || pdfBuffer.length === 0) {
      return NextResponse.json(
        { error: "No PDF file uploaded or demo requested" },
        { status: 400 }
      );
    }

    // Security Check: Enforce 10MB maximum upload limit (413)
    if (pdfBuffer.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 10MB maximum upload limit." },
        { status: 413 }
      );
    }

    // 3. Extract Report Content with 15-second timeout (408)
    const extractor = new DefaultPDFExtractor();
    const extractPromise = extractor.extractFromBuffer(pdfBuffer, requestedAgeBucket);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("PARSE_TIMEOUT")), 15000)
    );

    let extractResult;
    try {
      extractResult = await Promise.race([extractPromise, timeoutPromise]);
    } catch (err: any) {
      if (err?.message === "PARSE_TIMEOUT") {
        return NextResponse.json(
          { error: "PDF parsing timed out after 15 seconds." },
          { status: 408 }
        );
      }
      throw err;
    }

    // Security Check: Enforce maximum 60 pages (400)
    if (extractResult.totalPages > 60) {
      return NextResponse.json(
        { error: "Report exceeds maximum allowed 60 pages." },
        { status: 400 }
      );
    }

    if (extractResult.isFullyScanned) {
      return NextResponse.json(
        {
          error: "I can't read scanned images yet. Please upload an original digital lab report.",
          isFullyScanned: true,
          scannedPages: extractResult.scannedPages,
        },
        { status: 422 }
      );
    }

    // 4. Assemble Narrated Briefing Paragraphs (Gemini LLM + deterministic fallback) & Template Facts
    const { paragraphs: rawParagraphs, templateSentences } = await generateNarratedBriefing({
      tests: extractResult.tests,
      unparsedRows: extractResult.unparsedRows,
      reportLabel,
      scannedPages: extractResult.scannedPages,
      metadata: extractResult.metadata,
    });

    const deterministicParagraphs = buildDeterministicBriefingParagraphs(
      extractResult.tests,
      extractResult.unparsedRows,
      reportLabel,
      extractResult.scannedPages,
      extractResult.metadata,
      extractResult.totalPages
    );

    // 5. Fast Time-to-First-Audio (TTFA):
    // Synthesize and verify ONLY paragraph 0 synchronously so upload returns fast;
    // paragraphs 1..N are fetched/verified on demand and prefetched in parallel by the player.
    const sessionId = crypto.randomUUID();
    const firstParagraph = rawParagraphs.slice(0, 1);
    const remainingParagraphs = rawParagraphs.slice(1);

    const verifiedFirstParagraph = await verifyBatchParagraphs(
      firstParagraph,
      deterministicParagraphs,
      extractResult.tests,
      1,
      sessionId
    );
    const verifiedParagraphs = [
      ...verifiedFirstParagraph,
      ...remainingParagraphs,
    ];

    // 6. Generate Session and Save strictly in In-Memory Store
    sessionStore.createSession({
      sessionId,
      userId,
      ageBucket: requestedAgeBucket,
      reportLabel,
      metadata: extractResult.metadata,
      tests: extractResult.tests,
      unparsedRows: extractResult.unparsedRows,
      scannedPages: extractResult.scannedPages,
      briefingSentences: templateSentences,
      briefingParagraphs: verifiedParagraphs,
    });

    // Optional warm-up for paragraph 1 in background so first transition is instant
    if (remainingParagraphs.length > 0 && process.env.GEMINI_API_KEY?.trim()) {
      verifyBatchParagraphs(
        remainingParagraphs.slice(0, 1),
        deterministicParagraphs,
        extractResult.tests,
        1,
        sessionId
      )
        .then(async (verifiedSecond) => {
          const updatedList = [
            ...verifiedFirstParagraph,
            ...verifiedSecond,
            ...remainingParagraphs.slice(1),
          ];
          const current = sessionStore.getSession(sessionId);
          if (current) {
            sessionStore.updateSession(sessionId, {
              briefingParagraphs: updatedList,
            });
          }
          try {
            await db
              .update(reportSessions)
              .set({ briefingParagraphs: updatedList })
              .where(eq(reportSessions.id, sessionId));
          } catch {}
        })
        .catch(() => {});
    }

    // 7. Persist Report Session & PDF in PostgreSQL under authenticated user
    try {
      if (userId === "demo-user") {
        await ensureDemoUser();
      }
      await db.insert(reportSessions).values({
        id: sessionId,
        userId,
        reportLabel,
        pdfFileName: reportLabel.toLowerCase().endsWith(".pdf") ? reportLabel : `${reportLabel}.pdf`,
        pdfBase64: pdfBuffer.toString("base64"),
        briefingParagraphs: verifiedParagraphs,
        templateSentences,
        parsedReportJson: JSON.stringify({
          tests: extractResult.tests,
          unparsedRows: extractResult.unparsedRows,
          scannedPages: extractResult.scannedPages,
          briefing: templateSentences,
          briefingParagraphs: verifiedParagraphs,
          metadata: extractResult.metadata,
          reportLabel,
        }),
        createdAt: new Date(),
      });
    } catch (dbErr) {
      // Non-fatal if local db offline
      console.warn("Could not persist reportSession to DB (running offline/in-memory):", dbErr);
    }

    // 7b. Persist briefing sentences as history items (preserves backwards-compatible history feed)
    try {
      const briefingHistoryValues = templateSentences.map((sentence) => ({
        id: crypto.randomUUID(),
        reportSessionId: sessionId,
        userId,
        kind: sentence.kind === "ALERT" ? "ALERT" : "BRIEFING",
        userQuestionText: null,
        spokenText: encryptField(sentence.text) || sentence.text,
        citationsJson: sentence.testResultRef ? JSON.stringify([{
          testName: sentence.testResultRef.name,
          value: String(sentence.testResultRef.value),
          unit: sentence.testResultRef.unit,
          range: sentence.testResultRef.referenceRangeText,
          status: sentence.testResultRef.status,
          page: sentence.testResultRef.pageNumber,
        }]) : null,
        verified: sentence.verified,
        createdAt: new Date(),
      }));

      if (briefingHistoryValues.length > 0) {
        await db.insert(historyItems).values(briefingHistoryValues);
      }
    } catch (dbErr) {
      console.warn("Could not persist briefing history items to DB:", dbErr);
    }

    // 8. Trigger Close Associate Alert if any result is CRITICAL
    const criticalTest = extractResult.tests.find((t) => t.deviationLevel === "CRITICAL");
    let associateAlert = null;
    if (criticalTest) {
      associateAlert = await notifyCloseAssociate(userId, criticalTest, userName);
    }

    const abnormalCount = extractResult.tests.filter(
      (t) => t.status === "HIGH" || t.status === "LOW"
    ).length;
    const criticalCount = extractResult.tests.filter(
      (t) => t.deviationLevel === "CRITICAL"
    ).length;

    return NextResponse.json({
      sessionId,
      reportLabel,
      testsCount: extractResult.tests.length,
      criticalCount,
      abnormalCount,
      briefing: templateSentences,
      briefingParagraphs: verifiedParagraphs,
      unparsedRows: extractResult.unparsedRows,
      scannedPages: extractResult.scannedPages,
      tests: extractResult.tests,
      isFullyScanned: false,
      associateAlert,
    });
  } catch (error: any) {
    console.error("Error in /api/report/upload:", error);
    return NextResponse.json(
      { error: error.message || "Failed to parse report PDF" },
      { status: 500 }
    );
  }
}
