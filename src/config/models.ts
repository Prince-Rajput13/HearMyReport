/**
 * Pinned Gemini Model Configurations
 * Single source of truth for all Gemini model references.
 */
export const GEMINI_LLM_MODEL = process.env.GEMINI_LLM_MODEL || "gemini-3.5-flash-lite";
export const GEMINI_STT_MODEL = process.env.GEMINI_STT_MODEL || "gemini-3.5-flash-lite";
export const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";

export const SUPPORTED_TTS_VOICES = ["Aoede", "Leda", "Sulafat", "Kore"] as const;
export type SupportedTTSVoice = (typeof SUPPORTED_TTS_VOICES)[number];

const envVoice = process.env.GEMINI_TTS_VOICE?.trim();
export const GEMINI_TTS_VOICE: SupportedTTSVoice = SUPPORTED_TTS_VOICES.includes(
  envVoice as SupportedTTSVoice
)
  ? (envVoice as SupportedTTSVoice)
  : "Aoede";
