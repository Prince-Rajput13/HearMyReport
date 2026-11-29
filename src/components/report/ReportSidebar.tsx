"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  HelpCircle,
  Send,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { buildDoctorQuestions } from "@/lib/engine/doctor-questions";
import { getHeadlineRangeDisplay } from "@/lib/pdf/parse-ranges";
import { useReportStore } from "@/store/useReportStore";
import { computePartitionCounts, TestResult } from "@/types/domain";
import { AlertSheet } from "../ui/AlertSheet";
import { DefinitionCard } from "../ui/DefinitionCard";
import { RangeBar } from "../ui/RangeBar";
import { formatMedicalUnit } from "../ui/ResultCard";
import { StatusPill } from "../ui/StatusPill";

export interface ReportSidebarProps {
  onUploadFile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  uploading?: boolean;
  uploadError?: string | null;
}

export function ReportSidebar({
  onUploadFile,
  uploading = false,
  uploadError = null,
}: ReportSidebarProps) {
  const {
    tests,
    unparsedRows,
    scannedPages,
    reportLabel,
    ageBucket,
    associateAlert,
  } = useReportStore();

  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [selectedCriticalTest, setSelectedCriticalTest] = useState<TestResult | null>(null);
  const [expandedTopTestName, setExpandedTopTestName] = useState<string | null>(null);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const doctorQuestions = useMemo(() => buildDoctorQuestions(tests), [tests]);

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

  const handleCopyChecklist = async () => {
    if (doctorQuestions.length === 0) return;
    const text = `Questions for my doctor (${reportLabel || "Lab report"}):\n${doctorQuestions
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedChecklist(true);
      setTimeout(() => setCopiedChecklist(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-6 w-full">
      {/* Card 1: Lab Report Overview + Secondary Upload Another Report */}
      <section
        aria-label="Lab report overview"
        className="bg-paper rounded-panel border border-line p-6 space-y-4"
      >
        <div className="space-y-1">
          <h2 className="font-sans font-semibold text-[18px] text-ink">
            Lab report
          </h2>
          {reportLabel && (
            <p className="font-sans text-[13px] font-normal text-ink-muted truncate" title={reportLabel}>
              {reportLabel}
            </p>
          )}
          <div className="flex items-center gap-2 font-sans text-[14px] text-ink-muted pt-0.5">
            <span className="font-num tabular-nums">{totalPages} pages</span>
            <span aria-hidden="true">·</span>
            <span className="font-num font-semibold text-ink tabular-nums">
              {totalResultsRead} results read
            </span>
          </div>
        </div>

        {/* SeverityBar / Partition Distribution */}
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

        {/* Age bracket & Upload another report */}
        <div className="pt-3 border-t border-line space-y-3">
          <div className="text-[13px] text-ink-muted flex items-center justify-between">
            <span>
              Age bracket:{" "}
              <strong className="text-ink font-semibold font-num tabular-nums">
                {ageBucket} yrs
              </strong>
            </span>
            <Link href="/settings" className="text-teal hover:underline font-semibold text-[13px]">
              Change
            </Link>
          </div>

          {onUploadFile && (
            <label
              className={`w-full h-10 px-4 rounded-control bg-paper hover:bg-rose-tint text-rose text-[14px] font-semibold border border-rose-line flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 ${
                uploading ? "opacity-50 pointer-events-none" : ""
              }`}
            >
              <UploadCloud className="w-[17px] h-[17px] text-rose" strokeWidth={1.5} />
              <span>Upload another report</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={onUploadFile}
                disabled={uploading}
                className="hidden"
              />
            </label>
          )}

          {uploading && (
            <div className="space-y-2 pt-1" role="status">
              <p className="text-[13px] text-ink-muted font-medium">
                Analyzing uploaded report...
              </p>
              <div className="h-2 w-full bg-line/60 rounded-control animate-pulse" />
            </div>
          )}

          {uploadError && <p className="text-[13px] text-rose font-semibold">{uploadError}</p>}
        </div>
      </section>

      {/* Card 2: Top 5 to know */}
      <section
        aria-label="Top 5 priority issues"
        className="bg-paper rounded-panel border border-line p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-sans font-semibold text-[18px] text-ink">
            Top 5 to know
          </h2>
          <span className="font-sans text-[13px] text-ink-muted font-num tabular-nums">
            {top5Issues.length} found
          </span>
        </div>

        {top5Issues.length === 0 ? (
          <div className="text-left py-2 font-sans text-[14px] text-ink-muted flex items-center gap-2">
            <CheckCircle2 className="w-[18px] h-[18px] text-teal shrink-0" strokeWidth={1.5} />
            <p>All reported tests are within their expected reference intervals.</p>
          </div>
        ) : (
          <div className="space-y-3 divide-y divide-line/60">
            {top5Issues.map((test, idx) => {
              const formattedUnit = formatMedicalUnit(test.unit);
              const isCritical = test.deviationLevel === "CRITICAL";
              const headlineRange = getHeadlineRangeDisplay(
                test.parsedRange,
                test.referenceRangeText
              );
              const isDefOpen = expandedTopTestName === test.name;

              return (
                <div key={test.name} className={idx > 0 ? "pt-3 space-y-1.5" : "space-y-1.5"}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setExpandedTopTestName(isDefOpen ? null : test.name)}
                        aria-expanded={isDefOpen}
                        className="font-sans font-semibold text-[15px] text-ink underline decoration-teal/50 decoration-dotted underline-offset-4 hover:decoration-teal inline-flex items-center gap-1 max-w-full cursor-pointer text-left"
                        title={`Tap to see what ${test.name} measures`}
                      >
                        <span className="truncate">{test.name}</span>
                        <HelpCircle
                          className="w-[13px] h-[13px] text-teal/70 shrink-0"
                          strokeWidth={1.5}
                        />
                      </button>
                    </div>
                    <div className="shrink-0">
                      <StatusPill status={test.status} deviationLevel={test.deviationLevel} />
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 font-sans text-[13px]">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className={`font-num font-bold text-[16px] tabular-nums shrink-0 ${
                          isCritical ? "text-garnet" : "text-rose"
                        }`}
                      >
                        {test.value}
                      </span>
                      {formattedUnit && (
                        <span className="text-[13px] text-ink-muted shrink-0">{formattedUnit}</span>
                      )}
                      {headlineRange && (
                        <span
                          className="text-[13px] text-ink-muted truncate font-num tabular-nums"
                          title={`Range: ${headlineRange}`}
                        >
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

                  {isDefOpen && (
                    <div className="pt-2">
                      <DefinitionCard
                        test={test}
                        compact={true}
                        onClose={() => setExpandedTopTestName(null)}
                      />
                    </div>
                  )}

                  {isCritical && (
                    <button
                      type="button"
                      onClick={() => handleOpenAlert(test)}
                      className="w-full h-10 mt-2 px-3 rounded-control bg-rose text-cream text-[14px] font-semibold hover:brightness-92 transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-[16px] h-[16px]" strokeWidth={1.5} />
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
            className="inline-flex items-center gap-1.5 font-sans text-[14px] font-semibold text-teal hover:underline"
          >
            <span>See all in Summary</span>
            <ArrowRight className="w-[16px] h-[16px]" strokeWidth={1.5} />
          </Link>
        </div>
      </section>

      {/* Card 3: Questions for Your Doctor (PocketHealth Follow-Up Style) */}
      {doctorQuestions.length > 0 && (
        <section
          aria-label="Questions for your doctor"
          className="bg-paper rounded-panel border border-line p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-[18px] h-[18px] text-teal shrink-0" strokeWidth={1.5} />
              <h2 className="font-sans font-semibold text-[18px] text-ink">
                Questions for your doctor
              </h2>
            </div>
          </div>

          <ul className="space-y-2.5 text-[14px] text-ink leading-[1.55] list-none">
            {doctorQuestions.map((q, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span
                  className="w-5 h-5 rounded-full bg-teal-tint text-teal font-semibold text-[12px] flex items-center justify-center shrink-0 mt-0.5 font-num tabular-nums"
                  aria-hidden="true"
                >
                  {idx + 1}
                </span>
                <span>{q}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 border-t border-line">
            <button
              type="button"
              onClick={handleCopyChecklist}
              className="w-full h-10 px-3.5 rounded-control border border-teal/40 bg-paper hover:bg-teal-tint text-teal text-[14px] font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
            >
              {copiedChecklist ? (
                <>
                  <Check className="w-[16px] h-[16px]" strokeWidth={1.5} />
                  <span>Copied checklist</span>
                </>
              ) : (
                <>
                  <Copy className="w-[16px] h-[16px]" strokeWidth={1.5} />
                  <span>Copy checklist</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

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
