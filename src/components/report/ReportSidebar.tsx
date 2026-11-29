"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Send } from "lucide-react";
import Link from "next/link";
import { useReportStore } from "@/store/useReportStore";
import { computePartitionCounts, TestResult } from "@/types/domain";
import { getHeadlineRangeDisplay } from "@/lib/pdf/parse-ranges";
import { RangeBar } from "../ui/RangeBar";
import { StatusPill } from "../ui/StatusPill";
import { formatMedicalUnit } from "../ui/ResultCard";
import { AlertSheet } from "../ui/AlertSheet";

export function ReportSidebar() {
  const {
    tests,
    unparsedRows,
    scannedPages,
    reportLabel,
    associateAlert,
  } = useReportStore();

  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [selectedCriticalTest, setSelectedCriticalTest] = useState<TestResult | null>(null);

  if (tests.length === 0) return null;

  const totalPages = Math.max(
    ...tests.map((t) => t.pageNumber),
    ...scannedPages,
    ...unparsedRows.map((r) => r.pageNumber),
    1
  );

  const partition = computePartitionCounts(tests);
  const inRangeCount = partition.inRange;
  const outsideCount = partition.high + partition.low + partition.conflict + partition.qualitativeDiffers;
  const noRangeCount = partition.noRangePrinted;
  const pendingCount = partition.pending;
  const couldntReadCount = unparsedRows.length + scannedPages.length;

  // Strict sum N: exactly equals total processed items
  const totalResultsRead = inRangeCount + outsideCount + noRangeCount + pendingCount + couldntReadCount;

  // Non-zero legend entries that sum exactly to totalResultsRead
  const legendEntries = [
    { label: "in range", count: inRangeCount, color: "bg-teal", dotColor: "bg-teal" },
    { label: "outside", count: outsideCount, color: "bg-rose", dotColor: "bg-rose" },
    { label: "no range printed", count: noRangeCount, color: "bg-line", dotColor: "bg-ink-muted/40" },
    { label: "pending", count: pendingCount, color: "bg-ink-muted/50", dotColor: "bg-ink-muted/50" },
    { label: "couldn't read", count: couldntReadCount, color: "bg-garnet", dotColor: "bg-garnet" },
  ].filter((entry) => entry.count > 0);

  // Priority sorting: CRITICAL -> MARKED -> MODERATE -> MILD -> others
  const priorityOrder: Record<string, number> = {
    CRITICAL: 1,
    MARKED: 2,
    MODERATE: 3,
    MILD: 4,
    NONE: 5,
  };

  const top5Issues = [...tests]
    .filter((t) => t.status === "HIGH" || t.status === "LOW" || t.status === "CONFLICT" || t.deviationLevel === "CRITICAL")
    .sort((a, b) => {
      const orderA = a.deviationLevel ? priorityOrder[a.deviationLevel] ?? 99 : 99;
      const orderB = b.deviationLevel ? priorityOrder[b.deviationLevel] ?? 99 : 99;
      return orderA - orderB;
    })
    .slice(0, 5);

  const handleOpenAlert = (test: TestResult) => {
    setSelectedCriticalTest(test);
    setAlertSheetOpen(true);
  };

  return (
    <div className="space-y-6 w-full">
      {/* 1. Counts Card: Exactly "N results read" with stacked bar & strictly summing legend */}
      <section
        aria-label="Report results summary"
        className="bg-paper rounded-panel border border-line p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="font-sans text-[14px] text-ink-muted">Lab report</p>
          <h2
            className="font-sans font-bold text-[18px] text-ink truncate"
            title={reportLabel || undefined}
          >
            {reportLabel || "Medical Lab Report"}
          </h2>
          <div className="flex items-center gap-2 font-sans text-[14px] text-ink-muted">
            <span className="font-num tabular-nums">{totalPages}</span> pages
            <span>•</span>
            <span className="font-num font-bold text-ink tabular-nums">{totalResultsRead} results read</span>
          </div>
        </div>

        {/* Stacked Proportional Bar */}
        <div className="space-y-2 pt-1">
          <div
            className="w-full h-2.5 rounded-full bg-cream border border-line/60 flex overflow-hidden"
            role="progressbar"
            aria-label={`${totalResultsRead} results read distribution`}
          >
            {legendEntries.map((entry) => {
              const pct = totalResultsRead > 0 ? (entry.count / totalResultsRead) * 100 : 0;
              return (
                <div
                  key={entry.label}
                  style={{ width: `${pct}%` }}
                  className={`${entry.color} transition-all`}
                  title={`${entry.count} ${entry.label}`}
                />
              );
            })}
          </div>

          {/* Legend with only non-zero categories that sum exactly to N */}
          <div className="flex items-center justify-between font-sans text-[14px] text-ink-muted pt-1 flex-wrap gap-x-3 gap-y-1.5">
            {legendEntries.map((entry) => (
              <span key={entry.label} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${entry.dotColor} shrink-0`} aria-hidden="true" />
                <strong className="font-num font-bold text-ink tabular-nums">{entry.count}</strong>
                <span>{entry.label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Couldn't read summary if any */}
        {(unparsedRows.length > 0 || scannedPages.length > 0) && (
          <div className="pt-3 border-t border-line font-sans text-[13px] space-y-1.5 text-ink-muted">
            <p className="font-semibold text-ink">Couldn&apos;t read digitally:</p>
            {unparsedRows.map((r, i) => (
              <p key={i} className="flex items-center gap-1.5 truncate">
                <span className="text-rose font-bold">•</span>
                <span>Page {r.pageNumber} row (unclear scan)</span>
              </p>
            ))}
            {scannedPages.map((pageNum) => (
              <p key={pageNum} className="flex items-center gap-1.5 truncate">
                <span className="text-rose font-bold">•</span>
                <span>Page {pageNum} (scanned image)</span>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* 2. Top 5 to know (Compact Rows, No Card Overflow, One-Line Truncated Labels) */}
      <section
        aria-label="Top 5 priority issues"
        className="bg-paper rounded-panel border border-line p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif font-bold text-[18px] text-ink">
            Top 5 to know
          </h2>
          <span className="font-sans text-[14px] text-ink-muted font-num tabular-nums">
            {top5Issues.length} found
          </span>
        </div>

        {top5Issues.length === 0 ? (
          <div className="text-center py-5 font-sans text-[14px] text-ink-muted flex flex-col items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-teal" />
            <p>All reported tests are within their expected reference intervals.</p>
          </div>
        ) : (
          <div className="space-y-3 divide-y divide-line/60">
            {top5Issues.map((test, idx) => {
              const formattedUnit = formatMedicalUnit(test.unit);
              const isCritical = test.deviationLevel === "CRITICAL";
              const headlineRange = getHeadlineRangeDisplay(test.parsedRange, test.referenceRangeText);

              return (
                <div key={test.name} className={idx > 0 ? "pt-3 space-y-1.5" : "space-y-1.5"}>
                  {/* Line 1: Test Name (truncated with tooltip) + Status Pill */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-sans font-bold text-[16px] text-ink truncate" title={test.name}>
                        {test.name}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
                    </div>
                  </div>

                  {/* Line 2: Value & Unit in Rose/Garnet + Headline Range + Page Number */}
                  <div className="flex items-baseline justify-between gap-2 font-sans text-[14px]">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className={`font-num font-bold text-[18px] tabular-nums shrink-0 ${isCritical ? "text-garnet" : "text-rose"}`}>
                        {test.value}
                      </span>
                      {formattedUnit && (
                        <span className="text-[14px] text-ink-muted shrink-0">{formattedUnit}</span>
                      )}
                      {headlineRange && (
                        <span className="text-[13px] text-ink-muted truncate" title={`Range: ${headlineRange}`}>
                          · {headlineRange}
                        </span>
                      )}
                    </div>
                    <span className="text-[13px] text-ink-muted shrink-0">
                      p. {test.pageNumber}
                    </span>
                  </div>

                  {/* Range Bar */}
                  <RangeBar
                    value={test.value}
                    low={test.parsedRange?.low}
                    high={test.parsedRange?.high}
                    limit={test.parsedRange?.limit}
                    kind={test.parsedRange?.kind}
                    unit={formattedUnit}
                    label={test.name}
                  />

                  {isCritical && (
                    <button
                      type="button"
                      onClick={() => handleOpenAlert(test)}
                      className="w-full mt-1.5 py-1.5 px-3 rounded-control bg-garnet text-cream text-[13px] font-semibold hover:bg-garnet/90 transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-teal"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Notify {associateAlert?.associateName || "someone"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Link to see all in Summary */}
        <div className="pt-2 border-t border-line">
          <Link
            href="/summary"
            className="inline-flex items-center gap-1.5 font-sans text-[14px] font-semibold text-teal hover:underline focus-visible:outline-teal"
          >
            <span>See all in Summary</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Alert Sheet Dialog */}
      {selectedCriticalTest && (
        <AlertSheet
          isOpen={alertSheetOpen}
          onClose={() => setAlertSheetOpen(false)}
          associateName={associateAlert?.associateName || "Close Associate"}
          criticalTest={selectedCriticalTest}
          whatsappUrl={associateAlert?.whatsappUrl}
          smsUrl={associateAlert?.smsUrl}
        />
      )}
    </div>
  );
}
