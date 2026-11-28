"use client";

import { TestResult } from "@/types/domain";
import { CheckCircle2, FileText, ZoomIn } from "lucide-react";
import React, { useState } from "react";

interface PdfRowCropProps {
  test: TestResult;
}

export function PdfRowCrop({ test }: PdfRowCropProps) {
  const [zoomed, setZoomed] = useState(false);
  const bbox = test.bbox;

  return (
    <div className="bg-cream border border-line rounded-panel p-4 transition-all">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <FileText className="w-3.5 h-3.5 text-teal" />
          <span>Page {test.pageNumber} provenance</span>
          {bbox && (
            <span className="font-mono text-xs text-ink-muted">
              [y: {Math.round(bbox.y)}, w: {Math.round(bbox.width)}]
            </span>
          )}
        </div>
        <button
          onClick={() => setZoomed(!zoomed)}
          className="inline-flex items-center gap-1 text-xs text-teal font-medium hover:underline cursor-pointer"
        >
          <ZoomIn className="w-3 h-3" />
          <span>{zoomed ? "Collapse" : "Inspect crop"}</span>
        </button>
      </div>

      {/* Simulated Document Row Crop Box */}
      <div
        className={`bg-paper border rounded-control p-3 font-mono text-xs transition-all ${
          zoomed ? "border-teal bg-teal-tint/20" : "border-line"
        }`}
      >
        <div className="flex items-center justify-between text-ink pb-1 border-b border-line">
          <span className="font-bold text-sm font-sans">{test.name}</span>
          <span className="font-bold text-sm text-rose">
            {test.value} <span className="text-xs font-normal text-ink-muted">{test.unit}</span>
          </span>
        </div>

        <div className="flex items-center justify-between pt-1.5 text-xs text-ink-muted">
          <span>
            Ref Range: <strong>{test.referenceRangeText || "Unspecified"}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-teal font-sans font-medium">
            <CheckCircle2 className="w-3 h-3" />
            Verified digital text
          </span>
        </div>
      </div>
    </div>
  );
}
