// server-only: manages server audio cache, TTS/STT round-trip verification; never import from client components.
import * as crypto from "crypto";
import { BriefingParagraph, TestResult } from "../../types/domain";
import { sttProvider, ttsProvider } from "../providers";
import { applyLexiconRespellings, recordWinningRespelling } from "./lexicon";
import { normalizeForSpeech } from "./normalizer";
import { normalizeSpokenNumbers } from "./number-parser";

// Cache size limits
export const GLOBAL_LRU_MAX_BYTES = 25 * 1024 * 1024; // 25 MB
export const SESSION_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

interface CacheEntry {
  buffer: Buffer;
  size: number;
  sessionId?: string;
  lastUsed: number;
}

// Global LRU cache
export const globalAudioCache = new Map<string, CacheEntry>();
let totalGlobalBytes = 0;

// Shared generic clip cache for fixed non-PII clips (never evicted by session cap)
export const sharedGenericClips = new Map<string, Buffer>();

// Canonical non-PII generic phrases that can be shared across all users
const GENERIC_NON_PII_PHRASES = [
  "i explain what your report says. i am not a doctor.",
  "please discuss this with your doctor.",
  "i can't assess that, please ask your doctor.",
  "i cannot assess that, please ask your doctor.",
  "consult your physician or qualified healthcare provider.",
  "this briefing explains what your laboratory report states.",
  "call emergency services immediately at 112.",
];

function isGenericNonPii(text: string): boolean {
  const lower = text.toLowerCase().trim();
  return GENERIC_NON_PII_PHRASES.some((phrase) => lower.includes(phrase));
}

export function getCachedClip(clipId: string): Buffer | undefined {
  // Check shared generic cache first
  const shared = sharedGenericClips.get(clipId);
  if (shared) return shared;

  const entry = globalAudioCache.get(clipId);
  if (entry) {
    entry.lastUsed = Date.now();
    return entry.buffer;
  }
  return undefined;
}

export function setCachedClip(clipId: string, buffer: Buffer, text?: string, sessionId?: string): void {
  const size = buffer.byteLength;

  // If fixed non-PII sentence, store in shared generic cache
  if (text && isGenericNonPii(text)) {
    sharedGenericClips.set(clipId, buffer);
    return;
  }

  // Enforce per-session cap (5 MB)
  if (sessionId) {
    let sessionBytes = 0;
    const sessionKeys: { key: string; lastUsed: number; size: number }[] = [];

    for (const [key, entry] of globalAudioCache.entries()) {
      if (entry.sessionId === sessionId) {
        sessionBytes += entry.size;
        sessionKeys.push({ key, lastUsed: entry.lastUsed, size: entry.size });
      }
    }

    if (sessionBytes + size > SESSION_MAX_BYTES) {
      sessionKeys.sort((a, b) => a.lastUsed - b.lastUsed);
      while (sessionBytes + size > SESSION_MAX_BYTES && sessionKeys.length > 0) {
        const oldest = sessionKeys.shift()!;
        globalAudioCache.delete(oldest.key);
        totalGlobalBytes -= oldest.size;
        sessionBytes -= oldest.size;
      }
    }
  }

  // Enforce global cap (25 MB)
  while (totalGlobalBytes + size > GLOBAL_LRU_MAX_BYTES && globalAudioCache.size > 0) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [key, entry] of globalAudioCache.entries()) {
      if (entry.lastUsed < oldestTime) {
        oldestTime = entry.lastUsed;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      const removed = globalAudioCache.get(oldestKey);
      if (removed) {
        totalGlobalBytes -= removed.size;
        globalAudioCache.delete(oldestKey);
      }
    } else {
      break;
    }
  }

  const existing = globalAudioCache.get(clipId);
  if (existing) {
    totalGlobalBytes -= existing.size;
  }

  globalAudioCache.set(clipId, {
    buffer,
    size,
    sessionId,
    lastUsed: Date.now(),
  });
  totalGlobalBytes += size;
}

