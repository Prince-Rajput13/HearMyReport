import { GoogleGenAI } from "@google/genai";
import { pcmToWav } from "../voice/wav";
import { ProviderResult, TTSAudioResult, TTSProvider } from "./types";

export class GeminiTTSProvider implements TTSProvider {
  private getClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    return new GoogleGenAI({ apiKey: key });
  }

  async synthesize(text: string): Promise<ProviderResult<TTSAudioResult>> {
    const client = this.getClient();
    if (!client) {
      return {
        ok: false,
        code: "KEY_NOT_SET",
        message: "Gemini API key is not configured; running in text/demo mode",
      };
    }

    try {
      // Gemini Flash preview audio synthesis
      const response = await client.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Speak the following medical briefing text clearly, calmly, and with a neutral, supportive Indian English cadence: "${text}"`,
              },
            ],
          },
        ],
        config: {
          // Request audio modality
          responseModalities: ["AUDIO"],
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p.inlineData && p.inlineData.data);

      if (!audioPart || !audioPart.inlineData?.data) {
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
      return {
        ok: false,
        code: "API_ERROR",
        message: err.message || "Failed to synthesize speech with Gemini TTS",
      };
    }
  }
}
