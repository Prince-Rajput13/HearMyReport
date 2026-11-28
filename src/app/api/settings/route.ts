import { db } from "@/db";
import { associates, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { sessionStore } from "@/lib/session-store";
import { AgeBucket } from "@/types/domain";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

const settingsPostSchema = z.object({
  ageBucket: z.enum(["18-30", "31-45", "46-60", "61-75", "76+"]).optional(),
  sessionId: z.string().optional(),
  associate: z
    .object({
      optedIn: z.boolean(),
      name: z.string().min(1).optional(),
      email: z.string().email().optional().or(z.literal("")),
      phone: z.string().optional(),
      shareValues: z.boolean(),
      consent: z.boolean(),
    })
    .optional(),
});

export async function GET() {
  try {
    let userId = "demo-user";
    let currentAgeBucket: AgeBucket = "31-45";

    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
        if (authSession.user.ageBucket) {
          currentAgeBucket = authSession.user.ageBucket as AgeBucket;
        }
      }
    } catch (e) {}

    let associateData = null;
    try {
      const records = await db
        .select()
        .from(associates)
        .where(eq(associates.userId, userId))
        .limit(1);

      if (records.length > 0) {
        const rec = records[0];
        associateData = {
          optedIn: rec.optedIn,
          name: rec.name || "",
          email: rec.email || "",
          phone: rec.phone || "",
          shareValues: rec.shareValues,
          consentConfirmedAt: rec.consentConfirmedAt,
        };
      }
    } catch (dbErr) {
      // Offline fallback
    }

    return NextResponse.json({
      ageBucket: currentAgeBucket,
      associate: associateData,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const payload = settingsPostSchema.parse(json);

    let userId = "demo-user";
    try {
      const authSession = await auth.api.getSession({
        headers: await headers(),
      });
      if (authSession?.user?.id) {
        userId = authSession.user.id;
      }
    } catch (e) {}

    // 1. Update Age Bucket on user record in DB if present
    if (payload.ageBucket) {
      try {
        await db
          .update(user)
          .set({ ageBucket: payload.ageBucket })
          .where(eq(user.id, userId));
      } catch (dbErr) {
        console.warn("Could not update user ageBucket in DB (offline):", dbErr);
      }
    }

    // 2. CRITICAL: Recompute active in-memory session immediately if sessionId provided
    let recomputedSession = null;
    if (payload.sessionId && payload.ageBucket) {
      recomputedSession = sessionStore.updateSessionAgeBucket(
        payload.sessionId,
        payload.ageBucket
      );
    }

    // 3. Upsert Close Associate details
    if (payload.associate) {
      const assoc = payload.associate;
      try {
        const existing = await db
          .select()
          .from(associates)
          .where(eq(associates.userId, userId))
          .limit(1);

        if (existing.length > 0) {
          await db
            .update(associates)
            .set({
              optedIn: assoc.optedIn,
              name: assoc.name || null,
              email: assoc.email || null,
              phone: assoc.phone || null,
              shareValues: assoc.shareValues,
              consentConfirmedAt: assoc.consent ? new Date() : null,
              updatedAt: new Date(),
            })
            .where(eq(associates.userId, userId));
        } else {
          await db.insert(associates).values({
            id: crypto.randomUUID(),
            userId,
            optedIn: assoc.optedIn,
            name: assoc.name || null,
            email: assoc.email || null,
            phone: assoc.phone || null,
            shareValues: assoc.shareValues,
            consentConfirmedAt: assoc.consent ? new Date() : null,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      } catch (dbErr) {
        console.warn("Could not upsert associate to DB (offline):", dbErr);
      }
    }

    return NextResponse.json({
      success: true,
      ageBucket: payload.ageBucket,
      activeSessionRecomputed: Boolean(recomputedSession),
      testsCount: recomputedSession ? recomputedSession.tests.length : undefined,
    });
  } catch (error: any) {
    console.error("Error in /api/settings:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update settings" },
      { status: 400 }
    );
  }
}
