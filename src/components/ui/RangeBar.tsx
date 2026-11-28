"use client";

import React from "react";

export interface RangeBarProps {
  value: number | string;
  low?: number | null;
  high?: number | null;
  limit?: number | null;
  kind?: string;
  unit?: string;
  label?: string;
}

/**
 * RangeBar:
 * A thin track with the reference range as a teal-tint band
 * and a rose marker at the observed value.
 * Corrected math prevents collapse on one-sided ranges.
 * role="img" with descriptive aria-label.
 */
export function RangeBar({
  value,
  low,
  high,
  limit,
  kind,
  unit = "",
  label,
}: RangeBarProps) {
  const numVal = typeof value === "number" ? value : parseFloat(String(value));
  const isValNumeric = !isNaN(numVal) && isFinite(numVal);

  // Normalize low and high bounds from two-sided or one-sided limits
  let effectiveLow: number | undefined =
    low !== null && low !== undefined ? low : undefined;
  let effectiveHigh: number | undefined =
    high !== null && high !== undefined ? high : undefined;

  if (limit !== null && limit !== undefined) {
    if (kind === "LESS_THAN") {
      effectiveHigh = limit;
      effectiveLow = undefined;
    } else if (kind === "GREATER_THAN") {
      effectiveLow = limit;
      effectiveHigh = undefined;
    }
  }

  // Hide the bar when there is no numeric range or value is not numeric
  if (!isValNumeric || (effectiveLow === undefined && effectiveHigh === undefined)) {
    return null;
  }

  // Exact formula specified in design requirements
  const pts = [numVal, effectiveLow, effectiveHigh].filter(
    (n): n is number => n !== undefined && !isNaN(n)
  );
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const pad = (max - min) * 0.25 || Math.abs(max) * 0.1 || 1;
  const d0 = min - pad;
  const d1 = max + pad;
  const pct = (v: number) => ((v - d0) / (d1 - d0)) * 100;

  // Clamp helper for visual track layout [0, 100]
  const clamp = (val: number) => Math.max(0, Math.min(100, val));

  const bandLeft = effectiveLow === undefined ? 0 : clamp(pct(effectiveLow));
  const bandRight = effectiveHigh === undefined ? 100 : clamp(pct(effectiveHigh));
  const bandWidth = Math.max(0, bandRight - bandLeft);
  const markerLeft = clamp(pct(numVal));

  let relation = "within";
  if (effectiveLow !== undefined && numVal < effectiveLow) relation = "below";
  if (effectiveHigh !== undefined && numVal > effectiveHigh) relation = "above";

  const rangeDesc =
    effectiveLow !== undefined && effectiveHigh !== undefined
      ? `${effectiveLow} to ${effectiveHigh}`
      : effectiveHigh !== undefined
      ? `under ${effectiveHigh}`
      : `over ${effectiveLow}`;

  const ariaDescription = `${label ? `${label}: ` : ""}${numVal} ${unit}, ${relation} the report's range of ${rangeDesc}`;

  return (
    <div
      role="img"
      aria-label={ariaDescription}
      className="w-full my-1.5 focus-visible:outline-teal"
    >
      {/* Visual track: thin bar */}
      <div className="relative w-full h-2 bg-line/60 rounded-control overflow-hidden">
        {/* Reference Range Band in teal-tint */}
        {bandWidth > 0 && (
          <div
            className="absolute top-0 bottom-0 bg-teal-tint border-x border-teal/40"
            style={{
              left: `${bandLeft}%`,
              width: `${bandWidth}%`,
            }}
          />
        )}

        {/* Observed Value Marker in Rose */}
        <div
          className="absolute top-0 bottom-0 w-2 -ml-1 bg-rose rounded-full ring-1 ring-cream z-10 transition-all"
          style={{ left: `${markerLeft}%` }}
        />
      </div>
    </div>
  );
}
