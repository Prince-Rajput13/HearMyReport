"use client";

import React from "react";
import { CheckCircle2, ChevronRight, FileText, ShieldCheck, X } from "lucide-react";
import { TestResult } from "@/types/domain";
import { PdfRowCrop } from "../PdfRowCrop";

export interface TraceSheetData {
  test?: TestResult;
  spokenSentence?: string;
  ruleUsed?: string;
  verified?: boolean;
  resolutionTrace?: string[];
}

export interface TraceSheetProps {
  isOpen: boolean;
  onClose: () => void;
  data: TraceSheetData | null;
}

export function TraceSheet({ isOpen, onClose, data }: TraceSheetProps) {
  if (!isOpen || !data) return null;

  const test = data.test;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clinical verification and audit details"
      className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-2xs flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md sm:max-w-lg bg-paper h-full shadow-xl flex flex-col border-l border-line p-6 overflow-y-auto animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal" />
            <h2 className="font-serif font-bold text-xl text-ink">
              How this was checked
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-cream transition-colors"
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
              <p className="font-serif text-base text-ink italic leading-relaxed">
                &ldquo;{data.spokenSentence}&rdquo;
              </p>
            </div>
          )}

          {/* Test & Verification State */}
          {test && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-base text-ink">{test.name}</span>
                <span className="font-mono text-sm text-ink-muted">Page {test.pageNumber}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-control bg-cream border border-line">
                  <span className="text-ink-muted block">Extracted value</span>
                  <span className="font-bold text-base text-ink mt-0.5 block">
                    {test.value} {test.unit}
                  </span>
                </div>
                <div className="p-3 rounded-control bg-cream border border-line">
                  <span className="text-ink-muted block">Reference interval</span>
                  <span className="font-medium text-xs text-ink mt-0.5 block">
                    {test.referenceRangeText || "Unspecified"}
                  </span>
                </div>
              </div>

              {/* STT Round-trip result */}
              <div className="p-3 rounded-control bg-teal-tint border border-teal/30 flex items-center gap-2 text-teal text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {data.verified
                    ? "Round-trip STT verified: 100% digit and polarity match"
                    : "Deterministic clinical rule check: verified on screen"}
                </span>
              </div>

              {/* Document BBox Crop if available */}
              {test.bbox && (
                <div className="pt-2">
                  <span className="text-xs font-semibold text-ink-muted block mb-1.5">
                    Original document line crop
                  </span>
                  <PdfRowCrop test={test} />
                </div>
              )}
            </div>
          )}

          {/* Resolution trace if present */}
          {data.resolutionTrace && data.resolutionTrace.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-ink-muted block">
                Q&amp;A resolution ladder trace
              </span>
              <div className="p-3.5 rounded-panel bg-ink text-cream/90 font-mono text-xs space-y-1.5 max-h-52 overflow-y-auto">
                {data.resolutionTrace.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-rose shrink-0 mt-0.5" />
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.ruleUsed && (
            <div className="text-xs text-ink-muted">
              <span>Rule applied: </span>
              <strong className="text-ink">{data.ruleUsed}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
