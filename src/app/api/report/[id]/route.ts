import { db } from "@/db";
import { historyItems, reportSessions } from "@/db/schema";
import { auth } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let userId = "demo-user";

    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
      }
    } catch {}

    const records = await db
      .select()
      .from(reportSessions)
      .where(and(eq(reportSessions.id, id), eq(reportSessions.userId, userId)))
      .limit(1);

    if (records.length === 0) {
      return NextResponse.json(
        { error: "Report session not found or unauthorized" },
        { status: 404 }
      );
    }

    const session = records[0];
    let parsedData: any = {};
    if (session.parsedReportJson) {
      try {
        parsedData = JSON.parse(session.parsedReportJson);
      } catch {}
    }

    return NextResponse.json({
      sessionId: session.id,
      reportLabel: session.reportLabel,
      pdfFileName: session.pdfFileName,
      hasPdf: Boolean(session.pdfBase64),
      tests: parsedData.tests || [],
      unparsedRows: parsedData.unparsedRows || [],
      scannedPages: parsedData.scannedPages || [],
      briefing: session.templateSentences || parsedData.briefing || [],
      briefingParagraphs: session.briefingParagraphs || parsedData.briefingParagraphs || [],
      metadata: parsedData.metadata || null,
      createdAt: session.createdAt,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to retrieve report session" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let userId = "demo-user";

    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
      }
    } catch {}

    // Verify ownership
    const records = await db
      .select({ id: reportSessions.id })
      .from(reportSessions)
      .where(and(eq(reportSessions.id, id), eq(reportSessions.userId, userId)))
      .limit(1);

    if (records.length === 0) {
      return NextResponse.json(
        { error: "Report session not found or unauthorized" },
        { status: 404 }
      );
    }

    // Cascade delete history items and session
    await db
      .delete(historyItems)
      .where(and(eq(historyItems.reportSessionId, id), eq(historyItems.userId, userId)));

    await db
      .delete(reportSessions)
      .where(and(eq(reportSessions.id, id), eq(reportSessions.userId, userId)));

    return NextResponse.json({
      success: true,
      message: "Report session deleted successfully",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete report session" },
      { status: 500 }
    );
  }
}
