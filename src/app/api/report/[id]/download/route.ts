import { db } from "@/db";
import { reportSessions } from "@/db/schema";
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
      .select({
        id: reportSessions.id,
        pdfBase64: reportSessions.pdfBase64,
        pdfFileName: reportSessions.pdfFileName,
        reportLabel: reportSessions.reportLabel,
      })
      .from(reportSessions)
      .where(and(eq(reportSessions.id, id), eq(reportSessions.userId, userId)))
      .limit(1);

    if (records.length === 0 || !records[0].pdfBase64) {
      return NextResponse.json(
        { error: "PDF not found or unauthorized" },
        { status: 404 }
      );
    }

    const { pdfBase64, pdfFileName, reportLabel } = records[0];
    const pdfBuffer = Buffer.from(pdfBase64, "base64");
    const rawFileName = pdfFileName || `${reportLabel || "report"}.pdf`;
    const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9_.-]/g, "_");

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${cleanFileName}"`,
        "Content-Length": pdfBuffer.byteLength.toString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to download PDF" },
      { status: 500 }
    );
  }
}
