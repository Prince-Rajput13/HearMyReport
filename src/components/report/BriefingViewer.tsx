"use client";

import React, { useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Info, RotateCcw, ShieldCheck } from "lucide-react";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import { BriefingSentence, TestResult } from "@/types/domain";
import { AlertSheet } from "../ui/AlertSheet";
import { RangeBar } from "../ui/RangeBar";
import { formatMedicalUnit } from "../ui/ResultCard";
import { TraceSheet, TraceSheetData } from "../ui/TraceSheet";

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
    (t) => (t.status === "HIGH" || t.status === "LOW") && t.deviationLevel !== "CRITICAL"
  );
  const normalTests = tests.filter((t) => t.status === "NORMAL");

  // Associate critical test with its spoken sentence
  const criticalSentence = briefingSentences.find(
    (s) => s.kind === "ALERT" || (criticalTest && s.testResultRef?.name === criticalTest.name)
  );

  // Helper for plain English deviation text
  const getDeviationPhrase = (test: TestResult): string => {
    if (test.status === "HIGH") {
      if (test.deviationLevel === "MILD") return "slightly above";
      if (test.deviationLevel === "MARKED" || test.deviationLevel === "CRITICAL") return "well above";
      return "above";
    }
    if (test.status === "LOW") {
      if (test.deviationLevel === "MILD") return "slightly below";
      if (test.deviationLevel === "MARKED" || test.deviationLevel === "CRITICAL") return "well below";
      return "below";
    }
    return "within";
  };

  return (
    <div className="space-y-8 max-w-[680px]">
      <header className="pb-2">
        <h1 className="font-serif font-bold text-2xl text-ink">Your briefing</h1>
      </header>

      {/* 1. Needs Attention (Critical Panel in Garnet) */}
      {criticalTest && (
        <section aria-labelledby="needs-attention-heading" className="space-y-3">
          <h2
            id="needs-attention-heading"
            className="font-serif font-bold text-lg text-garnet flex items-center gap-2"
          >
            <AlertCircle className="w-5 h-5" />
            <span>Needs attention</span>
          </h2>

          <div
            className={`rounded-panel bg-garnet text-cream p-6 space-y-4 transition-all ${
              criticalSentence && activeSentence?.id === criticalSentence.id
                ? "ring-2 ring-rose"
                : ""
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-serif font-bold text-2xl text-cream">
                {criticalTest.name}
              </h3>
              <span className="font-sans text-xs text-cream/70 font-medium">
                Page {criticalTest.pageNumber}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-num font-bold text-3xl text-cream tabular-nums">
                {criticalTest.value}
              </span>
              <span className="font-sans text-sm text-cream/80">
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

            <p className="font-serif text-base text-cream/95 leading-relaxed font-medium">
              Please contact your doctor soon.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAlertSheetOpen(true)}
                className="py-2 px-4 rounded-control bg-cream text-garnet font-semibold text-sm hover:bg-cream/90 transition-colors focus-visible:outline-teal"
              >
                Let {associateAlert?.associateName || "someone"} know
              </button>

              {criticalSentence && (
                <button
                  type="button"
                  onClick={() => handleReplaySentence(criticalSentence)}
                  className="py-2 px-4 rounded-control bg-cream/15 text-cream border border-cream/30 font-semibold text-sm hover:bg-cream/25 transition-colors flex items-center gap-1.5 focus-visible:outline-teal"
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
                className="text-xs text-cream/80 hover:text-cream underline ml-auto cursor-pointer focus-visible:outline-teal"
              >
                How this was checked
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Outside the report's range (Continuous Reading Flow in Literata) */}
      <section aria-labelledby="outside-range-heading" className="space-y-4">
        <h2
          id="outside-range-heading"
          className="font-serif font-bold text-xl text-ink"
        >
          Outside the report&apos;s range ({abnormalTests.length})
        </h2>

        <div className="space-y-3">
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

            const devPhrase = getDeviationPhrase(test);
            const rangeText = test.referenceRangeText
              ? `the report's range of ${test.referenceRangeText}`
              : "the expected range";

            return (
              <div
                key={test.name}
                tabIndex={0}
                role="button"
                aria-label={`Jump to ${test.name} result`}
                onClick={() => matchingSentence && handleReplaySentence(matchingSentence)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (matchingSentence) handleReplaySentence(matchingSentence);
                  }
                }}
                className={`group relative p-3.5 -mx-3.5 rounded-control transition-colors cursor-pointer focus-visible:outline-teal ${
                  isSentenceActive
                    ? "bg-teal-tint"
                    : "hover:bg-paper/80"
                }`}
              >
                <p className="font-serif text-[19px] sm:text-[20px] leading-[1.65] text-ink">
                  <strong className="font-bold text-ink">{test.name}</strong> is{" "}
                  <span className="font-num font-medium tabular-nums">{test.value}</span>{" "}
                  {formatMedicalUnit(test.unit)}, {devPhrase} {rangeText}.{" "}
                  <span className="font-sans text-xs text-ink-muted not-italic font-normal">
                    (page {test.pageNumber})
                  </span>
                </p>

                {/* Quiet hover/focus icon buttons */}
                <div className="flex items-center gap-4 pt-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity text-xs font-sans">
                  {matchingSentence && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReplaySentence(matchingSentence);
                      }}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-teal font-medium focus-visible:outline-teal cursor-pointer"
                      aria-label={`Hear ${test.name} result again`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Hear again</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTraceData({
                        test,
                        spokenSentence: matchingSentence?.text,
                        ruleUsed: "EXPLANATION",
                        mode: "EXPLAIN",
                      });
                    }}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-teal font-medium focus-visible:outline-teal cursor-pointer"
                    aria-label={`What is ${test.name}?`}
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>What is {test.canonicalName || test.name}?</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTraceData({
                        test,
                        spokenSentence: matchingSentence?.text,
                        ruleUsed: test.deviationLevel || "DEVIATION_LEVEL",
                        verified: matchingSentence?.verified ?? true,
                        mode: "TRACE",
                      });
                    }}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-teal font-medium focus-visible:outline-teal cursor-pointer"
                    aria-label={`How ${test.name} was checked`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>How this was checked</span>
                  </button>
                  {matchingSentence?.verified && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-teal font-medium ml-auto">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Audio checked</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* Age note once after abnormal section if any test is age-sensitive */}
          {abnormalTests.some((t) => t.ageSensitive) && (
            <p className="font-serif italic text-sm text-ink-muted pt-2">
              Normal ranges for some tests can differ by age, so your doctor will interpret them for your age profile.
            </p>
          )}
        </div>
      </section>

      {/* 3. Within the report's range (collapsed line) */}
      <section aria-labelledby="within-range-heading" className="space-y-3 pt-2">
        <button
          type="button"
          onClick={() => setShowNormalTests(!showNormalTests)}
          className="font-serif font-bold text-lg text-ink-muted hover:text-ink flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-teal"
          aria-expanded={showNormalTests}
        >
          {showNormalTests ? (
            <ChevronDown className="w-4 h-4 text-ink-muted" />
          ) : (
            <ChevronRight className="w-4 h-4 text-ink-muted" />
          )}
          <span>Within the report&apos;s range ({normalTests.length})</span>
        </button>

        {showNormalTests && (
          <div className="mt-3 pl-6 border-l border-line space-y-2 text-sm animate-in fade-in duration-200">
            {normalTests.map((t) => (
              <div
                key={t.name}
                className="flex items-baseline justify-between py-1 text-ink-muted hover:text-ink"
              >
                <span>
                  {t.name}{" "}
                  <span className="text-xs text-ink-muted/70">(page {t.pageNumber})</span>
                </span>
                <span className="font-num font-medium text-ink tabular-nums">
                  {t.value} {formatMedicalUnit(t.unit)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. What I couldn't read */}
      {(unparsedRows.length > 0 || scannedPages.length > 0) && (
        <section aria-labelledby="couldnt-read-heading" className="space-y-3 pt-4 border-t border-line">
          <h2
            id="couldnt-read-heading"
            className="font-serif font-bold text-lg text-ink"
          >
            What I couldn&apos;t read
          </h2>

          <div className="space-y-2 text-sm text-ink-muted leading-relaxed">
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

      {/* Last spoken sentence: clinical disclaimer in transcript */}
      <div className="pt-6 border-t border-line text-center">
        <p className="font-serif italic text-xs text-ink-muted">
          I explain what your report says. I am not a doctor.
        </p>
      </div>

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
    </div>
  );
}
