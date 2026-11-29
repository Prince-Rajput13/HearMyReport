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
  const outsideCount =
    partition.high + partition.low + partition.conflict + partition.qualitativeDiffers;
  const noRangeCount = partition.noRangePrinted;
  const pendingCount = partition.pending;
  const notIncludedCount = unparsedRows.length;

  const totalResultsRead =
    inRangeCount + outsideCount + noRangeCount + pendingCount + notIncludedCount;

  const legendEntries = [
    { label: "in range", count: inRangeCount, color: "bg-teal", dotColor: "bg-teal" },
    { label: "outside", count: outsideCount, color: "bg-rose", dotColor: "bg-rose" },
    { label: "no range printed", count: noRangeCount, color: "bg-line", dotColor: "bg-ink-muted/40" },
    { label: "pending", count: pendingCount, color: "bg-ink-muted/50", dotColor: "bg-ink-muted/50" },
    {
      label: "not included",
      count: notIncludedCount,
      color: "bg-grey",
      dotColor: "bg-grey",
      href: "#not-included-section",
    },
  ].filter((entry) => entry.count > 0);

  const priorityOrder: Record<string, number> = {
    CRITICAL: 1,
    MARKED: 2,
    MODERATE: 3,
    MILD: 4,
    NONE: 5,
  };

  const top5Issues = [...tests]
    .filter(
      (t) =>
        t.status === "HIGH" ||
        t.status === "LOW" ||
        t.status === "CONFLICT" ||
        t.deviationLevel === "CRITICAL"
    )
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
      {/* 1. Report card (filename in small muted text here only) */}
      <section
        aria-label="Report results summary"
        className="bg-paper rounded-panel border border-line p-6 space-y-4"
      >
        <div className="space-y-1">
          <h2 className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink">
            Lab report
          </h2>
          {reportLabel && (
            <p className="font-sans text-[13px] text-ink-muted truncate" title={reportLabel}>
              {reportLabel}
            </p>
          )}
          <div className="flex items-center gap-2 font-sans text-[15px] text-ink-muted pt-0.5">
            <span className="font-num tabular-nums">{totalPages}</span> pages
            <span aria-hidden="true">·</span>
            <span className="font-num font-semibold text-ink tabular-nums">
              {totalResultsRead} results read
            </span>
          </div>
        </div>

        {/* Stacked Proportional Bar */}
        <div className="space-y-2.5 pt-1">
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

          <div className="flex items-center justify-between font-sans text-[13px] text-ink-muted pt-1 flex-wrap gap-x-3 gap-y-1.5">
            {legendEntries.map((entry) => {
              if (entry.href) {
                return (
                  <a
                    key={entry.label}
                    href={entry.href}
                    className="flex items-center gap-1.5 hover:text-rose transition-colors duration-150 cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full ${entry.dotColor} shrink-0`} aria-hidden="true" />
                    <strong className="font-num font-semibold text-ink tabular-nums">{entry.count}</strong>
                    <span className="underline decoration-dotted underline-offset-2">{entry.label}</span>
                  </a>
                );
              }
              return (
                <span key={entry.label} className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${entry.dotColor} shrink-0`} aria-hidden="true" />
                  <strong className="font-num font-semibold text-ink tabular-nums">{entry.count}</strong>
                  <span>{entry.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Top 5 to know */}
      <section
        aria-label="Top 5 priority issues"
        className="bg-paper rounded-panel border border-line p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink">
            Top 5 to know
          </h2>
          <span className="font-sans text-[13px] text-ink-muted font-num tabular-nums">
            {top5Issues.length} found
          </span>
        </div>

        {top5Issues.length === 0 ? (
          <div className="text-left py-4 font-sans text-[15px] text-ink-muted flex items-center gap-2">
            <CheckCircle2 className="w-[18px] h-[18px] text-teal shrink-0" strokeWidth={1.5} />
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-sans font-semibold text-[16px] text-ink truncate" title={test.name}>
                        {test.name}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 font-sans text-[13px]">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className={`font-num font-bold text-[18px] tabular-nums shrink-0 ${
                          isCritical ? "text-garnet" : "text-rose"
                        }`}
                      >
                        {test.value}
                      </span>
                      {formattedUnit && (
                        <span className="text-[13px] text-ink-muted shrink-0">{formattedUnit}</span>
                      )}
                      {headlineRange && (
                        <span className="text-[13px] text-ink-muted truncate font-num tabular-nums" title={`Range: ${headlineRange}`}>
                          · {headlineRange}
                        </span>
                      )}
                    </div>
                    <span className="text-[13px] text-ink-muted shrink-0 font-num tabular-nums">
                      p. {test.pageNumber}
                    </span>
                  </div>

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
                      className="w-full h-10 mt-2 px-3 rounded-control bg-rose text-cream text-[15px] font-semibold hover:brightness-92 transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-[18px] h-[18px]" strokeWidth={1.5} />
                      <span>Notify {associateAlert?.associateName || "someone"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-line">
          <Link
            href="/summary"
            className="inline-flex items-center gap-1.5 font-sans text-[15px] font-semibold text-rose hover:underline"
          >
            <span>See all in Summary</span>
            <ArrowRight className="w-[18px] h-[18px]" strokeWidth={1.5} />
          </Link>
        </div>
      </section>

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
