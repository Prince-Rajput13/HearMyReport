import { db } from "./index";
import { user } from "./schema";
import { eq } from "drizzle-orm";

let demoUserChecked = false;

/**
 * Ensures that the 'demo-user' anchor row exists in the PostgreSQL "user" table.
 * This guarantees that Demo Mode report sessions, briefing history, and close
 * associate settings can satisfy foreign key constraints cleanly without errors.
 */
export async function ensureDemoUser(): Promise<void> {
  if (demoUserChecked) return;

  try {
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, "demo-user"))
      .limit(1);

    if (existing.length === 0) {
      await db
        .insert(user)
        .values({
          id: "demo-user",
          name: "Demo Patient",
          email: "demo@hearmyreport.local",
          emailVerified: false,
          ageBucket: "31-45",
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoNothing();
    }
    demoUserChecked = true;
  } catch (err) {
    // If DB is offline or table not yet migrated, continue in-memory gracefully
    console.warn("Could not ensure demo-user in database (offline mode):", err);
  }
}
