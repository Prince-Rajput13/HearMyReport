"use client";

import { useReportStore } from "@/store/useReportStore";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  Info,
  MessageCircle,
  MessageSquare,
  Phone,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { AudioPlayer } from "../audio/AudioPlayer";

function getSentencePill(sentence: { kind: string; testResultRef?: any }) {
  switch (sentence.kind) {
    case "DISCLAIMER":
      return {
        label: "Medical Disclaimer",
        color: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
      };
    case "HEADER":
      return {
        label: "Report Summary",
        color: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
      };
    case "COUNTS":
      return {
        label: "Overview",
        color: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
      };
    case "SKIPPED":
      return {
        label: "Print Notice",
        color: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "ALERT":
      return {
        label: "Critical Alert",
        color: "bg-[#DC2626] text-white border-transparent",
      };
    case "TEST_RESULT":
      if (sentence.testResultRef) {
        const page = sentence.testResultRef.pageNumber;
        const status = sentence.testResultRef.status;
        const isCritical = sentence.testResultRef.deviationLevel === "CRITICAL";

        if (isCritical) {
          return {
            label: `Critical · Page ${page}`,
            color: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] font-extrabold",
          };
        }
        if (status === "HIGH" || status === "LOW") {
          return {
            label: `Abnormal · Page ${page}`,
            color: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
          };
        }
        return {
          label: `Normal · Page ${page}`,
          color: "bg-[#ECFDF5] text-[#059669] border-emerald-200",
        };
      }
      return {
        label: "Test Result",
        color: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
      };
    case "QA_PROMPT":
      return {
        label: "Next Step",
        color: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
      };
    default:
      return {
        label: "Clinical Note",
        color: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
      };
  }
}

