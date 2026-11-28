"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, MessageSquare, RotateCcw, ShieldCheck, Volume2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/navbar/NavBar";
import { PushToTalkButton } from "@/components/voice/PushToTalkButton";
import { RangeBar } from "@/components/ui/RangeBar";
import { TraceSheet, TraceSheetData } from "@/components/ui/TraceSheet";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";

export default function QAPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const {
    sessionId,
    reportLabel,
    tests,
    ageBucket,
    qaHistory,
    demoMode,
  } = useReportStore();

  const [traceData, setTraceData] = useState<TraceSheetData | null>(null);

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  // Inline audio replay for answers
  const replayAudio = (text: string, clipId?: string) => {
    if (clipId) {
      new Audio(`/api/tts/clip/${clipId}`).play().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";
      window.speechSynthesis.speak(utt);
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted font-medium">Loading HearMyReport...</div>
      </div>
    );
  }

  // If no active report loaded yet
  if (!sessionId) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-panel bg-paper text-rose flex items-center justify-center mb-5 border border-line">
            <MessageSquare className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-3xl font-bold text-ink mb-3">
            No active report for Q&amp;A
          </h1>
          <p className="text-base text-ink-muted mb-8 leading-relaxed max-w-md">
            Please load the sample report or upload your pathology PDF on the Briefing page first.
          </p>

          <Link
            href="/report"
            className="inline-flex items-center gap-2 py-3.5 px-6 rounded-control bg-teal text-cream font-semibold text-base hover:opacity-90 transition-opacity focus-visible:outline-teal"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to report briefing</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-12">
      <NavBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        {/* Page Top Context Card */}
        <div className="bg-paper rounded-panel border border-line p-6 text-center space-y-2">
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-ink">
            Ask questions about your report
          </h1>
          <p className="text-sm text-ink-muted max-w-lg mx-auto leading-relaxed">
            Speak naturally in Indian English or type your question. Ask about tests like &ldquo;sugar&rdquo;, &ldquo;kidney&rdquo;, &ldquo;cholesterol&rdquo;, or specific values.
          </p>
          <div className="text-xs text-ink-muted pt-2 border-t border-line flex items-center justify-center gap-3">
            <span>Report: <strong className="text-ink">{reportLabel}</strong></span>
            <span>•</span>
            <span><strong className="text-ink">{tests.length}</strong> tests</span>
            <span>•</span>
            <span>Age: <strong className="text-ink">{ageBucket} years</strong></span>
          </div>
        </div>

        {/* Conversation Thread */}
        {qaHistory.length > 0 && (
          <div aria-label="Conversation Thread" className="space-y-6 pt-2">
            {qaHistory.map((item) => {
              // Find matching test for range bar if citations exist
              const firstCitation = item.citations?.[0];
              const matchingTest = firstCitation
                ? tests.find((t) => t.name.toLowerCase() === firstCitation.testName.toLowerCase())
                : undefined;

              return (
                <div key={item.id} className="space-y-3.5">
                  {/* User Question (Rose-Tint Bubble) */}
                  <div className="flex justify-end">
                    <div className="p-4 rounded-panel bg-rose-tint border border-rose/30 text-ink max-w-lg">
                      <span className="text-xs font-semibold text-rose block mb-0.5">Your question</span>
                      <p className="font-serif text-base leading-relaxed">
                        &ldquo;{item.question}&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Assistant Answer (Paper Card) */}
                  <div className="bg-paper rounded-panel border border-line p-5 sm:p-6 space-y-3.5 max-w-2xl">
                    {/* Citations if any */}
                    {item.citations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {item.citations.map((c, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control bg-cream border border-line text-ink-muted font-medium"
                          >
                            <span className="text-ink font-semibold">{c.testName}:</span>
                            <span className="font-bold text-ink">{c.value} {c.unit}</span>
                            <span>•</span>
                            <span>Page {c.page}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* RangeBar if test with range was cited */}
                    {matchingTest && (
                      <div className="p-3 rounded-control bg-cream border border-line">
                        <RangeBar
                          value={matchingTest.value}
                          low={matchingTest.parsedRange?.low}
                          high={matchingTest.parsedRange?.high}
                          limit={matchingTest.parsedRange?.limit}
                          kind={matchingTest.parsedRange?.kind}
                          unit={matchingTest.unit}
                          label={matchingTest.name}
                        />
                      </div>
                    )}

                    {/* Spoken Answer Text in Literata */}
                    <div className="font-serif text-base sm:text-lg leading-relaxed text-ink">
                      {item.answer}
                    </div>

                    {/* Footer Actions: Replay & How this was checked */}
                    <div className="pt-3 border-t border-line flex items-center justify-between gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => replayAudio(item.answer, item.clipId)}
                        className="inline-flex items-center gap-1.5 font-semibold text-teal hover:underline focus-visible:outline-teal"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Hear this again</span>
                      </button>

                      <div className="flex items-center gap-3">
                        {item.verified && (
                          <span className="inline-flex items-center gap-1 text-teal font-medium">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Audio checked</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setTraceData({
                              test: matchingTest,
                              spokenSentence: item.answer,
                              resolutionTrace: item.trace,
                              verified: item.verified,
                            })
                          }
                          className="hover:text-ink text-ink-muted underline underline-offset-2"
                        >
                          How this was checked
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Input Control Section at Bottom */}
        <section aria-label="Ask a Question">
          <PushToTalkButton />
        </section>

        {/* Trace Sheet Modal */}
        <TraceSheet
          isOpen={Boolean(traceData)}
          onClose={() => setTraceData(null)}
          data={traceData}
        />
      </main>
    </div>
  );
}
