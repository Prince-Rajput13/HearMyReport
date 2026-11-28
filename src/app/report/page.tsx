"use client";

import { BriefingViewer } from "@/components/report/BriefingViewer";
import { TraceDrawer } from "@/components/debug/TraceDrawer";
import { NavBar } from "@/components/navbar/NavBar";
import { PushToTalkButton } from "@/components/voice/PushToTalkButton";
import { useReportStore } from "@/store/useReportStore";
import { Activity, AlertCircle, CheckCircle2, ChevronRight, FileText, Play, RotateCcw, Volume2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export default function ReportPage() {
  const {
    sessionId,
    reportLabel,
    tests,
    ageBucket,
    briefingSentences,
    qaHistory,
    setSession,
  } = useReportStore();

  const [demoLoading, setDemoLoading] = useState(false);

  const loadDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await fetch("/api/report/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: true, ageBucket }),
      });
      const data = await res.json();
      if (res.ok && data.sessionId) {
        setSession({
          sessionId: data.sessionId,
          reportLabel: data.reportLabel,
          tests: data.tests,
          unparsedRows: data.unparsedRows,
          scannedPages: data.scannedPages,
          briefingSentences: data.briefing,
          associateAlert: data.associateAlert,
        });
      }
    } catch (e) {}
    setDemoLoading(false);
  };

  const replayAudio = (text: string, clipId?: string) => {
    if (clipId) {
      new Audio(`/api/tts/clip/${clipId}`).play().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = "en-IN";
      window.speechSynthesis.speak(utt);
    }
  };

  // If no report loaded yet
  if (!sessionId || briefingSentences.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-sky-100 text-sky-700 flex items-center justify-center mb-6 shadow-sm">
            <FileText className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-slate-950 mb-3 tracking-tight">No Active Report Loaded</h1>
          <p className="text-base text-slate-600 mb-8 leading-relaxed">
            Please load the bundled sample Indian diagnostic report or upload your pathology PDF to begin the voice explanation.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 w-full">
            <button
              onClick={loadDemo}
              disabled={demoLoading}
              className="flex-1 py-4 px-6 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-base shadow-lg transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Play className="w-5 h-5" />
              <span>{demoLoading ? "Loading..." : "Load Demo Report"}</span>
            </button>
            <Link
              href="/"
              className="flex-1 py-4 px-6 rounded-2xl bg-white hover:bg-slate-100 text-slate-800 font-extrabold text-base border-2 border-slate-300 transition-all flex items-center justify-center text-center active:scale-95"
            >
              <span>Upload PDF</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const criticalCount = tests.filter((t) => t.deviationLevel === "CRITICAL").length;
  const abnormalCount = tests.filter((t) => t.status === "HIGH" || t.status === "LOW").length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <NavBar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-6 sm:py-10 space-y-8">
        {/* Report Overview Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-black uppercase tracking-wider bg-slate-100 text-slate-800 px-2.5 py-1 rounded-md">
                Active Session
              </span>
              <span className="text-xs font-bold text-slate-500">
                Age Bracket: <strong className="text-slate-800">{ageBucket} Yrs</strong>
              </span>
              <Link
                href="/settings"
                className="text-xs font-bold text-sky-700 hover:text-sky-800 underline ml-1"
              >
                Change Age
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              {reportLabel || "Laboratory Pathology Report"}
            </h1>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 rounded-2xl bg-slate-100 text-center">
              <span className="block text-xl font-black text-slate-900">{tests.length}</span>
              <span className="text-[10px] uppercase font-bold text-slate-500">Tests</span>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-center">
              <span className="block text-xl font-black text-amber-900">{abnormalCount}</span>
              <span className="text-[10px] uppercase font-bold text-amber-700">Abnormal</span>
            </div>
            {criticalCount > 0 && (
              <div className="px-4 py-2 rounded-2xl bg-red-50 border border-red-300 text-center">
                <span className="block text-xl font-black text-red-900">{criticalCount}</span>
                <span className="text-[10px] uppercase font-bold text-red-700">Critical</span>
              </div>
            )}
          </div>
        </div>

        {/* Section 1: Spoken Audio Briefing Viewer */}
        <section aria-label="Spoken Briefing">
          <BriefingViewer />
        </section>

        {/* Section 2: Interactive Voice Q&A */}
        <section
          aria-label="Interactive Voice Q&A"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6"
        >
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl font-black text-slate-950 tracking-tight mb-2">
              Ask About Your Tests
            </h2>
            <p className="text-sm text-slate-600">
              Speak naturally in Indian English using everyday terms like &quot;sugar&quot;, &quot;kidney&quot;, or &quot;potassium&quot;.
            </p>
          </div>

          <PushToTalkButton />

          {/* Q&A Exchange History */}
          {qaHistory.length > 0 && (
            <div className="pt-6 border-t border-slate-100 space-y-4">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Conversation History ({qaHistory.length})
              </h3>

              <div className="space-y-4">
                {qaHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    {/* User Question */}
                    <div className="flex items-start gap-2 text-slate-950 font-bold text-base">
                      <span className="text-sky-600">Q:</span>
                      <p>&quot;{item.question}&quot;</p>
                    </div>

                    {/* Citations Chips */}
                    {item.citations.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {item.citations.map((c, i) => (
                          <div
                            key={i}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 font-mono shadow-xs"
                          >
                            <span className="font-sans font-bold text-slate-900">{c.testName}:</span>
                            <span className="font-extrabold text-sky-700">{c.value} {c.unit}</span>
                            <span className="text-slate-400">|</span>
                            <span>Ref: {c.range}</span>
                            <span className="text-slate-400">|</span>
                            <span className="font-sans text-[10px] text-slate-500">p.{c.page}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Explainer Answer */}
                    <div className="pt-1 text-slate-800 text-base leading-relaxed">
                      {item.answer}
                    </div>

                    {/* Replay Button & Verified Badge */}
                    <div className="pt-2 flex items-center justify-between border-t border-slate-200/60">
                      <button
                        onClick={() => replayAudio(item.answer, item.clipId)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-800 active:scale-95"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Replay Audio</span>
                      </button>

                      {item.verified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Factual Match Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                          <span>Audio Unverified — Read On Screen</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Floating / Inspection Trace Drawer */}
        <TraceDrawer />
      </main>
    </div>
  );
}
