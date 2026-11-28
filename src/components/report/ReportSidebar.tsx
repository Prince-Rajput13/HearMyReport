"use client";

import React, { useState } from "react";
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, FileText, Send } from "lucide-react";
import Link from "next/link";
import { useReportStore } from "@/store/useReportStore";
import { computePartitionCounts, TestResult } from "@/types/domain";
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

  const criticalTests = tests.filter((t) => t.deviationLevel === "CRITICAL");
  const abnormalTests = tests.filter(
    (t) => (t.status === "HIGH" || t.status === "LOW" || t.status === "CONFLICT") && t.deviationLevel !== "CRITICAL"
  );

  const partition = computePartitionCounts(tests);
  const total = partition.totalRead;
  const inRangeCount = partition.inRange;
  const outsideCount = partition.high + partition.low + partition.conflict + partition.qualitativeDiffers;
  const attentionCount = criticalTests.length;
  const pendingCount = partition.pending;

  const inRangePct = total > 0 ? (inRangeCount / total) * 100 : 0;
  const outsidePct = total > 0 ? (outsideCount / total) * 100 : 0;
  const attentionPct = total > 0 ? (attentionCount / total) * 100 : 0;
  const pendingPct = total > 0 ? (pendingCount / total) * 100 : 0;

  // Priority sorting: CRITICAL -> MARKED -> MODERATE -> MILD -> others
  const priorityOrder: Record<string, number> = {
    CRITICAL: 1,
    MARKED: 2,
    MODERATE: 3,
    MILD: 4,
    NONE: 5,
  };

  const top5Issues = [...tests]
    .filter((t) => t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL")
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
    <div className="space-y-6">
      {/* 1. Lab Report Overview Rail */}
      <section
        aria-label="Report overview"
        className="bg-paper rounded-panel border border-line p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-xs text-ink-muted font-medium">Lab report</p>
          <h2
            className="font-serif font-bold text-lg text-ink truncate"
            title={reportLabel || undefined}
          >
            {reportLabel || "Medical Lab Report"}
          </h2>
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span className="font-num tabular-nums">{totalPages}</span> pages
            <span>•</span>
            <span className="font-num tabular-nums">{total}</span> tests
          </div>
        </div>

        {/* Visual Distribution Bar */}
        <div className="space-y-2 pt-1">
          <div
            className="w-full h-2.5 rounded-full bg-cream border border-line/60 flex overflow-hidden"
            role="progressbar"
            aria-label="Test status distribution"
          >
            <div
              style={{ width: `${inRangePct}%` }}
              className="bg-teal transition-all"
              title={`${inRangeCount} tests within range`}
            />
            <div
              style={{ width: `${outsidePct}%` }}
              className="bg-rose transition-all"
              title={`${outsideCount} tests outside range`}
            />
            {attentionCount > 0 && (
              <div
                style={{ width: `${attentionPct}%` }}
                className="bg-garnet transition-all"
                title={`${attentionCount} test requires attention`}
              />
            )}
            {pendingCount > 0 && (
              <div
                style={{ width: `${pendingPct}%` }}
                className="bg-ink-muted/30 transition-all"
                title={`${pendingCount} tests pending`}
              />
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-ink-muted pt-1 flex-wrap gap-y-1">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-teal shrink-0" />
              <strong className="font-num text-ink tabular-nums">{inRangeCount}</strong> in range
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose shrink-0" />
              <strong className="font-num text-ink tabular-nums">{outsideCount}</strong> outside
            </span>
            {pendingCount > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-ink-muted/50 shrink-0" />
                <strong className="font-num text-ink tabular-nums">{pendingCount}</strong> pending
              </span>
            )}
            {attentionCount > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-garnet shrink-0" />
                <strong className="font-num text-garnet tabular-nums">{attentionCount}</strong> attention
              </span>
            )}
          </div>
        </div>

        {/* Couldn't read summary */}
        {(unparsedRows.length > 0 || scannedPages.length > 0) && (
          <div className="pt-3 border-t border-line text-xs space-y-1.5 text-ink-muted">
            <p className="font-medium text-ink">Couldn&apos;t read digitally</p>
            {unparsedRows.map((r, i) => (
              <p key={i} className="flex items-center gap-1.5">
                <span className="text-rose font-bold">•</span>
                Page {r.pageNumber} row (unclear scan)
              </p>
            ))}
            {scannedPages.map((pageNum) => (
              <p key={pageNum} className="flex items-center gap-1.5">
                <span className="text-rose font-bold">•</span>
                Page {pageNum} (scanned image)
              </p>
            ))}
          </div>
        )}
      </section>

      {/* 2. Top 5 to know (Compact Rows, No Cards) */}
      <section
        aria-label="Top 5 to know"
        className="bg-paper rounded-panel border border-line p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif font-bold text-base text-ink">
            Top 5 to know
          </h2>
          <span className="text-xs text-ink-muted font-num tabular-nums">
            {top5Issues.length} found
          </span>
        </div>

        {top5Issues.length === 0 ? (
          <div className="text-center py-5 text-xs text-ink-muted flex flex-col items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-teal" />
            <p>All reported tests are within their expected reference intervals.</p>
          </div>
        ) : (
          <div className="space-y-3 divide-y divide-line/60">
            {top5Issues.map((test, idx) => {
              const formattedUnit = formatMedicalUnit(test.unit);
              const isCritical = test.deviationLevel === "CRITICAL";

              return (
                <div key={test.name} className={idx > 0 ? "pt-3 space-y-1.5" : "space-y-1.5"}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-serif font-bold text-sm text-ink truncate" title={test.name}>
                        {test.name}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Page {test.pageNumber}
                      </p>
                    </div>
                    <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
                  </div>

                  <div className="flex items-baseline justify-between">
                    <div className="flex items-baseline gap-1">
                      <span className={`font-num font-bold text-base tabular-nums ${isCritical ? "text-garnet" : "text-ink"}`}>
                        {test.value}
                      </span>
                      {formattedUnit && (
                        <span className="text-xs text-ink-muted">{formattedUnit}</span>
                      )}
                    </div>
                    {test.referenceRangeText && (
                      <span className="text-[11px] text-ink-muted font-num">
                        Range: {test.referenceRangeText}
                      </span>
                    )}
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
                      className="w-full mt-1 py-1.5 px-3 rounded-control bg-garnet text-cream text-xs font-semibold hover:bg-garnet/90 transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-teal"
                    >
                      <Send className="w-3 h-3" />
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
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal hover:underline focus-visible:outline-teal"
          >
            <span>See all in Summary</span>
            <ArrowRight className="w-3.5 h-3.5" />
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
