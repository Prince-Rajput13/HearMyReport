"use client";

import React, { useState } from "react";
import { ShieldCheck, Volume2 } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import { formatMedicalUnit } from "../ui/ResultCard";
import { askQuestionApi, playAnswerAudio } from "@/lib/voice/qa-client";
import { parseAnswerList } from "@/lib/engine/sanitizer";

const SUGGESTED_CHIPS = [
  "How is my blood sugar?",
  "Check my kidney function",
  "Are my electrolytes normal?",
  "What is my potassium level?",
  "What is my thyroid status?",
  "How is my cholesterol looking?",
];

export function InlineQAChat() {
  const {
    sessionId,
    tests,
    ageBucket,
    reportLabel,
    qaHistory,
    addQaExchange,
  } = useReportStore();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAsk = async (questionText: string) => {
    if (!questionText.trim()) return;
    if (!sessionId) {
      setErrorMessage("Please load a report first before asking questions.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const data = await askQuestionApi({
        sessionId,
        tests,
        ageBucket,
        reportLabel: reportLabel || "Medical Lab Report",
        questionText,
      });

      addQaExchange({
        question: data.transcript || questionText,
        answer: data.spokenText,
        verified: data.verified,
        clipId: data.clipId,
        citations: data.citations || [],
        trace: data.resolutionTrace || [],
      });

      if (data.spokenText) {
        playAnswerAudio(data.spokenText, data.clipId);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Could not resolve your question.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      id="qa-chat"
      aria-labelledby="qa-heading"
      className="pt-8 border-t border-line space-y-6 scroll-mt-24"
    >
      <div>
        <h2 id="qa-heading" className="font-serif font-bold text-xl text-ink">
          Ask about your report
        </h2>
      </div>

      {/* Suggested question chips: sentence case, no caps label */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-muted">Suggested:</span>
        {SUGGESTED_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => handleAsk(chip)}
            className="text-xs font-normal py-1 px-3 rounded-control border border-line bg-cream hover:bg-paper text-ink transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-teal"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="p-3 rounded-control bg-rose-tint border border-rose text-rose text-xs font-semibold">
          {errorMessage}
        </div>
      )}

      {/* Conversation Feed */}
      {qaHistory.length > 0 && (
        <div className="space-y-6 pt-2">
          {qaHistory.map((item) => {
            const timeLabel = item.createdAt
              ? new Date(item.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";

            return (
              <div key={item.id} className="space-y-3">
                {/* User question bubble: right-aligned light rose-tint bubble */}
                <div className="flex justify-end">
                  <div className="bg-rose-tint text-ink rounded-control px-4 py-2.5 max-w-md text-sm font-medium">
                    {item.question}
                  </div>
                </div>

                {/* Assistant answer: Literata 18/1.65, max width 640px */}
                <div className="space-y-2.5 max-w-[640px]">
                  {parseAnswerList(item.answer).length > 1 ? (
                    <ul className="space-y-2 list-none pl-5">
                      {parseAnswerList(item.answer).map((line, liIdx) => (
                        <li
                          key={liIdx}
                          className="font-serif text-[18px] text-ink leading-[1.65] flex items-start gap-2"
                        >
                          <span className="text-teal font-bold shrink-0 mt-0.5">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="font-serif text-[18px] text-ink leading-[1.65]">
                      {item.answer}
                    </p>
                  )}

                  {/* Clean evidence citations: one muted line per cited test + bands disclosure */}
                  {item.citations && item.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1 font-sans text-[14px] text-ink-muted">
                      {item.citations.map((c, i) => {
                        const hasMultipleBands = c.range && (c.range.includes(";") || c.range.includes("Optimal:") || c.range.includes("Deficiency:") || c.range.includes("Normal:"));
                        return (
                          <div key={i} className="space-y-1">
                            <p className="text-ink-muted">
                              Source: <strong className="font-bold text-ink">{c.testName}</strong>{" "}
                              <span className="font-num font-bold text-ink tabular-nums">{c.value} {formatMedicalUnit(c.unit)}</span>, page {c.page}
                            </p>
                            {hasMultipleBands && (
                              <details className="text-[13px] text-ink-muted group cursor-pointer">
                                <summary className="text-teal hover:underline font-medium select-none focus-visible:outline-teal">
                                  Show the report&apos;s bands
                                </summary>
                                <div className="mt-1 p-2.5 rounded-control bg-cream border border-line space-y-1">
                                  {c.range.split(/[;\n\r]+/).map((b, bi) => (
                                    <div key={bi} className="font-num tabular-nums text-ink-muted">
                                      {b.trim()}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* One muted row: Audio checked, Hear again */}
                  <div className="flex items-center gap-4 font-sans text-[14px] text-ink-muted pt-1">
                    {item.verified && (
                      <span className="inline-flex items-center gap-1 text-teal font-medium text-[13px]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Audio checked ✓</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => playAnswerAudio(item.answer, item.clipId)}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Hear again</span>
                    </button>

                    {timeLabel && <span className="text-[13px] text-ink-muted ml-auto">{timeLabel}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loading && (
        <p className="font-serif text-sm italic text-ink-muted">
          Checking your report...
        </p>
      )}
    </section>
  );
}
