import { getCachedClip } from "@/lib/voice/verify";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  props: { params: Promise<{ clipId: string }> }
) {
  try {
    const { clipId } = await props.params;

    if (!clipId) {
      return NextResponse.json({ error: "Missing clipId" }, { status: 400 });
    }

    const audioBuffer = getCachedClip(clipId);

    if (!audioBuffer) {
      return NextResponse.json(
        { error: "Audio clip not found in cache or expired" },
        { status: 404 }
      );
    }

    return new Response(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(audioBuffer.length),
        "Cache-Control": "public, max-age=3600, immutable",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to retrieve audio clip" },
      { status: 500 }
    );
  }
}
