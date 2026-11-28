/**
 * Pinned Gemini Model Configurations
 * Single source of truth for all Gemini model references.
 */
export const GEMINI_LLM_MODEL = process.env.GEMINI_LLM_MODEL || "gemini-2.5-flash";
export const GEMINI_STT_MODEL = process.env.GEMINI_STT_MODEL || "gemini-2.5-flash";
export const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
