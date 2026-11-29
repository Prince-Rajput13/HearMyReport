// server-only: uses GEMINI_API_KEY; never import from client components.
import { GoogleGenAI } from "@google/genai";
import { GEMINI_STT_MODEL } from "../../config/models";
import { ProviderResult, STTProvider, STTTranscriptResult } from "./types";

export class GeminiSTTProvider implements STTProvider {
  private getClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    return new GoogleGenAI({ apiKey: key });
  }

  async transcribe(
    audioBuffer: Buffer | Uint8Array,
    mimeType: "audio/webm" | "audio/wav",
    hints?: string[],
    verbatimVerify?: boolean
  ): Promise<ProviderResult<STTTranscriptResult>> {
    const client = this.getClient();
    if (!client) {
      return {
        ok: false,
        code: "KEY_NOT_SET",
        message: "Gemini API key is not configured; running in text/demo mode",
      };
    }

    const base64Audio = Buffer.isBuffer(audioBuffer)
      ? audioBuffer.toString("base64")
      : Buffer.from(audioBuffer).toString("base64");

    const promptText = verbatimVerify
      ? `Listen to this spoken audio clip for clinical round-trip verification.
Instructions:
1. Transcribe every spoken word and number strictly verbatim. Do NOT auto-correct, normalize, or fix mispronounced numbers or medical terms.
2. Medical keyterms that may be mentioned: ${hints && hints.length > 0 ? hints.slice(0, 30).join(", ") : "Hemoglobin, Potassium, Creatinine, Sugar, Cholesterol, Thyroid, TSH, Liver, Kidney"}.
3. Return strict JSON with:
   - transcript: string (the exact spoken audio transcribed verbatim)
   - detectedLanguage: string (e.g. "en")
   - confidence: number between 0.0 and 1.0`
      : `Listen carefully to this spoken audio clip from an Indian patient asking questions about their lab test report.
Instructions:
1. Transcribe the audio verbatim in English. If the speech is in an Indian language (e.g. Hindi, Tamil, Telugu), transcribe the words or translate to English if spoken in vernacular, but note the detectedLanguage.
2. Medical keyterms that may be mentioned: ${hints && hints.length > 0 ? hints.slice(0, 30).join(", ") : "Hemoglobin, Potassium, Creatinine, Sugar, Cholesterol, Thyroid, TSH, Liver, Kidney"}.
3. Return strict JSON with:
   - transcript: string (the exact spoken question or text)
   - detectedLanguage: string (e.g. "en", "hi", "ta", etc.)
   - confidence: number between 0.0 and 1.0`;

    try {
      const response = await client.models.generateContent({
        model: GEMINI_STT_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  data: base64Audio,
                  mimeType,
                },
              },
              {
                text: promptText,
              },
            ],
          },
        ],
        config: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              transcript: { type: "string" },
              detectedLanguage: { type: "string" },
              confidence: { type: "number" },
            },
            required: ["transcript", "detectedLanguage", "confidence"],
          },
        },
      });

      const responseText = response.text?.trim();
      if (!responseText) {
        return {
          ok: false,
          code: "API_ERROR",
          message: "Empty transcription received from Gemini STT",
        };
      }

      const parsed: STTTranscriptResult = JSON.parse(responseText);
      return { ok: true, data: parsed };
    } catch (err: any) {
      console.error(
        `[GeminiSTT] Error (model: ${GEMINI_STT_MODEL}, status: ${err?.status || err?.statusCode || "unknown"}):`,
        err?.message || err
      );
      return {
        ok: false,
        code: "API_ERROR",
        message: err.message || "Failed to transcribe audio with Gemini STT",
      };
    }
  }
}
