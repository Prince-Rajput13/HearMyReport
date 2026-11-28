"use client";

import React from "react";
import { AlertCircle, ArrowDown, ArrowUp, Check, HelpCircle } from "lucide-react";
import { DeviationLevel, TestStatus } from "@/types/domain";

export interface StatusPillProps {
  status: TestStatus;
  deviationLevel?: DeviationLevel | null;
  className?: string;
}

export function StatusPill({ status, deviationLevel, className = "" }: StatusPillProps) {
  // If flagged as CRITICAL alert
  if (deviationLevel === "CRITICAL") {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-semibold bg-garnet text-cream border border-garnet ${className}`}
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Needs attention</span>
      </span>
    );
  }

  if (status === "HIGH") {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-semibold bg-rose-tint text-rose border border-rose/30 ${className}`}
      >
        <span>High</span>
        <ArrowUp className="w-3.5 h-3.5 shrink-0" />
      </span>
    );
  }

  if (status === "LOW") {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-semibold bg-rose-tint text-rose border border-rose/30 ${className}`}
      >
        <span>Low</span>
        <ArrowDown className="w-3.5 h-3.5 shrink-0" />
      </span>
    );
  }

  if (status === "NORMAL") {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-semibold bg-teal-tint text-teal border border-teal/30 ${className}`}
      >
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>In range</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-semibold bg-paper text-ink-muted border border-line ${className}`}
    >
      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
      <span>No range listed</span>
    </span>
  );
}
