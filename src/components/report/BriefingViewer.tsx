"use client";

import React, { useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, FileText, Info, RotateCcw, Volume2 } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import { BriefingSentence, TestResult } from "@/types/domain";
import { AlertSheet } from "../ui/AlertSheet";
import { RangeBar } from "../ui/RangeBar";
import { ResultCard } from "../ui/ResultCard";
import { TraceSheet, TraceSheetData } from "../ui/TraceSheet";

export function BriefingViewer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    playbackState,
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

  // Replay sentence helper
  const handleReplaySentence = (sentence: BriefingSentence) => {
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

  return (
    <div className="space-y-8 max-w-[65ch]">
      {/* 1. Muted one-line clinical disclaimer with Skip to Chat shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted italic border-b border-line pb-3">
        <span>I explain what your report says. I am not a doctor.</span>
        <a
          href="#qa-chat"
          className="not-italic text-teal hover:underline font-semibold flex items-center gap-1 focus-visible:outline-teal"
        >
          <span>Jump to Q&amp;A Chat ↓</span>
        </a>
      </div>

      {/* 2. Needs Attention (Critical Panel in Garnet) */}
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
            className={`rounded-panel bg-garnet text-cream p-6 sm:p-7 space-y-4 transition-all ${
              criticalSentence && activeSentence?.id === criticalSentence.id
                ? "ring-4 ring-rose"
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
              <span className="font-sans font-bold text-3xl text-cream">
                {criticalTest.value}
              </span>
              <span className="font-sans text-sm text-cream/80">
                {criticalTest.unit}
              </span>
            </div>

            {/* Inverted range bar for dark panel */}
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

            {/* Critical actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAlertSheetOpen(true)}
                className="py-2.5 px-4 rounded-control bg-cream text-garnet font-semibold text-sm hover:bg-cream/90 transition-colors focus-visible:outline-teal"
              >
                Let {associateAlert?.associateName || "someone"} know
              </button>

              {criticalSentence && (
                <button
                  type="button"
                  onClick={() => handleReplaySentence(criticalSentence)}
                  className="py-2.5 px-4 rounded-control bg-cream/15 text-cream border border-cream/30 font-semibold text-sm hover:bg-cream/25 transition-colors flex items-center gap-1.5 focus-visible:outline-teal"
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
                  })
                }
                className="text-xs text-cream/80 hover:text-cream underline ml-auto"
              >
                How this was checked
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3. Outside the report's range */}
      <section aria-labelledby="outside-range-heading" className="space-y-4">
        <h2
          id="outside-range-heading"
          className="font-serif font-bold text-xl text-ink"
        >
          Outside the report&apos;s range ({abnormalTests.length + (criticalTest ? 1 : 0)})
        </h2>

        <div className="space-y-4">
          {abnormalTests.map((test) => {
            const matchingSentences = briefingSentences.filter(
              (s) => s.testResultRef?.name === test.name
            );
            return (
              <ResultCard
                key={test.name}
                test={test}
                sentences={matchingSentences}
                currentSentenceId={activeSentence?.id}
                onReplaySentence={handleReplaySentence}
                onOpenTrace={(s, t) =>
                  setTraceData({
                    test: t,
                    spokenSentence: s.text,
                    ruleUsed: "DEVIATION_LEVEL",
                    verified: s.verified,
                  })
                }
              />
            );
          })}
        </div>
      </section>

      {/* 4. Within the report's range (collapsed list) */}
      <section aria-labelledby="within-range-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="within-range-heading"
            className="font-serif font-bold text-xl text-ink"
          >
            Within the report&apos;s range ({normalTests.length})
          </h2>

          <button
            type="button"
            onClick={() => setShowNormalTests(!showNormalTests)}
            className="text-sm font-semibold text-teal hover:underline flex items-center gap-1 focus-visible:outline-teal"
          >
            <span>{showNormalTests ? "Hide" : "Show"}</span>
            {showNormalTests ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
        </div>

        {showNormalTests && (
          <div className="bg-paper rounded-panel border border-line divide-y divide-line animate-in fade-in duration-200">
            {normalTests.map((test) => (
              <div
                key={test.name}
                className="p-4 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-semibold text-ink">{test.name}</p>
                  <p className="text-xs text-ink-muted">
                    Reference: {test.referenceRangeText || "Not listed"} • Page {test.pageNumber}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-bold text-ink text-base">
                    {test.value}
                  </span>{" "}
                  <span className="text-xs text-ink-muted">{test.unit}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. What I couldn't read */}
      {(unparsedRows.length > 0 || scannedPages.length > 0) && (
        <section aria-labelledby="couldnt-read-heading" className="space-y-3">
          <h2
            id="couldnt-read-heading"
            className="font-serif font-bold text-xl text-ink"
          >
            What I couldn&apos;t read
          </h2>

          <div className="bg-paper rounded-panel border border-line p-5 space-y-3 text-sm text-ink leading-relaxed">
            {unparsedRows.map((r, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-rose font-bold">•</span>
                <p>
                  Could not clearly read 1 row on <strong>Page {r.pageNumber}</strong> due to scan clarity. It was skipped instead of guessing.
                </p>
              </div>
            ))}

            {scannedPages.map((pageNum) => (
              <div key={pageNum} className="flex items-start gap-2">
                <span className="text-rose font-bold">•</span>
                <p>
                  <strong>Page {pageNum}</strong> is a scanned image, so it could not be read digitally. Please review it directly with your doctor.
                </p>
              </div>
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
    </div>
  );
}
