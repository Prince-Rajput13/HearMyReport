"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  RotateCcw,
} from "lucide-react";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import {
  BriefingSentence,
  computePartitionCounts,
  TestResult,
  UnparsedRow,
} from "@/types/domain";
import { HEADER_PATTERNS, FOOTER_PATTERNS } from "@/lib/pdf/patterns";
import { AlertSheet } from "../ui/AlertSheet";
import { RangeBar } from "../ui/RangeBar";
import { formatMedicalUnit } from "../ui/ResultCard";
import { TraceSheet, TraceSheetData } from "../ui/TraceSheet";
import { TestResultRow } from "./TestResultRow";

function filterReportUnmatchedRows(rows: UnparsedRow[]): UnparsedRow[] {
  return rows.filter((r) => {
    const text = (r.rawText || "").trim();
    if (!text) return false;
    if (HEADER_PATTERNS.some((p) => p.test(text))) return false;
    if (FOOTER_PATTERNS.some((p) => p.test(text))) return false;
    if (
      /\b(?:patient|sample|client|doctor|signature|authenticated|technologist|consultant|location|scan\s*qr|passport)\b/i.test(
        text
      )
    ) {
      return false;
    }
    return true;
  });
}

export function BriefingViewer() {
  const {
    briefingSentences,
    briefingParagraphs,
    tests,
    unparsedRows,
    scannedPages,
    associateAlert,
  } = useReportStore();

  const [showNormalTests, setShowNormalTests] = useState(false);
  const [showNoRangeTests, setShowNoRangeTests] = useState(false);
  const [showNotIncluded, setShowNotIncluded] = useState(false);
  const [traceData, setTraceData] = useState<TraceSheetData | null>(null);
  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const handleCopyBriefing = async () => {
    const copyContent =
      briefingParagraphs && briefingParagraphs.length > 0
        ? briefingParagraphs.map((p) => p.text).join("\n\n")
        : briefingSentences.map((s) => s.text).join(" ");

    if (!copyContent.trim()) return;
    try {
      await navigator.clipboard.writeText(copyContent);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {}
  };

  // Replay single result's template sentence via shared audio controller
  const handleReplaySentence = (sentence: BriefingSentence) => {
    sharedAudioController.stopAll();
    if (sentence.clipId) {
      sharedAudioController.playClip(`/api/tts/clip/${sentence.clipId}`, sentence.text);
    } else {
      sharedAudioController.playSpeech(sentence.text);
    }
  };

  const totalPages = Math.max(
    ...tests.map((t) => t.pageNumber),
    ...scannedPages,
    ...unparsedRows.map((r) => r.pageNumber),
    1
  );

  const partition = computePartitionCounts(tests);
  const totalResultsCount =
    partition.inRange +
    partition.high +
    partition.low +
    partition.conflict +
    partition.qualitativeDiffers +
    partition.noRangePrinted +
    partition.pending +
    unparsedRows.length;

  const criticalTest = tests.find((t) => t.deviationLevel === "CRITICAL");
  const abnormalTests = tests.filter(
    (t) =>
      (t.status === "HIGH" || t.status === "LOW" || t.status === "CONFLICT") &&
      t.deviationLevel !== "CRITICAL"
  );
  const normalTests = tests.filter((t) => t.status === "NORMAL");
  const noRangeTests = tests.filter(
    (t) => t.status === "UNSPECIFIED" || !t.referenceRangeText || t.status === "RESULT_PENDING"
  );

  const highTests = abnormalTests.filter((t) => t.status === "HIGH");
  const lowTests = abnormalTests.filter((t) => t.status === "LOW");
  const otherAbnormalTests = abnormalTests.filter(
    (t) => t.status !== "HIGH" && t.status !== "LOW"
  );

  const displayUnparsedRows = filterReportUnmatchedRows(unparsedRows);
  const pagesSet = Array.from(new Set(displayUnparsedRows.map((r) => r.pageNumber))).sort(
    (a, b) => a - b
  );
  const groupedUnparsedPages = pagesSet.map((page) => ({
    page,
    rows: displayUnparsedRows.filter((r) => r.pageNumber === page),
  }));

  const criticalSentence = briefingSentences.find(
    (s) => s.kind === "ALERT" || (criticalTest && s.testResultRef?.name === criticalTest.name)
  );

  const renderRow = (test: TestResult) => {
    const matchingSentence = briefingSentences.find(
      (s) =>
        s.testResultRef?.name === test.name ||
        (s.kind === "TEST_RESULT" && s.testResultRef?.canonicalName === test.canonicalName)
    );

    return (
      <TestResultRow
        key={test.name}
        test={test}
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
  };

  return (
    <div className="space-y-8 max-w-[720px] w-full">
      {/* 1. H1 "Report briefing" with muted subline "N results, P pages" and "Copy text" on right */}
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif font-normal text-[34px] text-rose-ink leading-tight">
            Report briefing
          </h1>
          <p className="font-sans text-[15px] text-ink-muted font-num tabular-nums">
            {totalResultsCount} {totalResultsCount === 1 ? "result" : "results"}, {totalPages}{" "}
            {totalPages === 1 ? "page" : "pages"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyBriefing}
          className="h-10 px-3.5 rounded-control border border-rose-line bg-paper hover:bg-rose-tint text-rose text-[15px] font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0"
        >
          {copiedText ? (
            <>
              <Check className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Copy text</span>
            </>
          )}
        </button>
      </header>

      {/* 2. Needs Attention (Garnet panel, only when a critical result exists) */}
      {criticalTest && (
        <section aria-labelledby="needs-attention-heading" className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-[18px] h-[18px] text-garnet" strokeWidth={1.5} />
            <h2
              id="needs-attention-heading"
              className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink leading-tight"
            >
              Needs attention
            </h2>
          </div>

          <div className="rounded-panel bg-garnet text-cream p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-sans font-semibold text-[18px] text-cream">
                {criticalTest.name}
              </h3>
              <span className="font-sans text-[13px] text-cream/80 font-medium font-num tabular-nums">
                Page {criticalTest.pageNumber}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-num font-bold text-[32px] text-cream tabular-nums leading-none">
                {criticalTest.value}
              </span>
              <span className="font-sans text-[16px] text-cream/85">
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

            <p className="font-sans text-[18px] text-cream leading-[1.65]">
              Please contact your doctor soon.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAlertSheetOpen(true)}
                className="h-10 px-4 rounded-control bg-cream text-garnet font-semibold text-[15px] hover:brightness-92 transition-all duration-150 cursor-pointer"
              >
                Let {associateAlert?.associateName || "someone"} know
              </button>

              {criticalSentence && (
                <button
                  type="button"
                  onClick={() => handleReplaySentence(criticalSentence)}
                  className="h-10 px-4 rounded-control bg-cream/15 text-cream border border-cream/30 font-semibold text-[15px] hover:bg-cream/25 transition-all duration-150 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.5} />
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
                className="text-[13px] text-cream/85 hover:text-cream underline ml-auto cursor-pointer"
              >
                How this was checked
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3. Results with Outside list grouped High and Low */}
      <section aria-labelledby="results-heading" className="space-y-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="results-heading"
            className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink leading-tight"
          >
            Results
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[13px] font-semibold bg-rose-tint text-rose border border-rose-line tabular-nums">
            {abnormalTests.length} outside range
          </span>
        </div>

        {abnormalTests.length > 0 ? (
          <div className="bg-rose-tint rounded-panel border border-rose-line overflow-hidden divide-y divide-rose-line">
            {highTests.length > 0 && (
              <div>
                <div className="font-sans font-semibold text-[15px] text-ink px-6 pt-4 pb-1.5">
                  High · <span className="font-num tabular-nums">{highTests.length}</span>
                </div>
                <div className="divide-y divide-rose-line">{highTests.map(renderRow)}</div>
              </div>
            )}

            {lowTests.length > 0 && (
              <div>
                <div className="font-sans font-semibold text-[15px] text-ink px-6 pt-4 pb-1.5">
                  Low · <span className="font-num tabular-nums">{lowTests.length}</span>
                </div>
                <div className="divide-y divide-rose-line">{lowTests.map(renderRow)}</div>
              </div>
            )}

            {otherAbnormalTests.length > 0 && (
              <div>
                <div className="font-sans font-semibold text-[15px] text-ink px-6 pt-4 pb-1.5">
                  Other outside range ·{" "}
                  <span className="font-num tabular-nums">{otherAbnormalTests.length}</span>
                </div>
                <div className="divide-y divide-rose-line">
                  {otherAbnormalTests.map(renderRow)}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-paper rounded-panel border border-line p-6 text-left text-ink-muted text-[16px]">
            All measured results with reference ranges are within the report&apos;s intervals.
          </div>
        )}

        {abnormalTests.some((t) => t.ageSensitive) && (
          <p className="font-sans text-[15px] text-ink-muted pt-1">
            Normal ranges for some tests can differ by age, so your doctor will interpret them for
            your age profile.
          </p>
        )}
      </section>

      {/* 4. Compact Disclosure Panel: ONE bordered panel with 56px rows */}
      <section aria-label="Additional report sections">
        <div className="bg-paper rounded-panel border border-line divide-y divide-line overflow-hidden">
          {/* Row A: Within the report's range */}
          <div>
            <button
              type="button"
              onClick={() => setShowNormalTests(!showNormalTests)}
              className="w-full min-h-[56px] px-6 flex items-center justify-between gap-4 hover:bg-cream/50 transition-all duration-150 cursor-pointer text-left"
              aria-expanded={showNormalTests}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-sans text-[16px] font-semibold text-ink">
                  Within the report&apos;s range
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[13px] font-semibold bg-teal-tint text-teal border border-teal/30 tabular-nums">
                  {normalTests.length}
                </span>
              </div>
              {showNormalTests ? (
                <ChevronUp className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
              )}
            </button>

            {showNormalTests && (
              <div className="border-t border-line bg-paper">
                {normalTests.length > 0 ? (
                  normalTests.map((test) => (
                    <TestResultRow key={test.name} test={test} isWithin={true} />
                  ))
                ) : (
                  <p className="px-6 py-4 text-[15px] text-ink-muted">
                    No tests with normal intervals found in this report.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Row B: No range printed */}
          {noRangeTests.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowNoRangeTests(!showNoRangeTests)}
                className="w-full min-h-[56px] px-6 flex items-center justify-between gap-4 hover:bg-cream/50 transition-all duration-150 cursor-pointer text-left"
                aria-expanded={showNoRangeTests}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-sans text-[16px] font-semibold text-ink">
                    No range printed
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[13px] font-semibold bg-cream text-ink-muted border border-line tabular-nums">
                    {noRangeTests.length}
                  </span>
                </div>
                {showNoRangeTests ? (
                  <ChevronUp className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
                )}
              </button>

              {showNoRangeTests && (
                <div className="border-t border-line bg-paper">
                  {noRangeTests.map((test) => (
                    <TestResultRow key={test.name} test={test} isNoRange={true} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Row C: Not included in this briefing */}
          {displayUnparsedRows.length > 0 && (
            <div id="not-included-section" className="scroll-mt-24">
              <button
                type="button"
                onClick={() => setShowNotIncluded(!showNotIncluded)}
                className="w-full min-h-[56px] px-6 flex items-center justify-between gap-4 hover:bg-cream/50 transition-all duration-150 cursor-pointer text-left"
                aria-expanded={showNotIncluded}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-sans text-[16px] font-semibold text-ink">
                    Not included in this briefing
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[13px] font-semibold bg-cream text-ink-muted border border-line tabular-nums">
                    {displayUnparsedRows.length}
                  </span>
                </div>
                {showNotIncluded ? (
                  <ChevronUp className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
                )}
              </button>

              {showNotIncluded && (
                <div className="border-t border-line p-6 space-y-4 bg-paper">
                  <p className="font-sans text-[15px] text-ink-muted leading-relaxed">
                    These lines could not be matched to a test, so they are not in this briefing.
                    Please check these pages in your original report.
                  </p>

                  <div className="space-y-3 divide-y divide-line/60">
                    {groupedUnparsedPages.map(({ page, rows }) => (
                      <div key={page} className="pt-3 first:pt-0 space-y-1.5">
                        <div className="font-sans text-[15px] font-semibold text-ink font-num tabular-nums">
                          Page {page} · {rows.length} {rows.length === 1 ? "line" : "lines"}
                        </div>
                        <details className="group">
                          <summary className="text-[13px] font-sans font-semibold text-rose hover:underline cursor-pointer select-none">
                            Show the lines
                          </summary>
                          <div className="mt-2 p-3 bg-cream rounded-control border border-line space-y-1 font-mono text-[13px] text-ink overflow-x-auto">
                            {rows.map((r, i) => (
                              <div key={i} className="truncate">
                                {r.rawText}
                              </div>
                            ))}
                          </div>
                        </details>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <TraceSheet
        isOpen={Boolean(traceData)}
        onClose={() => setTraceData(null)}
        data={traceData}
      />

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
