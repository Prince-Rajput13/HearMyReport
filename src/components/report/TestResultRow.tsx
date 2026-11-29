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
import { StatusPill } from "../ui/StatusPill";

export interface TestResultRowProps {
  test: TestResult;
  isSpeaking?: boolean;
  isWithin?: boolean;
  matchingSentence?: BriefingSentence;
  onHearAgain?: () => void;
  onWhatIs?: () => void;
  onHowChecked?: () => void;
}

export function TestResultRow({
  test,
  isSpeaking = false,
  isWithin = false,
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

  // Within row: one line
  if (isWithin) {
    return (
      <div className="py-3 px-5 border-b border-line/60 last:border-b-0 flex items-center justify-between gap-4 hover:bg-cream/40 transition-colors">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-teal shrink-0" aria-hidden="true" />
          <span className="font-sans text-[16px] font-medium text-ink truncate" title={test.name}>
            {test.name}
          </span>
          <span className="font-sans text-[14px] text-ink-muted shrink-0">
            p. {test.pageNumber}
          </span>
        </div>

        <div className="font-num text-[16px] font-bold text-ink tabular-nums shrink-0">
          {test.value}{formattedUnit ? ` ${formattedUnit}` : ""}
        </div>
      </div>
    );
  }

  // Outside row: two lines with range bar & expandable actions
  const headlineRange = getHeadlineRangeDisplay(test.parsedRange, test.referenceRangeText);
  const matchedBand = getMatchedBandDescription(test.value, test.parsedRange);

  return (
    <div
      className={`border-b border-line last:border-b-0 transition-colors ${
        isSpeaking ? "bg-teal-tint" : "bg-transparent hover:bg-paper/40"
      }`}
    >
      <div className="py-4 px-5 space-y-2">
        {/* Line 1: Clean test name (18, 700) and status pill */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-sans text-[18px] font-bold text-ink truncate" title={test.name}>
              {test.name}
            </h3>
            {test.method && (
              <span className="font-sans text-[14px] text-ink-muted hidden sm:inline truncate">
                ({test.method})
              </span>
            )}
          </div>

          <div className="shrink-0">
            <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
          </div>
        </div>

        {/* Line 2: Value in rose (22, 700), unit (16), range (16), page (14), chevron */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-2 flex-wrap min-w-0">
            <span
              className={`font-num text-[22px] font-bold tabular-nums ${
                isCritical ? "text-garnet" : "text-rose"
              }`}
            >
              {test.value}
            </span>

            {formattedUnit && (
              <span className="font-sans text-[16px] text-ink-muted">
                {formattedUnit}
              </span>
            )}

            <span className="font-sans text-[14px] text-ink-muted">·</span>

            <span className="font-sans text-[16px] text-ink-muted">
              {matchedBand ? (
                <span>{matchedBand}</span>
              ) : headlineRange ? (
                <span>Report range {headlineRange}</span>
              ) : (
                <span>Range not listed</span>
              )}
            </span>

            <span className="font-sans text-[14px] text-ink-muted">·</span>

            <span className="font-sans text-[14px] text-ink-muted">
              p. {test.pageNumber}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Collapse" : "Expand"} actions for ${test.name}`}
            className="p-1 rounded-control text-ink-muted hover:text-ink hover:bg-line/40 transition-colors cursor-pointer focus-visible:outline-teal"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Thin full-width range bar */}
        <div className="w-full pt-0.5">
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

        {/* Expanded actions area */}
        {expanded && (
          <div className="pt-3 border-t border-line/60 space-y-3 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center gap-4 text-[14px] font-sans text-ink-muted">
              {onHearAgain && (
                <button
                  type="button"
                  onClick={onHearAgain}
                  className="inline-flex items-center gap-1.5 hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Hear again</span>
                </button>
              )}

              {onWhatIs && (
                <button
                  type="button"
                  onClick={onWhatIs}
                  className="inline-flex items-center gap-1.5 hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>What is {test.canonicalName || test.name}?</span>
                </button>
              )}

              {matchingSentence && (
                <button
                  type="button"
                  onClick={() => setShowWhatWasSaid(!showWhatWasSaid)}
                  className="inline-flex items-center gap-1.5 hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>What was said</span>
                </button>
              )}

              {onHowChecked && (
                <button
                  type="button"
                  onClick={onHowChecked}
                  className="inline-flex items-center gap-1.5 hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>How this was checked</span>
                </button>
              )}

              {test.parsedRange?.allBands && test.parsedRange.allBands.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllBands(!showAllBands)}
                  className="inline-flex items-center gap-1 text-[13px] text-teal hover:underline font-medium cursor-pointer focus-visible:outline-teal"
                >
                  <span>{showAllBands ? "Hide bands" : "All report bands"}</span>
                </button>
              )}

              {matchingSentence?.verified && (
                <span className="inline-flex items-center gap-1 text-[12px] text-teal font-medium ml-auto">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Audio checked ✓</span>
                </span>
              )}
            </div>

            {/* "What was said" text snippet */}
            {showWhatWasSaid && matchingSentence && (
              <div className="p-3 rounded-control bg-cream border border-line text-[14px] text-ink font-serif leading-relaxed">
                &ldquo;{matchingSentence.text}&rdquo;
              </div>
            )}

            {/* "All bands" list disclosure */}
            {showAllBands && test.parsedRange?.allBands && (
              <div className="p-3 rounded-control bg-cream border border-line space-y-1.5 text-[13px]">
                <p className="font-semibold text-ink text-[12px]">All printed report intervals:</p>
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
