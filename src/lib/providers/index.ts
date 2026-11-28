import { GeminiLLMProvider } from "./gemini-llm";
import { GeminiSTTProvider } from "./gemini-stt";
import { GeminiTTSProvider } from "./gemini-tts";
import { ResendEmailProvider } from "./resend";

export * from "./types";
export { GeminiLLMProvider } from "./gemini-llm";
export { GeminiSTTProvider } from "./gemini-stt";
export { GeminiTTSProvider } from "./gemini-tts";
export { ResendEmailProvider } from "./resend";

// Default shared provider instances
export const llmProvider = new GeminiLLMProvider();
export const sttProvider = new GeminiSTTProvider();
export const ttsProvider = new GeminiTTSProvider();
export const emailProvider = new ResendEmailProvider();
