/**
 * Pinned Gemini Model Configurations
 * Single source of truth for all Gemini model references.
 */
export const GEMINI_LLM_MODEL = process.env.GEMINI_LLM_MODEL || "gemini-3.5-flash-lite";
export const GEMINI_STT_MODEL = process.env.GEMINI_STT_MODEL || "gemini-3.5-flash-lite";
export const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
