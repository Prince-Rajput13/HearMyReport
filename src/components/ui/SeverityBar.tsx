"use client";

import React from "react";

export interface SeverityBarProps {
  total: number;
  inRange: number;
  outsideRange: number;
  needsAttention: number;
  className?: string;
}

export function SeverityBar({
  total,
  inRange,
  outsideRange,
  needsAttention,
  className = "",
}: SeverityBarProps) {
  if (total <= 0) return null;

  const inRangePct = (inRange / total) * 100;
  const outsidePct = (outsideRange / total) * 100;
  const attentionPct = (needsAttention / total) * 100;

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Proportional multi-segment bar */}
      <div
        role="progressbar"
        aria-label={`${total} tests: ${inRange} in range, ${outsideRange} outside range, ${needsAttention} needs attention`}
        className="w-full h-2.5 bg-line/60 rounded-control overflow-hidden flex"
      >
        {inRange > 0 && (
          <div
            style={{ width: `${inRangePct}%` }}
            className="h-full bg-teal transition-all duration-300"
            title={`${inRange} in range`}
          />
        )}
        {outsideRange > 0 && (
          <div
            style={{ width: `${outsidePct}%` }}
            className="h-full bg-rose transition-all duration-300"
            title={`${outsideRange} outside range`}
          />
        )}
        {needsAttention > 0 && (
          <div
            style={{ width: `${attentionPct}%` }}
            className="h-full bg-garnet transition-all duration-300"
            title={`${needsAttention} needs attention`}
          />
        )}
      </div>

      {/* Narrative counts */}
      <div className="text-xs text-ink-muted leading-relaxed">
        <span className="font-bold text-ink">{total} tests</span>
        <span>: </span>
        <span className="font-semibold text-teal">{inRange} in range</span>
        <span>, </span>
        <span className="font-semibold text-rose">{outsideRange} outside</span>
        {needsAttention > 0 && (
          <>
            <span>, </span>
            <span className="font-bold text-garnet">{needsAttention} needs attention</span>
          </>
        )}
      </div>
    </div>
  );
}
