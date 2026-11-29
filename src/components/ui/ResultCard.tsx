"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, FileText, Info, RotateCcw, ShieldCheck } from "lucide-react";
import { BriefingSentence, TestResult } from "@/types/domain";
import { RangeBar } from "./RangeBar";
import { StatusPill } from "./StatusPill";

export interface ResultCardProps {
  test: TestResult;
  sentences?: BriefingSentence[];
  currentSentenceId?: string;
  onReplaySentence?: (sentence: BriefingSentence) => void;
  onOpenTrace?: (sentence: BriefingSentence, test: TestResult) => void;
}

export function formatMedicalUnit(unit: string): string {
  if (!unit) return "";
  return unit
    .replace(/\buIU\/m[Ll]\b/g, "µIU/mL")
    .replace(/\bug\/d[Ll]\b/g, "µg/dL")
    .replace(/\bumol\/[Ll]\b/g, "µmol/L")
    .replace(/\b10\^3\/u[Ll]\b/g, "10³/µL")
    .replace(/\b10\^6\/u[Ll]\b/g, "10⁶/µL");
}

export function ResultCard({
  test,
  sentences = [],
  currentSentenceId,
  onReplaySentence,
  onOpenTrace,
}: ResultCardProps) {
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const formattedUnit = formatMedicalUnit(test.unit);

  const rangeLow = test.parsedRange?.low ?? (typeof test.referenceRangeText === "string" ? undefined : undefined);
  const rangeHigh = test.parsedRange?.high;
  const rangeLimit = test.parsedRange?.limit;
  const rangeKind = test.parsedRange?.kind;

  return (
    <article
      className="bg-paper rounded-panel border border-line p-5 sm:p-6 space-y-4 transition-colors"
      aria-label={`Test result for ${test.name}`}
    >
      {/* Top Header: Test Name, Page Reference & Status */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h3 className="font-sans font-semibold text-[18px] text-ink">
            {test.name}
          </h3>
          <span className="text-xs text-ink-muted">
            Page {test.pageNumber}
          </span>
        </div>

        <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
      </div>

      {/* Large Observed Value */}
      <div className="flex items-baseline gap-2">
        <span className="font-sans font-bold text-3xl text-ink">
          {test.value}
        </span>
        {formattedUnit && (
          <span className="font-sans text-sm text-ink-muted">
            {formattedUnit}
          </span>
        )}
      </div>

      {/* Accessible Clinical Range Bar */}
      <RangeBar
        value={test.value}
        low={rangeLow}
        high={rangeHigh}
        limit={rangeLimit}
        kind={rangeKind}
        unit={formattedUnit}
        label={test.name}
      />

      {/* Spoken Briefing Sentences attached to this test */}
      {sentences.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-line/60">
          {sentences.map((sent) => {
            const isSpeaking = currentSentenceId === sent.id;
            return (
              <div
                key={sent.id}
                className={`p-3 rounded-control transition-all flex items-start justify-between gap-3 ${
                  isSpeaking
                    ? "bg-paper border-l-4 border-rose pl-3"
                    : "bg-cream/60 hover:bg-cream"
                }`}
              >
                <div className="space-y-1 flex-1">
                  <p className="font-sans text-[16px] text-ink leading-relaxed">
                    &ldquo;{sent.text}&rdquo;
                  </p>

                  <div className="flex items-center gap-3 text-xs text-ink-muted pt-0.5">
                    {sent.verified && (
                      <span className="inline-flex items-center gap-1 text-teal font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Audio checked
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenTrace?.(sent, test)}
                      className="inline-flex items-center gap-1 hover:text-ink text-ink-muted underline underline-offset-2"
                      title="Inspect clinical rule and verification details"
                    >
                      <Info className="w-3 h-3" />
                      <span>How this was checked</span>
                    </button>
                  </div>
                </div>

                {onReplaySentence && (
                  <button
                    type="button"
                    onClick={() => onReplaySentence(sent)}
                    title="Hear this sentence again"
                    className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-line/40 transition-colors shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsed "What is {test}?" Disclosure */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setDisclosureOpen(!disclosureOpen)}
          className="text-xs font-semibold text-teal hover:underline flex items-center gap-1 focus-visible:outline-teal"
        >
          <span>What is {test.name}?</span>
          {disclosureOpen ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {disclosureOpen && (
          <div className="mt-2 p-3.5 rounded-control bg-cream border border-line text-xs text-ink-muted leading-relaxed animate-in fade-in duration-150">
            <p>
              This diagnostic investigation biologically measures {test.canonicalName.toLowerCase()} in your laboratory sample. Your doctor will interpret this observed value in the full context of your clinical symptoms, physical examination, and medical history.
            </p>
            {test.ageSensitive && (
              <p className="mt-1.5 text-rose font-medium">
                Note: Diagnostic reference intervals for this test can differ by age.
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
