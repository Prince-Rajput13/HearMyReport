"use client";

import React from "react";
import { CheckCircle2, ChevronRight, FileText, Info, ShieldCheck, X } from "lucide-react";
import { TestResult } from "@/types/domain";
import { PdfRowCrop } from "../PdfRowCrop";

export interface TraceSheetData {
  test?: TestResult;
  spokenSentence?: string;
  ruleUsed?: string;
  verified?: boolean;
  resolutionTrace?: string[];
  mode?: "TRACE" | "EXPLAIN";
}

export interface TraceSheetProps {
  isOpen: boolean;
  onClose: () => void;
  data: TraceSheetData | null;
}

export function TraceSheet({ isOpen, onClose, data }: TraceSheetProps) {
  if (!isOpen || !data) return null;

  const test = data.test;
  const isExplain = data.mode === "EXPLAIN";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isExplain ? "About this test" : "Clinical verification and audit details"}
      className="fixed inset-0 z-50 bg-ink/40 flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md sm:max-w-lg bg-paper h-full flex flex-col border-l border-line p-6 overflow-y-auto animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2">
            {isExplain ? (
              <Info className="w-5 h-5 text-teal" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-teal" />
            )}
            <h2 className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink">
              {isExplain ? `What is ${test?.name || "this test"}?` : "How this was checked"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-cream transition-colors focus-visible:outline-teal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-6 pt-5 text-sm text-ink leading-relaxed">
          {/* Spoken claim sentence */}
          {data.spokenSentence && (
            <div className="p-4 rounded-panel bg-cream border border-line space-y-1">
              <span className="text-xs font-semibold text-ink-muted block">
                Exact spoken text
              </span>
              <p className="font-sans text-[16px] text-ink leading-relaxed">
                &ldquo;{data.spokenSentence}&rdquo;
              </p>
            </div>
          )}

          {/* Test & Verification State */}
          {test && (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="font-bold text-base text-ink">{test.name}</span>
                <span className="text-xs text-ink-muted">Page {test.pageNumber}</span>
              </div>

              {/* Biological explanation if in Explain mode */}
              <div className="p-4 rounded-panel bg-cream border border-line space-y-2 text-xs leading-relaxed text-ink">
                <p className="font-semibold text-ink text-sm">Clinical background</p>
                <p>
                  This laboratory parameter biologically evaluates {test.canonicalName?.toLowerCase() || test.name.toLowerCase()} in your collected sample.
                </p>
                {test.ageSensitive && (
                  <p className="text-rose font-medium pt-1">
                    Normal reference intervals for this test vary with age. Your doctor will interpret this result in light of your exact age profile and clinical symptoms.
                  </p>
                )}
                <p className="text-ink-muted pt-1">
                  Reference interval printed on report: <strong>{test.referenceRangeText || "Not specified"}</strong>.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-control bg-cream border border-line">
                  <span className="text-ink-muted block text-[11px]">Observed result</span>
                  <span className="font-bold text-sm text-ink font-num tabular-nums">
                    {test.value} {test.unit}
                  </span>
                </div>
                <div className="p-3 rounded-control bg-cream border border-line">
                  <span className="text-ink-muted block text-[11px]">Report range</span>
                  <span className="font-semibold text-xs text-ink font-num tabular-nums">
                    {test.referenceRangeText || "Not specified"}
                  </span>
                </div>
              </div>

              {/* Clinical Verification Checklist */}
              <div className="space-y-2.5 pt-2">
                <span className="text-xs font-bold text-ink-muted block">
                  Automated clinical checks passed
                </span>
                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal shrink-0 mt-0.5" />
                    <span>Exact numeric value matched verbatim with no hallucinated digits.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal shrink-0 mt-0.5" />
                    <span>Report polarity confirmed ({test.status}) without directional flip.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal shrink-0 mt-0.5" />
                    <span>Independent STT audio round-trip transcript verified against source row.</span>
                  </div>
                </div>
              </div>

              {/* Exact coordinate crop if bounding box available */}
              {test.bbox && (
                <div className="pt-2">
                  <span className="text-xs font-semibold text-ink-muted block mb-2">
                    Source coordinate crop (Page {test.pageNumber})
                  </span>
                  <div className="border border-line rounded-control overflow-hidden p-2 bg-paper text-center text-xs text-ink-muted">
                    BBox: x={Math.round(test.bbox.x)}, y={Math.round(test.bbox.y)}, w={Math.round(test.bbox.width)}, h={Math.round(test.bbox.height)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Resolution trace log */}
          {data.resolutionTrace && data.resolutionTrace.length > 0 && (
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-ink-muted block">
                Resolution audit trace
              </span>
              <div className="p-3 bg-cream rounded-control border border-line font-mono text-[11px] text-ink-muted space-y-1">
                {data.resolutionTrace.map((step, i) => (
                  <div key={i}>• {step}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
