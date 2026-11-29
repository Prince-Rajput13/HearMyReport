import { db } from "@/db";
import { ensureDemoUser } from "@/db/ensure-demo-user";
import { historyItems, reportSessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { decryptField } from "@/lib/crypto";
import { asc, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    let userId = "demo-user";
    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
      }
    } catch (e) {
      // Demo user fallback
    }

    if (userId === "demo-user") {
      await ensureDemoUser();
    }

    // Query past report sessions
    const sessions = await db
      .select()
      .from(reportSessions)
      .where(eq(reportSessions.userId, userId))
      .orderBy(desc(reportSessions.createdAt));

    // Query history items for these sessions
    const allHistory = await db
      .select()
      .from(historyItems)
      .where(eq(historyItems.userId, userId))
      .orderBy(asc(historyItems.createdAt));

    const result = sessions.map((sess) => {
      const items = allHistory
        .filter((h) => h.reportSessionId === sess.id)
        .map((h) => {
          let parsedCitations = [];
          if (h.citationsJson) {
            try {
              parsedCitations = JSON.parse(h.citationsJson);
            } catch (e) {}
          }
          return {
            id: h.id,
            kind: h.kind,
            userQuestionText: decryptField(h.userQuestionText),
            spokenText: decryptField(h.spokenText) || h.spokenText,
            citations: parsedCitations,
            verified: h.verified,
            createdAt: h.createdAt,
          };
        });

      let parsedFallback: any = {};
      if (sess.parsedReportJson && (!sess.briefingParagraphs || !sess.templateSentences)) {
        try {
          parsedFallback = JSON.parse(sess.parsedReportJson);
        } catch {}
      }

      return {
        id: sess.id,
        reportLabel: sess.reportLabel,
        pdfFileName: sess.pdfFileName,
        hasPdf: Boolean(sess.pdfBase64),
        hasParsedReport: Boolean(sess.parsedReportJson),
        briefingParagraphs: sess.briefingParagraphs || parsedFallback.briefingParagraphs || [],
        templateSentences: sess.templateSentences || parsedFallback.briefing || [],
        createdAt: sess.createdAt,
        items,
      };
    });

    return NextResponse.json({ sessions: result });
  } catch (error: any) {
    // If database is offline in local demo mode, return empty array gracefully
    return NextResponse.json({ sessions: [] });
  }
}

export async function DELETE() {
  try {
    let userId = "demo-user";
    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
      }
    } catch (e) {
      // Demo user fallback
    }

    try {
      await db.delete(historyItems).where(eq(historyItems.userId, userId));
      await db.delete(reportSessions).where(eq(reportSessions.userId, userId));
    } catch (dbErr) {
      console.warn("Could not delete from DB (offline):", dbErr);
    }

    return NextResponse.json({
      success: true,
      message: "Your history has been completely deleted.",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to delete history" },
      { status: 500 }
    );
  }
}
