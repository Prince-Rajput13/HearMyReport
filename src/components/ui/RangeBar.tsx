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
 * A track with the report's reference range as a teal-tint band
 * and a rose marker at the observed value.
 * For one-sided ranges the band runs to the track's edge.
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
  const isNumeric = !isNaN(numVal) && isFinite(numVal);

  if (!isNumeric) {
    return (
      <div
        role="img"
        aria-label={`${label || "Test"}: ${value} ${unit} (qualitative result, no reference track)`}
        className="w-full text-xs text-ink-muted italic py-1"
      >
        Qualitative reading: {value} {unit}
      </div>
    );
  }

  // Determine coordinate min, max, bandStart, bandEnd
  let minAxis = 0;
  let maxAxis = 100;
  let bandStartPct = 20;
  let bandEndPct = 80;
  let markerPct = 50;
  let ariaDescription = "";

  if (low !== undefined && low !== null && high !== undefined && high !== null && high > low) {
    const span = high - low;
    minAxis = Math.max(0, low - span * 0.6);
    maxAxis = high + span * 0.6;
    const totalSpan = maxAxis - minAxis || 1;

    bandStartPct = Math.max(0, Math.min(100, ((low - minAxis) / totalSpan) * 100));
    bandEndPct = Math.max(0, Math.min(100, ((high - minAxis) / totalSpan) * 100));
    markerPct = Math.max(2, Math.min(98, ((numVal - minAxis) / totalSpan) * 100));

    const statusRelation =
      numVal < low ? "below" : numVal > high ? "above" : "within";
    ariaDescription = `${numVal} ${unit}, ${statusRelation} the report's range of ${low} to ${high}`;
  } else if (limit !== undefined && limit !== null) {
    if (kind === "LESS_THAN") {
      minAxis = 0;
      maxAxis = Math.max(limit * 1.6, numVal * 1.2);
      const totalSpan = maxAxis - minAxis || 1;
      bandStartPct = 0;
      bandEndPct = Math.max(0, Math.min(100, (limit / totalSpan) * 100));
      markerPct = Math.max(2, Math.min(98, (numVal / totalSpan) * 100));
      const relation = numVal <= limit ? "within" : "above";
      ariaDescription = `${numVal} ${unit}, ${relation} the report's range of less than ${limit}`;
    } else {
      // GREATER_THAN
      minAxis = Math.max(0, limit * 0.4);
      maxAxis = Math.max(limit * 2.0, numVal * 1.3);
      const totalSpan = maxAxis - minAxis || 1;
      bandStartPct = Math.max(0, Math.min(100, ((limit - minAxis) / totalSpan) * 100));
      bandEndPct = 100;
      markerPct = Math.max(2, Math.min(98, ((numVal - minAxis) / totalSpan) * 100));
      const relation = numVal >= limit ? "within" : "below";
      ariaDescription = `${numVal} ${unit}, ${relation} the report's range of greater than ${limit}`;
    }
  } else {
    // Unspecified range: center marker on neutral bar
    markerPct = 50;
    bandStartPct = 0;
    bandEndPct = 0;
    ariaDescription = `${numVal} ${unit}, no reference range listed`;
  }

  const bandWidthPct = Math.max(0, bandEndPct - bandStartPct);

  return (
    <div
      role="img"
      aria-label={ariaDescription}
      className="w-full my-2.5 focus-visible:outline-teal"
    >
      {/* Visual track */}
      <div className="relative w-full h-2.5 bg-line/60 rounded-control overflow-hidden">
        {/* Reference Range Band in teal-tint */}
        {bandWidthPct > 0 && (
          <div
            className="absolute top-0 bottom-0 bg-teal-tint border-x border-teal/30"
            style={{
              left: `${bandStartPct}%`,
              width: `${bandWidthPct}%`,
            }}
          />
        )}

        {/* Observed Value Marker in Rose */}
        <div
          className="absolute top-0 bottom-0 w-2.5 -ml-1.25 bg-rose rounded-full ring-2 ring-cream z-10 transition-all"
          style={{ left: `${markerPct}%` }}
        />
      </div>

      {/* Axis labels under the bar */}
      <div className="flex items-center justify-between mt-1 text-[11px] font-sans text-ink-muted">
        <span>
          {low !== undefined && low !== null ? low : limit !== undefined && limit !== null ? (kind === "LESS_THAN" ? "0" : limit) : ""}
        </span>
        <span className="text-center font-medium text-ink">
          {numVal} {unit}
        </span>
        <span>
          {high !== undefined && high !== null ? high : limit !== undefined && limit !== null && kind === "LESS_THAN" ? limit : ""}
        </span>
      </div>
    </div>
  );
}
