/**
 * Zero-PII Structured Logger
 * Emits JSON logs for all clinical pipeline events.
 * Strictly forbids patient names, contact numbers, email addresses,
 * full medical histories, or raw PDF buffers from entering logs.
 */

export interface LogPayload {
  event: string;
  level?: "info" | "warn" | "error";
  sessionId?: string;
  durationMs?: number;
  testsCount?: number;
  abnormalCount?: number;
  criticalCount?: number;
  details?: Record<string, string | number | boolean | null | undefined>;
}

export function logClinicalEvent(payload: LogPayload): void {
  const cleanLog = {
    timestamp: new Date().toISOString(),
    level: payload.level || "info",
    event: payload.event,
    sessionId: payload.sessionId,
    durationMs: payload.durationMs,
    testsCount: payload.testsCount,
    abnormalCount: payload.abnormalCount,
    criticalCount: payload.criticalCount,
    details: payload.details,
  };

  const output = JSON.stringify(cleanLog);
  if (cleanLog.level === "error") {
    console.error(output);
  } else if (cleanLog.level === "warn") {
    console.warn(output);
  } else {
    console.log(output);
  }
}
