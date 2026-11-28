import { computeDeviationLevel } from "../config/clinical-rules";
import { evaluateTestStatus } from "./pdf/parse-ranges";
import { ActiveSession, AgeBucket, TestResult } from "../types/domain";

// 60-Minute Session TTL in milliseconds
const SESSION_TTL_MS = 60 * 60 * 1000;

class SessionStore {
  private sessions = new Map<string, ActiveSession>();

  constructor() {
    // Periodic sweep for expired sessions every 10 minutes
    if (typeof setInterval !== "undefined") {
      setInterval(() => {
        this.cleanupExpiredSessions();
      }, 10 * 60 * 1000).unref?.();
    }
  }

  createSession(data: Omit<ActiveSession, "createdAt" | "expiresAt">): ActiveSession {
    const now = Date.now();
    const newSession: ActiveSession = {
      ...data,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(data.sessionId, newSession);
    return newSession;
  }

  getSession(sessionId: string): ActiveSession | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    if (Date.now() > session.expiresAt) {
      this.sessions.delete(sessionId);
      return null;
    }
    return session;
  }

  updateSession(sessionId: string, updates: Partial<ActiveSession>): ActiveSession | null {
    const existing = this.getSession(sessionId);
    if (!existing) return null;

    const updated: ActiveSession = {
      ...existing,
      ...updates,
      expiresAt: Date.now() + SESSION_TTL_MS, // refresh TTL on update
    };
    this.sessions.set(sessionId, updated);
    return updated;
  }

  /**
   * Immediately recomputes test statuses, age straddles, and deviation levels
   * across all in-memory tests when the user alters their age bucket.
   */
  updateSessionAgeBucket(sessionId: string, newAgeBucket: AgeBucket): ActiveSession | null {
    const existing = this.getSession(sessionId);
    if (!existing) return null;

    const recomputedTests: TestResult[] = existing.tests.map((test) => {
      const { status, ageStraddleNote } = evaluateTestStatus(
        test.value,
        test.numericValue,
        test.parsedRange,
        newAgeBucket,
        test.flagFromReport
      );

      let deviationLevel = null;
      if (test.numericValue !== null && test.numericValue !== undefined) {
        deviationLevel = computeDeviationLevel(
          test.numericValue,
          test.parsedRange,
          status,
          test.flagFromReport
        );
      }

      return {
        ...test,
        status,
        deviationLevel,
        ageStraddleNote,
      };
    });

    return this.updateSession(sessionId, {
      ageBucket: newAgeBucket,
      tests: recomputedTests,
    });
  }

  deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  cleanupExpiredSessions(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(id);
      }
    }
  }

  size(): number {
    return this.sessions.size;
  }
}

// Global singleton instance
export const sessionStore = new SessionStore();
