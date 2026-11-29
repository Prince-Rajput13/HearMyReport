import { explainTestResult } from "@/lib/engine/explain";
import { NextResponse } from "next/server";
import { z } from "zod";

const explainSchema = z.object({
  testName: z.string().min(1),
  status: z.enum(["HIGH", "LOW", "NORMAL", "UNSPECIFIED", "RESULT_PENDING", "CONFLICT"]),
  deviationLevel: z.enum(["MILD", "MODERATE", "MARKED", "CRITICAL"]).nullable().optional(),
  ageBucket: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = explainSchema.parse(json);

    const result = await explainTestResult(
      parsed.testName,
      parsed.status,
      parsed.deviationLevel ?? null,
      parsed.ageBucket || "31-45"
    );

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err?.message || "Failed to retrieve plain-language explanation",
      },
      { status: 400 }
    );
  }
}
