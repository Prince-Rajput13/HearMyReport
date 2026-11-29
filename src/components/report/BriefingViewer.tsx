"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  X,
} from "lucide-react";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import { BriefingSentence, TestResult } from "@/types/domain";
import { AlertSheet } from "../ui/AlertSheet";
import { RangeBar } from "../ui/RangeBar";
import { formatMedicalUnit } from "../ui/ResultCard";
import { TraceSheet, TraceSheetData } from "../ui/TraceSheet";
import { TestResultRow } from "./TestResultRow";

export function BriefingViewer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    setSentenceIndex,
    setPlaybackState,
    tests,
    unparsedRows,
    scannedPages,
    associateAlert,
  } = useReportStore();

  const [showNormalTests, setShowNormalTests] = useState(false);
  const [traceData, setTraceData] = useState<TraceSheetData | null>(null);
  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [proseSheetOpen, setProseSheetOpen] = useState(false);

  const activeSentence = briefingSentences[currentSentenceIndex];

  // Replay sentence helper with single audio controller cancellation
  const handleReplaySentence = (sentence: BriefingSentence) => {
    sharedAudioController.stopAll();
    const idx = briefingSentences.findIndex((s) => s.id === sentence.id);
    if (idx !== -1) {
      setSentenceIndex(idx);
      setPlaybackState("PLAYING");
    }
  };

  const criticalTest = tests.find((t) => t.deviationLevel === "CRITICAL");
  const abnormalTests = tests.filter(
    (t) => (t.status === "HIGH" || t.status === "LOW" || t.status === "CONFLICT") && t.deviationLevel !== "CRITICAL"
  );
  const normalTests = tests.filter((t) => t.status === "NORMAL");

  // Associate critical test with its spoken sentence
  const criticalSentence = briefingSentences.find(
    (s) => s.kind === "ALERT" || (criticalTest && s.testResultRef?.name === criticalTest.name)
  );

  return (
    <div className="space-y-8 max-w-[720px] w-full">
      {/* Header: Page Title (30, 700 Literata) & "Read as text" link */}
      <header className="flex items-baseline justify-between gap-4 pb-2">
        <h1 className="font-serif font-bold text-[30px] text-ink leading-tight">
          Your briefing
        </h1>
        <button
          type="button"
          onClick={() => setProseSheetOpen(true)}
          className="font-sans text-[14px] text-teal hover:underline font-semibold flex items-center gap-1.5 cursor-pointer focus-visible:outline-teal"
        >
          <BookOpen className="w-4 h-4" />
          <span>Read as text</span>
        </button>
      </header>

      {/* 1. Needs Attention (Critical Panel in Garnet) */}
      {criticalTest && (
        <section aria-labelledby="needs-attention-heading" className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-garnet" />
            <h2
              id="needs-attention-heading"
              className="font-serif font-bold text-[22px] text-garnet"
            >
              Needs attention
            </h2>
          </div>

          <div
            className={`rounded-panel bg-garnet text-cream p-6 space-y-4 transition-all ${
              criticalSentence && activeSentence?.id === criticalSentence.id
                ? "ring-2 ring-rose"
                : ""
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-sans font-bold text-[22px] text-cream">
                {criticalTest.name}
              </h3>
              <span className="font-sans text-[14px] text-cream/70 font-medium">
                Page {criticalTest.pageNumber}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-num font-bold text-[30px] text-cream tabular-nums">
                {criticalTest.value}
              </span>
              <span className="font-sans text-[16px] text-cream/80">
                {formatMedicalUnit(criticalTest.unit)}
              </span>
            </div>

            <div className="p-3 rounded-control bg-cream/10 border border-cream/20">
              <RangeBar
                value={criticalTest.value}
                low={criticalTest.parsedRange?.low}
                high={criticalTest.parsedRange?.high}
                limit={criticalTest.parsedRange?.limit}
                kind={criticalTest.parsedRange?.kind}
                unit={criticalTest.unit}
                label={criticalTest.name}
              />
            </div>

            <p className="font-serif text-[18px] text-cream/95 leading-relaxed font-medium">
              Please contact your doctor soon.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAlertSheetOpen(true)}
                className="py-2 px-4 rounded-control bg-cream text-garnet font-semibold text-[14px] hover:bg-cream/90 transition-colors focus-visible:outline-teal"
              >
                Let {associateAlert?.associateName || "someone"} know
              </button>

              {criticalSentence && (
                <button
                  type="button"
                  onClick={() => handleReplaySentence(criticalSentence)}
                  className="py-2 px-4 rounded-control bg-cream/15 text-cream border border-cream/30 font-semibold text-[14px] hover:bg-cream/25 transition-colors flex items-center gap-1.5 focus-visible:outline-teal"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Hear this again</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setTraceData({
                    test: criticalTest,
                    spokenSentence: criticalSentence?.text,
                    ruleUsed: "CRITICAL_THRESHOLD",
                    verified: criticalSentence?.verified ?? true,
                    mode: "TRACE",
                  })
                }
                className="text-[14px] text-cream/80 hover:text-cream underline ml-auto cursor-pointer focus-visible:outline-teal"
              >
                How this was checked
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Outside the report's range (Container in rose-wash with 1px rose-tint border) */}
      <section aria-labelledby="outside-range-heading" className="space-y-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="outside-range-heading"
            className="font-serif font-bold text-[22px] text-ink"
          >
            Outside the report&apos;s range
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[14px] font-bold bg-rose-tint text-rose border border-rose/30 tabular-nums">
            {abnormalTests.length}
          </span>
        </div>

        {abnormalTests.length > 0 ? (
          <div className="bg-rose-wash rounded-panel border border-rose-tint overflow-hidden">
            {abnormalTests.map((test) => {
              const matchingSentence = briefingSentences.find(
                (s) =>
                  s.testResultRef?.name === test.name ||
                  (s.kind === "TEST_RESULT" && s.testResultRef?.canonicalName === test.canonicalName)
              );

              const isSentenceActive =
                activeSentence &&
                (activeSentence.id === matchingSentence?.id ||
                  activeSentence.testResultRef?.name === test.name);

              return (
                <TestResultRow
                  key={test.name}
                  test={test}
                  isSpeaking={Boolean(isSentenceActive)}
                  matchingSentence={matchingSentence}
                  onHearAgain={matchingSentence ? () => handleReplaySentence(matchingSentence) : undefined}
                  onWhatIs={() =>
                    setTraceData({
                      test,
                      spokenSentence: matchingSentence?.text,
                      ruleUsed: "EXPLANATION",
                      mode: "EXPLAIN",
                    })
                  }
                  onHowChecked={() =>
                    setTraceData({
                      test,
                      spokenSentence: matchingSentence?.text,
                      ruleUsed: test.deviationLevel || "DEVIATION_LEVEL",
                      verified: matchingSentence?.verified ?? true,
                      mode: "TRACE",
                    })
                  }
                />
              );
            })}
          </div>
        ) : (
          <div className="bg-paper rounded-panel border border-line p-6 text-center text-ink-muted text-[14px]">
            No abnormal or out-of-range test values detected in this report.
          </div>
        )}

        {/* Age note once after abnormal section if any test is age-sensitive */}
        {abnormalTests.some((t) => t.ageSensitive) && (
          <p className="font-serif italic text-[14px] text-ink-muted pt-1">
            Normal ranges for some tests can differ by age, so your doctor will interpret them for your age profile.
          </p>
        )}
      </section>

      {/* 3. Within the report's range (Collapsed on paper with 1px line border) */}
      <section aria-labelledby="within-range-heading" className="space-y-3">
        <button
          type="button"
          onClick={() => setShowNormalTests(!showNormalTests)}
          className="flex items-center gap-2.5 group cursor-pointer focus-visible:outline-teal"
          aria-expanded={showNormalTests}
        >
          <div className="flex items-center gap-2">
            {showNormalTests ? (
              <ChevronUp className="w-5 h-5 text-ink-muted group-hover:text-ink transition-colors" />
            ) : (
              <ChevronDown className="w-5 h-5 text-ink-muted group-hover:text-ink transition-colors" />
            )}
            <h2
              id="within-range-heading"
              className="font-serif font-bold text-[22px] text-ink"
            >
              Within the report&apos;s range
            </h2>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[14px] font-bold bg-teal-tint text-teal border border-teal/30 tabular-nums">
            {normalTests.length}
          </span>
        </button>

        {showNormalTests && (
          <div className="bg-paper rounded-panel border border-line overflow-hidden animate-in fade-in duration-150">
            {normalTests.map((test) => (
              <TestResultRow
                key={test.name}
                test={test}
                isWithin={true}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. What I couldn't read (if any) */}
      {(unparsedRows.length > 0 || scannedPages.length > 0) && (
        <section aria-labelledby="couldnt-read-heading" className="space-y-3 pt-2">
          <h2
            id="couldnt-read-heading"
            className="font-serif font-bold text-[22px] text-ink"
          >
            What I couldn&apos;t read
          </h2>

          <div className="bg-paper rounded-panel border border-line p-5 space-y-2 text-[14px] text-ink-muted leading-relaxed">
            {unparsedRows.map((r, i) => (
              <p key={i} className="flex items-start gap-2">
                <span className="text-rose font-bold">•</span>
                <span>
                  I couldn&apos;t read 1 row on page {r.pageNumber}. I skipped it instead of guessing.
                </span>
              </p>
            ))}

            {scannedPages.map((pageNum) => (
              <p key={pageNum} className="flex items-start gap-2">
                <span className="text-rose font-bold">•</span>
                <span>
                  Page {pageNum} is a scanned image, so I couldn&apos;t read it. Please check it with your doctor.
                </span>
              </p>
            ))}
          </div>
        </section>
      )}

      {/* Trace Sheet modal for inspection */}
      <TraceSheet
        isOpen={Boolean(traceData)}
        onClose={() => setTraceData(null)}
        data={traceData}
      />

      {/* Alert Sheet dialog for close associate communication */}
      {criticalTest && (
        <AlertSheet
          isOpen={alertSheetOpen}
          onClose={() => setAlertSheetOpen(false)}
          associateName={associateAlert?.associateName || "Close Associate"}
          criticalTest={criticalTest}
          whatsappUrl={associateAlert?.whatsappUrl}
          smsUrl={associateAlert?.smsUrl}
        />
      )}

      {/* "Read as text" Side Sheet Modal */}
      {proseSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prose-sheet-title"
          className="fixed inset-0 z-50 flex items-center justify-end bg-ink/30 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            className="fixed inset-0"
            onClick={() => setProseSheetOpen(false)}
          />

          <div className="relative w-full max-w-lg h-full bg-paper border-l border-line p-6 sm:p-8 flex flex-col justify-between overflow-y-auto shadow-2xl z-10 animate-in slide-in-from-right duration-250">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <h3 id="prose-sheet-title" className="font-serif font-bold text-[22px] text-ink">
                  Report briefing prose
                </h3>
                <button
                  type="button"
                  onClick={() => setProseSheetOpen(false)}
                  className="p-1 rounded-control text-ink-muted hover:text-ink hover:bg-cream transition-colors cursor-pointer focus-visible:outline-teal"
                  aria-label="Close text briefing"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 font-serif text-[18px] text-ink leading-[1.75]">
                {briefingSentences.map((sentence) => (
                  <p key={sentence.id} className="text-ink">
                    {sentence.text}
                  </p>
                ))}
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-line text-center text-[14px] text-ink-muted">
              This app explains what your report says. It is not a doctor.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
