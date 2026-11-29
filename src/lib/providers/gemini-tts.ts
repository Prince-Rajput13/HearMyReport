// server-only: uses GEMINI_API_KEY; never import from client components.
import { GoogleGenAI } from "@google/genai";
import { GEMINI_TTS_MODEL, GEMINI_TTS_VOICE } from "../../config/models";
import { pcmToWav } from "../voice/wav";
import { ProviderResult, TTSAudioResult, TTSProvider, TTSSynthesizeOptions } from "./types";

export const NURSE_TTS_STYLE_INSTRUCTION =
  "Speak like a caring nurse explaining results to a patient: calm, warm, unhurried, clear numbers, short natural pauses.";

export class GeminiTTSProvider implements TTSProvider {
  private getClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    return new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: "v1beta" } });
  }

  private buildPromptText(cleanText: string, options?: TTSSynthesizeOptions): string {
    if (options?.plainTextOnly) {
      return cleanText;
    }

    // Gemini 3.8 TTS reads inline instructions aloud, so only attach Director's Notes on 2.5 preview TTS models
    const lowerModel = GEMINI_TTS_MODEL.toLowerCase();
    if (lowerModel.includes("3.8")) {
      return cleanText;
    }

    return `# DIRECTOR'S NOTES\n${NURSE_TTS_STYLE_INSTRUCTION}\n\n#### TRANSCRIPT\n${cleanText}`;
  }

  async synthesize(
    text: string,
    options?: TTSSynthesizeOptions
  ): Promise<ProviderResult<TTSAudioResult>> {
    const client = this.getClient();
    if (!client) {
      return {
        ok: false,
        code: "KEY_NOT_SET",
        message: "Gemini API key is not configured; running in text/demo mode",
      };
    }

    const cleanText = text.trim();
    const promptText = this.buildPromptText(cleanText, options);

    try {
      const response = await client.models.generateContent({
        model: GEMINI_TTS_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: promptText,
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: GEMINI_TTS_VOICE,
              },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p.inlineData && p.inlineData.data);

      if (!audioPart || !audioPart.inlineData?.data) {
        console.error(`[GeminiTTS] No audio data returned (model: ${GEMINI_TTS_MODEL})`);
        return {
          ok: false,
          code: "API_ERROR",
          message: "No audio data returned by Gemini TTS",
        };
      }

      const pcmBytes = Buffer.from(audioPart.inlineData.data, "base64");
      const wavBuffer = pcmToWav(pcmBytes, 24000, 1, 16);

      return {
        ok: true,
        data: {
          audioBuffer: wavBuffer,
          mimeType: "audio/wav",
        },
      };
    } catch (err: any) {
      console.error(
        `[GeminiTTS] Error (model: ${GEMINI_TTS_MODEL}, status: ${err?.status || err?.statusCode || "unknown"}):`,
        err?.message || err
      );
      return {
        ok: false,
        code: "API_ERROR",
        message: err.message || "Failed to synthesize speech with Gemini TTS",
      };
    }
  }
}
