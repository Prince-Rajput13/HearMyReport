import { db } from "@/db";
import { sql } from "drizzle-orm";
import { existsSync } from "fs";
import { NextResponse } from "next/server";
import path from "path";

export async function GET() {
  let dbConnected = false;
  try {
    // Quick test query to check DB connection
    await db.execute(sql`SELECT 1`);
    dbConnected = true;
  } catch (error) {
    dbConnected = false;
  }

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  const resendConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0);
  
  const samplePdfPath = path.join(process.cwd(), "data", "sample-report.pdf");
  const demoModeReady = existsSync(samplePdfPath);

  return NextResponse.json({
    status: "ok",
    app: "HearMyReport",
    version: "1.0.0",
    database: dbConnected,
    geminiConfigured,
    resendConfigured,
    demoModeReady,
    mode: geminiConfigured ? "full_voice" : "text_demo",
    timestamp: new Date().toISOString(),
  });
}