export function computeClipId(spokenText: string): string {
  const normalized = normalizeForSpeech(spokenText);
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 1. Per-claim factual text check.
 * Verifies that the spoken sentence accurately reflects the TestResult object.
 */
export function verifyClaimText(
  text: string,
  test: TestResult,
  otherTests?: TestResult[]
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const textLower = text.toLowerCase();
  const valStr = String(test.value).toLowerCase();

  // Check value presence with word boundaries
  const valRegex = new RegExp(`\\b${escapeRegExp(valStr)}\\b`, "i");
  if (!valRegex.test(textLower)) {
    errors.push(`Claim text does not contain exact test value "${test.value}".`);
  }

  // Check swapped value from other tests
  if (otherTests && otherTests.length > 0) {
    for (const other of otherTests) {
      if (other.name !== test.name && String(other.value) !== String(test.value)) {
        const otherValStr = String(other.value).toLowerCase();
        const otherValRegex = new RegExp(`\\b${escapeRegExp(otherValStr)}\\b`, "i");
        // If other value is in text and this test's value is missing
        if (otherValRegex.test(textLower) && !valRegex.test(textLower)) {
          errors.push(`Claim text contains swapped value "${other.value}" from test "${other.name}".`);
        }
      }
    }
  }

  // Check status presence for abnormal results (accepts high/above/elevated and low/below/reduced)
  if (test.status === "HIGH" && !(textLower.includes("high") || textLower.includes("above") || textLower.includes("elevated"))) {
    errors.push(`Claim text for HIGH test does not mention "high" or "above".`);
  } else if (test.status === "LOW" && !(textLower.includes("low") || textLower.includes("below") || textLower.includes("reduced"))) {
    errors.push(`Claim text for LOW test does not mention "low" or "below".`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface TranscriptVerificationResult {
  passed: boolean;
  reason?: string;
  isNumericMismatch?: boolean;
  isMedicalTermMismatch?: boolean;
  missingMedicalTerms?: string[];
}

/**
 * Strict Verification of Spoken Audio Transcript against Original Claim Truth.
 * Evaluates:
 * 1. Exact numeric accuracy (rejects wrong numbers e.g. 7.1 vs 7.4, dropped digits e.g. 14 vs 142)
 * 2. Exact polarity match (rejects LOW vs HIGH inversion)
 * 3. Value swap between two tests
 * 4. Medical terminology detection
 */
export function verifyTranscriptMatch(
  rawTranscript: string,
  originalText: string,
  test?: TestResult,
  otherTests?: TestResult[]
): TranscriptVerificationResult {
  const normTranscript = normalizeSpokenNumbers(rawTranscript.toLowerCase());
  const normOriginal = normalizeSpokenNumbers(originalText.toLowerCase());

  // 1. Numeric Match: Extract all numbers from original text
  const originalNumbers = normOriginal.match(/\b\d+(\.\d+)?\b/g) || [];
  for (const num of originalNumbers) {
    const numRegex = new RegExp(`\\b${escapeRegExp(num)}\\b`);
    if (!numRegex.test(normTranscript)) {
      return {
        passed: false,
        reason: `Digit mismatch: expected "${num}" in transcript but got "${rawTranscript}"`,
        isNumericMismatch: true,
      };
    }
  }

  // 2. Test-specific value and polarity checks
  if (test) {
    const expectedValStr = String(test.value);
    const expectedValRegex = new RegExp(`\\b${escapeRegExp(expectedValStr)}\\b`);

    if (!expectedValRegex.test(normTranscript)) {
      return {
        passed: false,
        reason: `Value mismatch: expected test value "${expectedValStr}" in transcript`,
        isNumericMismatch: true,
      };
    }

    // Value swap detection against other tests
    if (otherTests && otherTests.length > 0) {
      for (const other of otherTests) {
        if (other.name !== test.name && String(other.value) !== expectedValStr) {
          const otherValStr = String(other.value);
          const otherValRegex = new RegExp(`\\b${escapeRegExp(otherValStr)}\\b`);
          // If transcript contains other test's value and does NOT contain expected value
          if (otherValRegex.test(normTranscript) && !expectedValRegex.test(normTranscript)) {
            return {
              passed: false,
              reason: `Swapped value: found other test value "${otherValStr}" in transcript`,
              isNumericMismatch: true,
            };
          }
        }
      }
    }

    // Polarity check
    if (test.status === "HIGH") {
      if (/\blow\b|\blower\b|\bbelow\b|\breduced\b|\bdecreased?\b/i.test(normTranscript)) {
        return {
          passed: false,
          reason: "Polarity inversion: found 'low' in speech for HIGH test",
        };
      }
    } else if (test.status === "LOW") {
      if (/\bhigh\b|\bhigher\b|\babove\b|\belevated\b|\bincreased?\b/i.test(normTranscript)) {
        return {
          passed: false,
          reason: "Polarity inversion: found 'high' in speech for LOW test",
        };
      }
    }

    // 3. Medical term check (check words that exist in the original sentence)
    const testWords = test.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const missingWords: string[] = [];
    for (const w of testWords) {
      const cleanW = w.replace(/[^a-z0-9]/g, "");
      if (cleanW.length > 3 && normOriginal.includes(cleanW) && !normTranscript.includes(cleanW)) {
        missingWords.push(w);
      }
    }

    if (missingWords.length > 0) {
      return {
        passed: false,
        reason: `Medical term mismatch: "${missingWords.join(", ")}" not recognized in transcript`,
        isMedicalTermMismatch: true,
        missingMedicalTerms: missingWords,
      };
    }
  }

  return { passed: true };
}

export interface RoundTripVerifyResult {
  verified: boolean;
  clipId?: string;
  audioBuffer?: Buffer;
  reason?: string;
}

/**
 * 2. Server-side TTS -> STT Round-Trip Accuracy Verification.
 */
export async function verifyAudioRoundTrip(
  text: string,
  test?: TestResult,
  sessionId?: string,
  otherTests?: TestResult[]
): Promise<RoundTripVerifyResult> {
  const normalizedText = normalizeForSpeech(text);
  const clipId = computeClipId(normalizedText);

  // Check memory cache
  const cached = getCachedClip(clipId);
  if (cached) {
    return {
      verified: true,
      clipId,
      audioBuffer: cached,
    };
  }

  // In demo/keyless mode (no GEMINI_API_KEY)
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
    return {
      verified: true,
      clipId: undefined,
      audioBuffer: undefined,
      reason: "Running in text/demo mode (GEMINI_API_KEY not configured)",
    };
  }

  // Attempt 1: Standard synthesis
  let synthRes = await ttsProvider.synthesize(normalizedText);
  if (!synthRes.ok || !synthRes.data) {
    return {
      verified: false,
      reason: "Audio unverified — read on screen (TTS synthesis failed)",
    };
  }

  let verifyCheck = await checkAudioTranscript(synthRes.data.audioBuffer, text, test, otherTests);
  if (verifyCheck.passed) {
    setCachedClip(clipId, synthRes.data.audioBuffer, text, sessionId);
    return {
      verified: true,
      clipId,
      audioBuffer: synthRes.data.audioBuffer,
    };
  }

  // Retry logic:
  // If numeric mismatch: retry with digit-by-digit expanded phrasing
  if (verifyCheck.isNumericMismatch) {
    const digitExpandedText = expandDigitsForSpeech(normalizedText);
    synthRes = await ttsProvider.synthesize(digitExpandedText);
    if (synthRes.ok && synthRes.data) {
      verifyCheck = await checkAudioTranscript(synthRes.data.audioBuffer, text, test, otherTests);
      if (verifyCheck.passed) {
        setCachedClip(clipId, synthRes.data.audioBuffer, text, sessionId);
        return {
          verified: true,
          clipId,
          audioBuffer: synthRes.data.audioBuffer,
        };
      }
    }
  }

  // If medical term mismatch: retry once using phonetic respelling from lexicon
  if (verifyCheck.isMedicalTermMismatch) {
    const { respelledText, appliedTerms } = applyLexiconRespellings(normalizedText);
    if (appliedTerms.length > 0) {
      synthRes = await ttsProvider.synthesize(respelledText);
      if (synthRes.ok && synthRes.data) {
        verifyCheck = await checkAudioTranscript(synthRes.data.audioBuffer, text, test, otherTests);
        if (verifyCheck.passed) {
          // Record winning respelling in cache
          for (const term of appliedTerms) {
            recordWinningRespelling(term, respelledText);
          }
          setCachedClip(clipId, synthRes.data.audioBuffer, text, sessionId);
          return {
            verified: true,
            clipId,
            audioBuffer: synthRes.data.audioBuffer,
          };
        }
      }
    }
  }

  // On failure, do NOT play audio
  return {
    verified: false,
    reason: "Audio unverified — read on screen",
  };
}

async function checkAudioTranscript(
  audioBuffer: Buffer,
  originalText: string,
  test?: TestResult,
  otherTests?: TestResult[]
): Promise<TranscriptVerificationResult> {
  const hints = test ? [test.name, String(test.value), test.unit] : [];
  // Use verbatim STT mode for clinical round-trip verification
  const sttRes = await sttProvider.transcribe(audioBuffer, "audio/wav", hints, true);

  if (!sttRes.ok || !sttRes.data) {
    return { passed: false, reason: "STT transcription failed" };
  }

  return verifyTranscriptMatch(sttRes.data.transcript, originalText, test, otherTests);
}

function expandDigitsForSpeech(text: string): string {
  return text.replace(/\b(\d+)\.(\d+)\b/g, "$1 point $2");
}

/**
 * 3. Parallel verification pool
 */
export async function verifyBatchSentences<
  T extends { text: string; testResultRef?: TestResult; verified: boolean; clipId?: string }
>(items: T[], concurrency = 4, sessionId?: string): Promise<T[]> {
  const results: T[] = [...items];
  const queue = items.map((item, index) => ({ item, index }));

  async function worker() {
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) break;

      const { item, index } = current;
      try {
        const verifyRes = await verifyAudioRoundTrip(
          item.text,
          item.testResultRef,
          sessionId
        );
        results[index] = {
          ...item,
          verified: verifyRes.verified,
          clipId: verifyRes.clipId,
        };
      } catch {
        results[index] = {
          ...item,
          verified: false,
        };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);

  return results;
}

/**
 * Paragraph-level STT round-trip verification with digit comparison & polarity guard.
 */
export function verifyParagraphTranscriptMatch(
  rawTranscript: string,
  paragraph: BriefingParagraph,
  tests: TestResult[] = []
): TranscriptVerificationResult {
  const normTranscript = normalizeSpokenNumbers(rawTranscript.toLowerCase());
  const normOriginal = normalizeSpokenNumbers((paragraph.spokenText || paragraph.text).toLowerCase());

  // 0. Ensure TTS style prompt words were not leaked aloud
  if (/\bdirector'?s?\s+notes\b|\bspeak like a caring nurse\b/i.test(rawTranscript)) {
    return {
      passed: false,
      reason: "Style prompt text leaked into synthesized audio",
    };
  }

  // 1. Digit comparison across all numbers in the paragraph
  const originalNumbers = normOriginal.match(/\b\d+(?:\.\d+)?\b/g) || [];
  for (const num of originalNumbers) {
    const numRegex = new RegExp(`\\b${escapeRegExp(num)}\\b`);
    if (!numRegex.test(normTranscript)) {
      return {
        passed: false,
        reason: `Digit mismatch in paragraph (${paragraph.kind}): expected "${num}" in transcript`,
        isNumericMismatch: true,
      };
    }
  }

  // 2. Polarity guard per paragraph kind
  if (paragraph.kind === "above") {
    if (/\blow\b|\blower\b|\bbelow\b|\breduced\b|\bdecreased?\b/i.test(normTranscript)) {
      return {
        passed: false,
        reason: "Polarity inversion: found 'low/below' in audio for above-range paragraph",
      };
    }
  } else if (paragraph.kind === "below") {
    if (/\bhigh\b|\bhigher\b|\babove\b|\belevated\b|\bincreased?\b/i.test(normTranscript)) {
      return {
        passed: false,
        reason: "Polarity inversion: found 'high/above' in audio for below-range paragraph",
      };
    }
  }

  // 3. Check all referenced test values appear verbatim
  for (const t of tests) {
    const expectedValStr = String(t.value);
    const valRegex = new RegExp(`\\b${escapeRegExp(expectedValStr)}\\b`);
    if (!valRegex.test(normTranscript)) {
      return {
        passed: false,
        reason: `Test value mismatch in paragraph: expected "${expectedValStr}" for ${t.name}`,
        isNumericMismatch: true,
      };
    }
  }

  return { passed: true };
}

/**
 * Verifies a single narrated paragraph end-to-end:
 * 1. Computes clipId from hash of spokenText (units & symbols expanded).
 * 2. Synthesizes + STT checks with digit comparison.
 * 3. On failure, regenerates once with spelled-out units/decimals (and plainTextOnly if needed).
 * 4. If it still fails, falls back to the deterministic template paragraph version.
 */
export async function verifyParagraphAudioRoundTrip(
  paragraph: BriefingParagraph,
  deterministicParagraph?: BriefingParagraph,
  tests: TestResult[] = [],
  sessionId?: string
): Promise<BriefingParagraph> {
  const spokenText = paragraph.spokenText || normalizeForSpeech(paragraph.text);
  const clipId = computeClipId(spokenText);

  const cached = getCachedClip(clipId);
  if (cached) {
    return {
      ...paragraph,
      spokenText,
      clipId,
      verified: true,
    };
  }

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
    return {
      ...paragraph,
      spokenText,
      clipId: undefined,
      verified: true,
    };
  }

  const hints = tests.map((t) => t.name).slice(0, 30);

  // Attempt 1: Synthesize spokenText
  const synth1 = await ttsProvider.synthesize(spokenText);
  if (synth1.ok && synth1.data) {
    const stt1 = await sttProvider.transcribe(synth1.data.audioBuffer, "audio/wav", hints, true);
    if (stt1.ok && stt1.data) {
      const check1 = verifyParagraphTranscriptMatch(stt1.data.transcript, { ...paragraph, spokenText }, tests);
      if (check1.passed) {
        setCachedClip(clipId, synth1.data.audioBuffer, spokenText, sessionId);
        return {
          ...paragraph,
          spokenText,
          clipId,
          verified: true,
        };
      }
    }
  }

  // Attempt 2: Regenerate once with units & decimals explicitly spelled out (+ plainTextOnly to avoid style leak)
  const retrySpoken = expandDigitsForSpeech(normalizeForSpeech(paragraph.text));
  const retryClipId = computeClipId(retrySpoken);
  const synth2 = await ttsProvider.synthesize(retrySpoken, { plainTextOnly: true });
  if (synth2.ok && synth2.data) {
    const stt2 = await sttProvider.transcribe(synth2.data.audioBuffer, "audio/wav", hints, true);
    if (stt2.ok && stt2.data) {
      const check2 = verifyParagraphTranscriptMatch(
        stt2.data.transcript,
        { ...paragraph, spokenText: retrySpoken },
        tests
      );
      if (check2.passed) {
        setCachedClip(retryClipId, synth2.data.audioBuffer, retrySpoken, sessionId);
        return {
          ...paragraph,
          spokenText: retrySpoken,
          clipId: retryClipId,
          verified: true,
        };
      }
    }
  }

  // Attempt 3: Still failed -> switch to deterministic version of this paragraph
  if (deterministicParagraph && deterministicParagraph.text !== paragraph.text) {
    const detSpoken = deterministicParagraph.spokenText || normalizeForSpeech(deterministicParagraph.text);
    const detClipId = computeClipId(detSpoken);
    const detSynth = await ttsProvider.synthesize(detSpoken, { plainTextOnly: true });
    if (detSynth.ok && detSynth.data) {
      const detStt = await sttProvider.transcribe(detSynth.data.audioBuffer, "audio/wav", hints, true);
      if (detStt.ok && detStt.data) {
        const detCheck = verifyParagraphTranscriptMatch(
          detStt.data.transcript,
          { ...deterministicParagraph, spokenText: detSpoken },
          tests
        );
        if (detCheck.passed) {
          setCachedClip(detClipId, detSynth.data.audioBuffer, detSpoken, sessionId);
          return {
            ...deterministicParagraph,
            spokenText: detSpoken,
            source: "template",
            clipId: detClipId,
            verified: true,
          };
        }
      }
    }
    return {
      ...deterministicParagraph,
      spokenText: detSpoken,
      source: "template",
      clipId: undefined,
      verified: false,
    };
  }

  return {
    ...paragraph,
    spokenText,
    clipId: undefined,
    verified: false,
  };
}

export async function verifyBatchParagraphs(
  paragraphs: BriefingParagraph[],
  deterministicParagraphs: BriefingParagraph[],
  allTests: TestResult[],
  concurrency = 3,
  sessionId?: string
): Promise<BriefingParagraph[]> {
  const results: BriefingParagraph[] = [...paragraphs];
  const queue = paragraphs.map((p, index) => ({ p, index }));

  async function worker() {
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) break;
      const { p, index } = current;

      const detMatch = deterministicParagraphs.find((d) => d.kind === p.kind);
      const referencedTests = (p.testIds || [])
        .map((tid) => {
          const match = /^t(\d+)$/.exec(tid);
          if (!match) return undefined;
          return allTests[parseInt(match[1], 10) - 1];
        })
        .filter((t): t is TestResult => Boolean(t));

      try {
        results[index] = await verifyParagraphAudioRoundTrip(p, detMatch, referencedTests, sessionId);
      } catch {
        results[index] = {
          ...(detMatch || p),
          source: detMatch ? "template" : p.source,
          verified: false,
        };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, paragraphs.length) }, () => worker());
  await Promise.all(workers);

  return results;
}
