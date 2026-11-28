"use client";

import { useReportStore } from "@/store/useReportStore";
import { AlertTriangle, MessageCircle, Phone, Share2, Sparkles } from "lucide-react";
import { AudioPlayer } from "../audio/AudioPlayer";

export function BriefingViewer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    setSentenceIndex,
    associateAlert,
    unparsedRows,
    scannedPages,
    tests,
  } = useReportStore();

  const criticalTest = tests.find((t) => t.deviationLevel === "CRITICAL");

  return (
    <div className="w-full space-y-6">
      {/* Audio Player Controls */}
      <AudioPlayer />

      {/* Critical Alert & Close Associate Notification Banner */}
      {criticalTest && (
        <div className="p-4 sm:p-6 rounded-2xl bg-red-50 border-2 border-red-500 shadow-lg">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider bg-red-600 text-white px-2 py-0.5 rounded-sm">
                  Critical Alert
                </span>
                <span className="text-sm font-bold text-red-950">Immediate Medical Attention Recommended</span>
              </div>
              <p className="text-base text-red-900 font-semibold mt-1">
                Your <strong>{criticalTest.name}</strong> is <strong>{criticalTest.value} {criticalTest.unit}</strong> (Report range: {criticalTest.referenceRangeText}), which is flagged critical on page {criticalTest.pageNumber}.
              </p>

              {/* Action Buttons: WhatsApp & SMS */}
              {associateAlert && (
                <div className="mt-4 pt-3 border-t border-red-200 flex flex-wrap gap-3">
                  <a
                    href={associateAlert.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-all focus-visible:ring-4"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send Urgent WhatsApp Alert</span>
                  </a>

                  <a
                    href={associateAlert.smsUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm shadow-sm transition-all focus-visible:ring-4"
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
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm">
          {unparsedRows.length > 0 && (
            <p className="font-semibold">
              ⚠️ Note: {unparsedRows.length} row(s) on page {Array.from(new Set(unparsedRows.map((r) => r.pageNumber))).join(", ")} could not be read clearly due to print quality.
            </p>
          )}
          {scannedPages.length > 0 && (
            <p className="font-semibold mt-1">
              📷 Skipped scanned image pages: {scannedPages.join(", ")} (image attachments cannot be read yet).
            </p>
          )}
        </div>
      )}

      {/* Interactive Spoken Briefing Text with Live Highlight */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200">
        <h2 className="text-xl font-extrabold text-slate-900 mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
          <span>📋</span> Spoken Briefing Transcript
        </h2>

        <div className="space-y-3">
          {briefingSentences.map((sentence, index) => {
            const isActive = index === currentSentenceIndex;
            return (
              <div
                key={sentence.id}
                onClick={() => setSentenceIndex(index)}
                className={`p-3.5 sm:p-4 rounded-xl transition-all cursor-pointer leading-relaxed ${
                  isActive
                    ? "bg-sky-50 border-2 border-sky-500 shadow-sm text-slate-950 font-bold text-lg sm:text-xl scale-[1.01]"
                    : "hover:bg-slate-50 text-slate-700 text-base sm:text-lg border border-transparent"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`text-xs font-mono font-bold mt-1 px-1.5 py-0.5 rounded ${
                      isActive ? "bg-sky-600 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <p className="flex-1">{sentence.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
