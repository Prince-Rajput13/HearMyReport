import { db } from "@/db";
import { historyItems, reportSessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { notifyCloseAssociate } from "@/lib/alerts/notify";
import { assembleBriefingSentences } from "@/lib/engine/templates";
import { DefaultPDFExtractor } from "@/lib/pdf/extract";
import { sessionStore } from "@/lib/session-store";
import { verifyBatchSentences } from "@/lib/voice/verify";
import { AgeBucket } from "@/types/domain";
import * as crypto from "crypto";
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

    // 3. Extract Report Content
    const extractor = new DefaultPDFExtractor();
    const extractResult = await extractor.extractFromBuffer(pdfBuffer, requestedAgeBucket);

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

    // 4. Assemble Deterministic Briefing Sentences
    const briefingSentences = assembleBriefingSentences(
      extractResult.tests,
      extractResult.unparsedRows,
      reportLabel
    );

    // 5. Pre-verify briefing audio clips
    const verifiedBriefing = await verifyBatchSentences(briefingSentences, 4);

    // 6. Generate Session and Save strictly in In-Memory Store
    const sessionId = crypto.randomUUID();
    sessionStore.createSession({
      sessionId,
      userId,
      ageBucket: requestedAgeBucket,
      reportLabel,
      tests: extractResult.tests,
      unparsedRows: extractResult.unparsedRows,
      scannedPages: extractResult.scannedPages,
      briefingSentences: verifiedBriefing,
    });

    // 7. Persist Minimal Report Session in Drizzle (No PII or test rows)
    try {
      await db.insert(reportSessions).values({
        id: sessionId,
        userId,
        reportLabel,
        createdAt: new Date(),
      });
    } catch (dbErr) {
      // Non-fatal if local db offline
      console.warn("Could not persist reportSession to DB (running offline/in-memory):", dbErr);
    }

    // 7b. Persist briefing sentences as history items
    try {
      const briefingHistoryValues = verifiedBriefing.map((sentence) => ({
        id: crypto.randomUUID(),
        reportSessionId: sessionId,
        userId,
        kind: sentence.kind === "ALERT" ? "ALERT" : "BRIEFING",
        userQuestionText: null,
        spokenText: sentence.text,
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
      briefing: verifiedBriefing,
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
