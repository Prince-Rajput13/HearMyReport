"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { TraceDrawer } from "@/components/debug/TraceDrawer";
import { PushToTalkButton } from "@/components/voice/PushToTalkButton";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  MessageSquare,
  Sparkles,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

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

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const replayAudio = (text: string, clipId?: string) => {
    if (clipId) {
      new Audio(`/api/tts/clip/${clipId}`).play().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";

      const voices = window.speechSynthesis.getVoices();
      const preferredVoices = [
        "Google UK English Female",
        "Samantha",
        "Veena",
        "Karen",
        "Moira",
        "Fiona",
      ];
      let femaleVoice = voices.find((v) =>
        preferredVoices.some((p) => v.name.toLowerCase().includes(p.toLowerCase()))
      );
      if (!femaleVoice) {
        femaleVoice = voices.find(
          (v) =>
            v.lang.startsWith("en") &&
            (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("woman"))
        );
      }
      if (femaleVoice) utt.voice = femaleVoice;
      window.speechSynthesis.speak(utt);
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="animate-pulse text-[#4B5563] font-semibold">Loading...</div>
      </div>
    );
  }

  // If no active report loaded yet
  if (!sessionId) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mb-6 shadow-xs border border-[#FECACA]">
            <MessageSquare className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-[#111827] mb-3 tracking-tight">
            No Active Report for Q&amp;A
          </h1>
          <p className="text-base text-[#4B5563] mb-8 leading-relaxed">
            Please load the sample report or upload your pathology PDF on the Briefing page first.
          </p>

          <Link
            href="/report"
            className="inline-flex items-center gap-2 py-4 px-8 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-extrabold text-base shadow-md transition-all active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Go to Report Briefing</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6 sm:py-10 space-y-8">
        {/* Page Top Context Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5E7EB] shadow-sm text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-bold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Voice-First Clinical Q&amp;A</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight mb-2">
            Ask Questions About Your Report
          </h1>
          <p className="text-sm text-[#4B5563] max-w-lg mx-auto leading-relaxed">
            Speak naturally in Indian English. You can ask about everyday terms like &quot;sugar&quot;, &quot;kidney&quot;, &quot;cholesterol&quot;, or specific test names.
          </p>

          <div className="mt-4 pt-3 border-t border-[#F3F4F6] flex flex-wrap items-center justify-center gap-2 text-xs text-[#6B7280]">
            <span>Report: <strong className="text-[#111827]">{reportLabel}</strong></span>
            <span>•</span>
            <span><strong className="text-[#111827]">{tests.length}</strong> tests available</span>
            <span>•</span>
            <span>Age: <strong className="text-[#111827]">{ageBucket} Yrs</strong></span>
          </div>
        </div>

        {/* Focused Task: Big Red Circular Push-to-Talk Mic & Live Waveform */}
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-[#E5E7EB] shadow-sm flex flex-col items-center">
          <PushToTalkButton />
        </div>

        {/* Conversation History for Current Session */}
        {qaHistory.length > 0 && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#4B5563]">
                Your Questions &amp; Answers ({qaHistory.length})
              </h2>
              <span className="text-xs text-[#9CA3AF]">Attached to current session</span>
            </div>

            <div className="space-y-4">
              {qaHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E5E7EB] shadow-xs space-y-3.5"
                >
                  {/* User Question */}
                  <div className="flex items-start gap-2.5 text-[#111827] font-bold text-base">
                    <span className="text-[#DC2626] font-black text-lg">Q:</span>
                    <p className="pt-0.5">&quot;{item.question}&quot;</p>
                  </div>

                  {/* Grounded Citation Chips */}
                  {item.citations.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {item.citations.map((c, i) => (
                        <div
                          key={i}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] text-xs text-[#374151] font-mono shadow-2xs"
                        >
                          <span className="font-sans font-bold text-[#111827]">{c.testName}:</span>
                          <span className="font-extrabold text-[#DC2626]">{c.value} {c.unit}</span>
                          <span className="text-[#D1D5DB]">|</span>
                          <span>Ref: {c.range}</span>
                          <span className="text-[#D1D5DB]">|</span>
                          <span className="font-sans text-[10px] text-[#6B7280]">p.{c.page}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Spoken Answer */}
                  <div className="text-[#374151] text-base sm:text-[17px] leading-relaxed pt-1">
                    {item.answer}
                  </div>

                  {/* Replay and Verification Badge */}
                  <div className="pt-3 flex items-center justify-between border-t border-[#F3F4F6]">
                    <button
                      onClick={() => replayAudio(item.answer, item.clipId)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626] hover:text-[#B91C1C] active:scale-95 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>Replay Spoken Audio</span>
                    </button>

                    {item.verified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669]">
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

        {/* Trace Drawer */}
        <TraceDrawer />
      </main>
    </div>
  );
}
