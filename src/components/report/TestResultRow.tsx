"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Info,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  getHeadlineRangeDisplay,
  getMatchedBandDescription,
} from "@/lib/pdf/parse-ranges";
import { BriefingSentence, TestResult } from "@/types/domain";
import { formatMedicalUnit } from "../ui/ResultCard";
import { RangeBar } from "../ui/RangeBar";

export interface TestResultRowProps {
  test: TestResult;
  isWithin?: boolean;
  isNoRange?: boolean;
  matchingSentence?: BriefingSentence;
  onHearAgain?: () => void;
  onWhatIs?: () => void;
  onHowChecked?: () => void;
}

export function TestResultRow({
  test,
  isWithin = false,
  isNoRange = false,
  matchingSentence,
  onHearAgain,
  onWhatIs,
  onHowChecked,
}: TestResultRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [showWhatWasSaid, setShowWhatWasSaid] = useState(false);
  const [showAllBands, setShowAllBands] = useState(false);

  const formattedUnit = formatMedicalUnit(test.unit);
  const isCritical = test.deviationLevel === "CRITICAL";

  // Within or No-range compact disclosure row
  if (isWithin || isNoRange) {
    return (
      <div className="py-4 px-6 border-b border-line/60 last:border-b-0 flex items-center justify-between gap-4 hover:bg-cream/40 transition-colors duration-150">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${isWithin ? "bg-teal" : "bg-grey"}`}
            aria-hidden="true"
          />
          <span className="font-sans text-[16px] font-medium text-ink truncate" title={test.name}>
            {test.name}
          </span>
          {test.method && (
            <span className="font-sans text-[13px] text-ink-muted hidden sm:inline truncate">
              ({test.method})
            </span>
          )}
          <span className="font-sans text-[13px] text-ink-muted shrink-0 font-num tabular-nums">
            p. {test.pageNumber}
          </span>
        </div>

        <div className="font-num text-[16px] font-semibold text-ink tabular-nums shrink-0">
          {test.value}
          {formattedUnit ? ` ${formattedUnit}` : ""}
        </div>
      </div>
    );
  }

  const headlineRange = getHeadlineRangeDisplay(test.parsedRange, test.referenceRangeText);
  const matchedBand = getMatchedBandDescription(test.value, test.parsedRange);

  return (
    <div className="border-b border-rose-line last:border-b-0 transition-colors duration-150 hover:bg-paper/40">
      <div className="py-4 px-6 space-y-2">
        {/* Line 1: Test name (16/600) + Expand chevron on right */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-sans text-[16px] font-semibold text-ink truncate" title={test.name}>
              {test.name}
            </h3>
            {test.method && (
              <span className="font-sans text-[13px] text-ink-muted hidden sm:inline truncate">
                ({test.method})
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Collapse" : "Expand"} details for ${test.name}`}
            className="w-8 h-8 rounded-control flex items-center justify-center text-ink-muted hover:text-rose-ink hover:bg-rose-line/30 transition-all duration-150 cursor-pointer shrink-0"
          >
            {expanded ? (
              <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
            ) : (
              <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Line 2: Value in rose + arrow + unit + range + page + shortened 200px range bar */}
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-baseline gap-2 flex-wrap min-w-0">
            <div className="flex items-baseline gap-1">
              <span
                className={`font-num text-[20px] font-bold tabular-nums ${
                  isCritical ? "text-garnet" : "text-rose"
                }`}
              >
                {test.value}
              </span>

              {test.status === "HIGH" ? (
                <span
                  aria-label="above the report's range"
                  title="above the report's range"
                  className="font-sans font-semibold text-rose text-[16px] leading-none"
                >
                  ↑
                </span>
              ) : test.status === "LOW" ? (
                <span
                  aria-label="below the report's range"
                  title="below the report's range"
                  className="font-sans font-semibold text-rose text-[16px] leading-none"
                >
                  ↓
                </span>
              ) : null}
            </div>

            {formattedUnit && (
              <span className="font-sans text-[15px] text-ink-muted">{formattedUnit}</span>
            )}

            <span className="font-sans text-[13px] text-ink-muted" aria-hidden="true">
              ·
            </span>

            <span className="font-sans text-[15px] text-ink-muted font-num tabular-nums">
              {matchedBand ? (
                <span>{matchedBand}</span>
              ) : headlineRange ? (
                <span>Range {headlineRange}</span>
              ) : (
                <span>Range not listed</span>
              )}
            </span>

            <span className="font-sans text-[13px] text-ink-muted" aria-hidden="true">
              ·
            </span>

            <span className="font-sans text-[13px] text-ink-muted font-num tabular-nums">
              p. {test.pageNumber}
            </span>
          </div>

          <div className="w-full sm:w-[200px] shrink-0 sm:ml-auto">
            <RangeBar
              value={test.value}
              low={test.parsedRange?.low}
              high={test.parsedRange?.high}
              limit={test.parsedRange?.limit}
              kind={test.parsedRange?.kind}
              unit={formattedUnit}
              label={test.name}
            />
          </div>
        </div>

        {/* Expanded actions area */}
        {expanded && (
          <div className="pt-3 border-t border-rose-line/60 space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-[15px] font-sans text-ink-muted">
              {onHearAgain && (
                <button
                  type="button"
                  onClick={onHearAgain}
                  className="inline-flex items-center gap-1.5 text-teal hover:underline font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.5} />
                  <span>Hear again</span>
                </button>
              )}

              {onWhatIs && (
                <button
                  type="button"
                  onClick={onWhatIs}
                  className="inline-flex items-center gap-1.5 text-rose hover:underline font-semibold cursor-pointer"
                >
                  <Info className="w-[18px] h-[18px]" strokeWidth={1.5} />
                  <span>What is {test.canonicalName || test.name}?</span>
                </button>
              )}

              {matchingSentence && (
                <button
                  type="button"
                  onClick={() => setShowWhatWasSaid(!showWhatWasSaid)}
                  className="inline-flex items-center gap-1.5 text-rose hover:underline font-semibold cursor-pointer"
                >
                  <FileText className="w-[18px] h-[18px]" strokeWidth={1.5} />
                  <span>Fact line</span>
                </button>
              )}

              {onHowChecked && (
                <button
                  type="button"
                  onClick={onHowChecked}
                  className="inline-flex items-center gap-1.5 text-rose hover:underline font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={1.5} />
                  <span>How this was checked</span>
                </button>
              )}

              {test.parsedRange?.allBands && test.parsedRange.allBands.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllBands(!showAllBands)}
                  className="inline-flex items-center gap-1 text-[13px] text-rose hover:underline font-semibold cursor-pointer"
                >
                  <span>{showAllBands ? "Hide bands" : "All report bands"}</span>
                </button>
              )}

              {matchingSentence?.verified && (
                <span className="inline-flex items-center gap-1 text-[13px] text-teal font-medium ml-auto">
                  <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={1.5} />
                  <span>Verified</span>
                </span>
              )}
            </div>

            {showWhatWasSaid && matchingSentence && (
              <div className="p-3 rounded-control bg-paper border border-rose-line/60 text-[15px] text-ink font-sans leading-relaxed">
                {matchingSentence.text}
              </div>
            )}

            {showAllBands && test.parsedRange?.allBands && (
              <div className="p-3 rounded-control bg-paper border border-rose-line/60 space-y-1.5 text-[13px]">
                <p className="font-semibold text-ink">All printed report intervals:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                  {test.parsedRange.allBands.map((b, i) => (
                    <div key={i} className="flex items-baseline justify-between gap-2 text-ink-muted">
                      <span className="font-medium text-ink">{b.label}:</span>
                      <span className="font-num tabular-nums">{b.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
