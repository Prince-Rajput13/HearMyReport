import { db } from "@/db";
import { associates } from "@/db/schema";
import { eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");

  if (!token) {
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:40px;"><h2>Invalid Request</h2><p>No unsubscribe token provided.</p></body></html>`,
      { status: 400, headers: { "Content-Type": "text/html" } }
    );
  }

  try {
    const existing = await db
      .select()
      .from(associates)
      .where(or(eq(associates.verificationToken, token), eq(associates.id, token)))
      .limit(1);

    if (existing.length === 0) {
      return new NextResponse(
        `<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:40px;"><h2>Record Not Found</h2><p>This unsubscribe link could not be matched.</p></body></html>`,
        { status: 404, headers: { "Content-Type": "text/html" } }
      );
    }

    const rec = existing[0];
    await db
      .update(associates)
      .set({
        optedIn: false,
        unsubscribedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(associates.id, rec.id));

    return new NextResponse(
      `<!DOCTYPE html>
<html>
<head><title>Unsubscribed - HearMyReport</title></head>
<body style="font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:80vh;background:#fafafa;color:#111827;margin:0;">
  <div style="background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:32px;max-width:480px;text-align:center;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
    <h1 style="font-size:22px;margin:0 0 8px;">Unsubscribed</h1>
    <p style="color:#4b5563;font-size:15px;line-height:1.5;">You have been unsubscribed and will no longer receive lab alert emails from HearMyReport.</p>
    <a href="/" style="display:inline-block;margin-top:20px;padding:10px 20px;background:#4b5563;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;">Close</a>
  </div>
</body>
</html>`,
      { status: 200, headers: { "Content-Type": "text/html" } }
    );
  } catch (error: any) {
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:40px;"><h2>Error</h2><p>${error.message}</p></body></html>`,
      { status: 500, headers: { "Content-Type": "text/html" } }
    );
  }
}