export function BriefingViewer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    playbackState,
    setSentenceIndex,
    associateAlert,
    unparsedRows,
    scannedPages,
    tests,
  } = useReportStore();

  const activeSentenceRef = useRef<HTMLDivElement | null>(null);

  // Smooth auto-scroll active sentence into view
  useEffect(() => {
    if (activeSentenceRef.current) {
      activeSentenceRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [currentSentenceIndex]);

  const criticalTest = tests.find((t) => t.deviationLevel === "CRITICAL");

  return (
    <div className="w-full space-y-6">
      {/* Audio Player Controls Bar */}
      <AudioPlayer />

      {/* Critical Alert & Close Associate Notification Banner */}
      {criticalTest && (
        <div className="p-5 sm:p-6 rounded-3xl bg-[#FEF2F2] border-2 border-[#DC2626] shadow-sm">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider bg-[#DC2626] text-white px-2.5 py-0.5 rounded-md">
                  Critical Alert
                </span>
                <span className="text-sm font-bold text-[#991B1B]">
                  Immediate Medical Attention Recommended
                </span>
              </div>
              <p className="text-base text-[#111827] font-semibold mt-1.5 leading-relaxed">
                Your <strong>{criticalTest.name}</strong> is{" "}
                <strong className="text-[#DC2626]">
                  {criticalTest.value} {criticalTest.unit}
                </strong>{" "}
                (Report range: {criticalTest.referenceRangeText}), which is flagged critical on page{" "}
                {criticalTest.pageNumber}.
              </p>

              {/* Action Buttons: WhatsApp & SMS */}
              {associateAlert && (
                <div className="mt-4 pt-3.5 border-t border-[#FECACA] flex flex-wrap gap-3">
                  <a
                    href={associateAlert.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-sm shadow-xs transition-all active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send Urgent WhatsApp Alert</span>
                  </a>

                  <a
                    href={associateAlert.smsUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white font-bold text-sm shadow-xs transition-all active:scale-95"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Send SMS to Associate</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unparsed / Scanned Page Notice */}
      {(unparsedRows.length > 0 || scannedPages.length > 0) && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          {unparsedRows.length > 0 && (
            <p className="font-semibold">
              ⚠️ Note: {unparsedRows.length} row(s) on page{" "}
              {Array.from(new Set(unparsedRows.map((r) => r.pageNumber))).join(", ")} could not be read clearly due to print quality.
            </p>
          )}
          {scannedPages.length > 0 && (
            <p className="font-semibold mt-1">
              📷 Skipped scanned image pages: {scannedPages.join(", ")} (image attachments cannot be read yet).
            </p>
          )}
        </div>
      )}

      {/* Redesigned Spoken Briefing Transcript */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#E5E7EB] space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
          <div>
            <h2 className="text-xl font-extrabold text-[#111827] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#DC2626]" />
              <span>Spoken Briefing Transcript</span>
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5">
              Follow along as your report is read aloud. Click any card to jump directly to that point.
            </p>
          </div>
          <span className="text-xs font-bold bg-[#F3F4F6] text-[#4B5563] px-3 py-1 rounded-full">
            {briefingSentences.length} items
          </span>
        </div>

        {/* Reading Cards */}
        <div className="space-y-3 pt-2">
          {briefingSentences.map((sentence, index) => {
            const isActive = index === currentSentenceIndex;
            const isPast = index < currentSentenceIndex;
            const pill = getSentencePill(sentence);

            return (
              <div
                key={sentence.id}
                ref={isActive ? activeSentenceRef : null}
                onClick={() => setSentenceIndex(index)}
                className={`relative rounded-2xl p-4 sm:p-5 transition-all duration-200 cursor-pointer text-left border ${
                  isActive
                    ? "bg-[#FEF2F2] border-[#FECACA] shadow-sm pl-5 sm:pl-6 ring-1 ring-[#FECACA]"
                    : isPast
                    ? "bg-white border-[#E5E7EB] opacity-60 hover:opacity-90 hover:bg-[#FAFAFA]"
                    : "bg-white border-[#E5E7EB] hover:border-[#D1D5DB] hover:bg-[#FAFAFA]"
                }`}
              >
                {/* 4px solid medical red accent bar for active sentence */}
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#DC2626] rounded-l-2xl" />
                )}

                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${pill.color}`}
                    >
                      {pill.label}
                    </span>

                    {/* Subtle animated audio-wave indicator when playing */}
                    {isActive && playbackState === "PLAYING" && (
                      <div className="inline-flex items-center gap-0.5 h-3 ml-1 px-1.5 py-0.5 bg-[#DC2626] rounded-sm text-white text-[10px] font-bold">
                        <span className="w-0.5 h-2 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "0ms" }} />
                        <span className="w-0.5 h-3 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "150ms" }} />
                        <span className="w-0.5 h-2 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "300ms" }} />
                        <span className="ml-1 text-[9px] uppercase tracking-wider font-extrabold">Playing</span>
                      </div>
                    )}
                  </div>

                  <span className="text-[11px] font-mono text-[#9CA3AF]">
                    #{index + 1}
                  </span>
                </div>

                {/* Spoken Text */}
                <p
                  className={`leading-relaxed text-base sm:text-[18px] ${
                    isActive
                      ? "text-[#111827] font-semibold"
                      : "text-[#374151]"
                  }`}
                  style={{ lineHeight: 1.65 }}
                >
                  {sentence.text}
                </p>
              </div>
            );
          })}
        </div>

        {/* Dedicated Link to Voice Q&A at the bottom */}
        <div className="pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#FAFAFA] -mx-6 sm:-mx-8 -mb-6 sm:-mb-8 p-6 rounded-b-3xl">
          <div>
            <p className="text-sm font-bold text-[#111827]">
              Have questions about this report?
            </p>
            <p className="text-xs text-[#4B5563]">
              Ask naturally in Indian English using everyday terms like &quot;sugar&quot; or &quot;kidney&quot;.
            </p>
          </div>

          <Link
            href="/qa"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-extrabold text-sm shadow-md transition-all active:scale-95 text-center"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Go to Voice Q&amp;A</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
