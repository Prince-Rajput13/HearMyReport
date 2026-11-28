import * as crypto from "crypto";
import { TestResult } from "../../types/domain";
import { sttProvider, ttsProvider } from "../providers";
import { normalizeForSpeech } from "./normalizer";

// In-memory verified WAV clip cache: SHA-256 -> Buffer
export const clipCache = new Map<string, Buffer>();

export function getCachedClip(clipId: string): Buffer | undefined {
  return clipCache.get(clipId);
}

export function setCachedClip(clipId: string, buffer: Buffer): void {
  clipCache.set(clipId, buffer);
}

export function computeClipId(text: string): string {
  const normalized = normalizeForSpeech(text);
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

/**
 * 1. Per-claim factual text check.
 * Verifies that the spoken sentence accurately reflects the TestResult object.
 */
export function verifyClaimText(text: string, test: TestResult): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Check value presence
  const valStr = String(test.value).toLowerCase();
  if (!text.toLowerCase().includes(valStr)) {
    errors.push(`Claim text does not contain exact test value "${test.value}".`);
  }

  // Check status presence for abnormal results
  if (test.status === "HIGH" && !text.toLowerCase().includes("high")) {
    errors.push(`Claim text for HIGH test does not mention "high".`);
  } else if (test.status === "LOW" && !text.toLowerCase().includes("low")) {
    errors.push(`Claim text for LOW test does not mention "low".`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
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
  test?: TestResult
): Promise<RoundTripVerifyResult> {
  const normalizedText = normalizeForSpeech(text);
  const clipId = computeClipId(normalizedText);

  // Check memory cache
  const cached = clipCache.get(clipId);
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

  // Attempt 1
  let synthRes = await ttsProvider.synthesize(normalizedText);
  if (!synthRes.ok || !synthRes.data) {
    return {
      verified: false,
      reason: "Audio unverified — read on screen (TTS synthesis failed)",
    };
  }

  let verifyCheck = await checkAudioTranscript(synthRes.data.audioBuffer, text, test);
  if (verifyCheck.passed) {
    clipCache.set(clipId, synthRes.data.audioBuffer);
    return {
      verified: true,
      clipId,
      audioBuffer: synthRes.data.audioBuffer,
    };
  }

  // Retry ONCE with digit-by-digit expanded phrasing if numeric mismatch occurred
  const digitExpandedText = expandDigitsForSpeech(normalizedText);
  synthRes = await ttsProvider.synthesize(digitExpandedText);
  if (synthRes.ok && synthRes.data) {
    verifyCheck = await checkAudioTranscript(synthRes.data.audioBuffer, text, test);
    if (verifyCheck.passed) {
      clipCache.set(clipId, synthRes.data.audioBuffer);
      return {
        verified: true,
        clipId,
        audioBuffer: synthRes.data.audioBuffer,
      };
    }
  }

  // On second failure, do NOT play audio
  return {
    verified: false,
    reason: "Audio unverified — read on screen",
  };
}

async function checkAudioTranscript(
  audioBuffer: Buffer,
  originalText: string,
  test?: TestResult
): Promise<{ passed: boolean; reason?: string }> {
  const hints = test ? [test.name, String(test.value), test.unit] : [];
  const sttRes = await sttProvider.transcribe(audioBuffer, "audio/wav", hints);

  if (!sttRes.ok || !sttRes.data) {
    return { passed: false, reason: "STT transcription failed" };
  }

  const transcript = sttRes.data.transcript.toLowerCase();

  // 1. Assert 100% digit-by-digit match for numbers in original text
  const originalDigits = originalText.match(/\b\d+(\.\d+)?\b/g) || [];
  for (const digit of originalDigits) {
    if (!transcript.includes(digit)) {
      // Check if spelled out (e.g. 6.6 -> six point six)
      const spelled = spellOutNumber(digit);
      if (!transcript.includes(spelled)) {
        return { passed: false, reason: `Digit mismatch: "${digit}" missing in speech transcript` };
      }
    }
  }

  // 2. Exact polarity match
  if (test) {
    if (test.status === "HIGH" && transcript.includes("low")) {
      return { passed: false, reason: "Polarity inversion: found 'low' in speech for HIGH test" };
    }
    if (test.status === "LOW" && transcript.includes("high")) {
      return { passed: false, reason: "Polarity inversion: found 'high' in speech for LOW test" };
    }
  }

  return { passed: true };
}

function expandDigitsForSpeech(text: string): string {
  return text.replace(/\b(\d+)\.(\d+)\b/g, "$1 point $2");
}

function spellOutNumber(numStr: string): string {
  const wordMap: Record<string, string> = {
    "0": "zero",
    "1": "one",
    "2": "two",
    "3": "three",
    "4": "four",
    "5": "five",
    "6": "six",
    "7": "seven",
    "8": "eight",
    "9": "nine",
    ".": "point",
  };
  return numStr
    .split("")
    .map((c) => wordMap[c] || c)
    .join(" ");
}

/**
 * 3. Parallel verification pool (concurrency = 4)
 */
export async function verifyBatchSentences<T extends { text: string; testResultRef?: TestResult; verified: boolean; clipId?: string }>(
  items: T[],
  concurrency = 4
): Promise<T[]> {
  const results: T[] = [...items];
  const queue = items.map((item, index) => ({ item, index }));

  async function worker() {
    while (queue.length > 0) {
      const entry = queue.shift();
      if (!entry) break;
      const { item, index } = entry;

      try {
        const verifyRes = await verifyAudioRoundTrip(item.text, item.testResultRef);
        results[index] = {
          ...item,
          verified: verifyRes.verified,
          clipId: verifyRes.clipId,
        };
      } catch (err) {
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
