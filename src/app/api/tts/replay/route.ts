import { verifyAudioRoundTrip } from "@/lib/voice/verify";
import { NextResponse } from "next/server";
import { z } from "zod";

const replaySchema = z.object({
  text: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const { text } = replaySchema.parse(json);

    const result = await verifyAudioRoundTrip(text);
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

    return NextResponse.json({
      clipId: result.clipId,
      verified: result.verified,
      reason: result.reason,
      geminiConfigured,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to generate replay audio" },
      { status: 400 }
    );
  }
}
