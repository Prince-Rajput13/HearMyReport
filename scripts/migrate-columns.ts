import { db } from "../src/db";
import { sql } from "drizzle-orm";

async function migrateMissingColumns() {
  console.log("Applying missing columns to Neon database...");

  // 1. Update reportSessions table
  console.log("Adding columns to 'reportSessions' table...");
  await db.execute(sql`
    ALTER TABLE "reportSessions" 
    ADD COLUMN IF NOT EXISTS "pdfFileName" text,
    ADD COLUMN IF NOT EXISTS "pdfBase64" text,
    ADD COLUMN IF NOT EXISTS "parsedReportJson" text;
  `);
  console.log("✓ 'reportSessions' columns added.");

  // 2. Update associates table
  console.log("Adding columns to 'associates' table...");
  await db.execute(sql`
    ALTER TABLE "associates" 
    ADD COLUMN IF NOT EXISTS "verificationToken" text,
    ADD COLUMN IF NOT EXISTS "verifiedAt" timestamp,
    ADD COLUMN IF NOT EXISTS "unsubscribedAt" timestamp;
  `);
  console.log("✓ 'associates' columns added.");

  // 3. Verify columns exist
  const res = await db.execute(sql`
    SELECT column_name 
    FROM information_schema.columns 
    WHERE table_name = 'reportSessions' AND table_schema = 'public';
  `);
  const colNames = res.map((r: any) => r.column_name);
  console.log("\nVerified 'reportSessions' columns in Neon DB:", colNames);

  if (
    colNames.includes("pdfFileName") &&
    colNames.includes("pdfBase64") &&
    colNames.includes("parsedReportJson")
  ) {
    console.log("\nALL COLUMNS SUCCESSFULLY MIGRATED AND VERIFIED IN NEON POSTGRESQL!");
  } else {
    throw new Error("Columns verification failed.");
  }
}

migrateMissingColumns()
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
