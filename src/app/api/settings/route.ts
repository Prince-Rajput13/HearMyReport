import { db } from "@/db";
import { ensureDemoUser } from "@/db/ensure-demo-user";
import { associates, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { decryptField, encryptField } from "@/lib/crypto";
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
          email: decryptField(rec.email) || "",
          phone: decryptField(rec.phone) || "",
          shareValues: rec.shareValues,
          consentConfirmedAt: rec.consentConfirmedAt,
          verifiedAt: rec.verifiedAt,
          unsubscribedAt: rec.unsubscribedAt,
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

    if (userId === "demo-user") {
      await ensureDemoUser();
    }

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

    // 3. Upsert Close Associate details (Enforce server-side authorization consent)
    if (payload.associate) {
      const assoc = payload.associate;
      if (assoc.optedIn && !assoc.consent) {
        return NextResponse.json(
          { error: "Authorization consent is strictly required to save close associate notification details." },
          { status: 400 }
        );
      }

      try {
        const existing = await db
          .select()
          .from(associates)
          .where(eq(associates.userId, userId))
          .limit(1);

        const encryptedEmail = encryptField(assoc.email || null);
        const encryptedPhone = encryptField(assoc.phone || null);
        const token = crypto.randomUUID();

        if (existing.length > 0) {
          const oldRec = existing[0];
          const oldEmail = decryptField(oldRec.email);
          const emailChanged = assoc.email && assoc.email !== oldEmail;
          // In demo mode or if email unchanged and already verified, preserve verifiedAt
          const newVerifiedAt = emailChanged ? (userId === "demo-user" ? new Date() : null) : (oldRec.verifiedAt || (userId === "demo-user" ? new Date() : null));

          await db
            .update(associates)
            .set({
              optedIn: assoc.optedIn,
              name: assoc.name || null,
              email: encryptedEmail,
              phone: encryptedPhone,
              shareValues: assoc.shareValues,
              consentConfirmedAt: assoc.consent ? new Date() : null,
              verificationToken: emailChanged ? token : oldRec.verificationToken || token,
              verifiedAt: newVerifiedAt,
              unsubscribedAt: null,
              updatedAt: new Date(),
            })
            .where(eq(associates.userId, userId));
        } else {
          await db.insert(associates).values({
            id: crypto.randomUUID(),
            userId,
            optedIn: assoc.optedIn,
            name: assoc.name || null,
            email: encryptedEmail,
            phone: encryptedPhone,
            shareValues: assoc.shareValues,
            consentConfirmedAt: assoc.consent ? new Date() : null,
            verificationToken: token,
            verifiedAt: userId === "demo-user" ? new Date() : null,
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
