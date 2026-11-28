import { db } from "@/db";
import { associates } from "@/db/schema";
import { decryptField } from "@/lib/crypto";
import { eq } from "drizzle-orm";
import { TestResult } from "../../types/domain";
import { emailProvider } from "../providers";

// Rate limiting: User ID -> array of timestamps of emails sent within the last hour
const userEmailRateLimits = new Map<string, number[]>();
const MAX_EMAILS_PER_USER_PER_HOUR = 3;

export interface AlertNotificationResult {
  hasAssociate: boolean;
  optedIn: boolean;
  associateName?: string;
  emailSent: boolean;
  whatsappUrl: string;
  smsUrl: string;
}

export function formatIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits;
  }
  return digits;
}

export function buildUrgentMessage(test: TestResult, shareValues: boolean): string {
  if (shareValues) {
    return `URGENT: Critical lab result from my recent report: ${test.name} is ${test.value} ${test.unit} (critical alert). Recommended action: Please consult a doctor immediately.`;
  }
  return `URGENT: A test in my recent lab report (${test.name}) has returned in the critical alert range. Recommended action: Please consult a doctor immediately.`;
}

export async function notifyCloseAssociate(
  userId: string,
  criticalTest: TestResult,
  patientName?: string,
  reportDate = new Date().toLocaleDateString("en-IN")
): Promise<AlertNotificationResult> {
  const messageWithValues = buildUrgentMessage(criticalTest, true);
  const defaultWa = `https://wa.me/?text=${encodeURIComponent(messageWithValues)}`;
  const defaultSms = `sms:?body=${encodeURIComponent(messageWithValues)}`;

  let associateRecord = null;
  try {
    const records = await db
      .select()
      .from(associates)
      .where(eq(associates.userId, userId))
      .limit(1);
    if (records.length > 0) {
      associateRecord = records[0];
    }
  } catch (err) {
    console.error("Failed to query associate table:", err);
  }

  if (
    !associateRecord ||
    !associateRecord.optedIn ||
    !associateRecord.consentConfirmedAt ||
    !associateRecord.verifiedAt ||
    associateRecord.unsubscribedAt
  ) {
    return {
      hasAssociate: false,
      optedIn: false,
      emailSent: false,
      whatsappUrl: defaultWa,
      smsUrl: defaultSms,
    };
  }

  const shareValues = associateRecord.shareValues ?? false;
  const alertText = buildUrgentMessage(criticalTest, shareValues);
  const plainPhone = decryptField(associateRecord.phone);
  const plainEmail = decryptField(associateRecord.email);
  const formattedPhone = plainPhone ? formatIndianPhone(plainPhone) : "";

  const whatsappUrl = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(alertText)}`
    : defaultWa;

  const smsUrl = formattedPhone
    ? `sms:${formattedPhone}?body=${encodeURIComponent(alertText)}`
    : defaultSms;

  let emailSent = false;
  if (plainEmail) {
    // Check Rate Limiting: Max 3 emails per user per hour
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1000;
    const pastTimestamps = (userEmailRateLimits.get(userId) || []).filter((t) => t > oneHourAgo);

    if (pastTimestamps.length >= MAX_EMAILS_PER_USER_PER_HOUR) {
      console.warn(`[RATE LIMIT] Suppressing critical email alert for user ${userId} (cap of 3/hr reached).`);
    } else {
      const baseUrl =
        process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const unsubscribeUrl = `${baseUrl}/api/associate/unsubscribe?token=${
        associateRecord.verificationToken || associateRecord.id
      }`;

      const emailRes = await emailProvider.sendCriticalAlert({
        to: plainEmail,
        associateName: associateRecord.name || "Close Associate",
        patientName: patientName || "Patient",
        criticalTestName: criticalTest.name,
        reportDate,
        value: String(criticalTest.value),
        unit: criticalTest.unit,
        shareValues,
        unsubscribeUrl,
      });

      if (emailRes.ok) {
        emailSent = true;
        pastTimestamps.push(now);
        userEmailRateLimits.set(userId, pastTimestamps);
      }
    }
  }

  return {
    hasAssociate: true,
    optedIn: true,
    associateName: associateRecord.name || undefined,
    emailSent,
    whatsappUrl,
    smsUrl,
  };
}
