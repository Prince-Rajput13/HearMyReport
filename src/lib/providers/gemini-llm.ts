// server-only: uses GEMINI_API_KEY; never import from client components.
import { GoogleGenAI } from "@google/genai";
import { GEMINI_LLM_MODEL } from "../../config/models";
import { ExplainOutput, ExplainPromptInput, LLMProvider, ProviderResult } from "./types";

export class GeminiLLMProvider implements LLMProvider {
  private getClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    return new GoogleGenAI({ apiKey: key });
  }

  async generateExplanation(input: ExplainPromptInput): Promise<ProviderResult<ExplainOutput>> {
    const client = this.getClient();
    if (!client) {
      return {
        ok: false,
        code: "KEY_NOT_SET",
        message: "Gemini API key is not configured; running in text/demo mode",
      };
    }

    const { test_name, status, deviation_level, age_range, groundingExcerpt, retryReason } = input;

    const systemInstruction = `You are a medical lab explainer engine for Indian adults.
Strict Rules:
1. De-identification: You only receive test_name, status, deviation_level, and age_range.
2. Return strictly JSON matching the requested schema.
3. NEVER include any digits or numbers (0-9) in any output string. Spell out numbers if needed.
4. what_it_measures: Exactly 1 sentence describing what the test biologically measures. No diagnostic words.
5. what_this_result_generally_means:
   - If status is NORMAL or UNSPECIFIED, this field MUST be null.
   - If status is HIGH or LOW, exactly 1 sentence and maximum 25 words.
   - MUST use a hedged verb: can, may, might, often, sometimes, or usually.
   - Direction lock: If status is HIGH, forbidden words: low, lower, reduced, below, decrease.
   - Direction lock: If status is LOW, forbidden words: high, higher, raised, above, elevated, increase.
   - Banned words: you have, you are, you suffer, diagnosis, disease, disorder, syndrome, cancer, diabetes, anemia, infection, kidney failure, heart attack, stroke, take, stop taking, medicine, medication, drug, tablet, pill, diet, eat, avoid eating, exercise, safe, fine, nothing to worry, acceptable for your age.
6. If unknown or not a recognized test, set unknown: true.`;

    const userPrompt = `Test: "${test_name}"
Status: ${status}
Deviation Level: ${deviation_level || "NONE"}
Age Range: ${age_range}
${groundingExcerpt ? `Reference Note: ${groundingExcerpt}` : ""}
${retryReason ? `PREVIOUS ATTEMPT REJECTED FOR REASON: ${retryReason}. Please fix this strictly.` : ""}`;

    try {
      const response = await client.models.generateContent({
        model: GEMINI_LLM_MODEL,
        contents: [
          { role: "user", parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] },
        ],
        config: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              unknown: { type: "boolean" },
              what_it_measures: { type: "string", nullable: true },
              what_this_result_generally_means: { type: "string", nullable: true },
            },
            required: ["unknown", "what_it_measures", "what_this_result_generally_means"],
          },
        },
      });

      const responseText = response.text?.trim();
      if (!responseText) {
        return {
          ok: false,
          code: "API_ERROR",
          message: "Empty response from Gemini LLM",
        };
      }

      const parsed: ExplainOutput = JSON.parse(responseText);
      return { ok: true, data: parsed };
    } catch (err: any) {
      console.error(
        `[GeminiLLM] Error (model: ${GEMINI_LLM_MODEL}, status: ${err?.status || err?.statusCode || "unknown"}):`,
        err?.message || err
      );
      return {
        ok: false,
        code: "API_ERROR",
        message: err.message || "Failed to generate explanation from Gemini",
      };
    }
  }
}
