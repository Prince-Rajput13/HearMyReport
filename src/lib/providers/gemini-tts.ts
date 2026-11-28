import { GoogleGenAI } from "@google/genai";
import { GEMINI_TTS_MODEL } from "../../config/models";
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
      const response = await client.models.generateContent({
        model: GEMINI_TTS_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are a calm, reassuring, and articulate female doctor speaking to an adult patient in India. Speak at a comfortable, unhurried pace with warmth and clarity. Never sound robotic or monotone. Now read the following medical briefing text exactly as written: "${text}"`,
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Aoede",
              },
            },
          },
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
