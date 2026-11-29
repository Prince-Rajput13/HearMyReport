"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/navbar/NavBar";
import { BriefingSkeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { buildSummary } from "@/lib/engine/summary-selector";
import { formatMedicalUnit } from "@/components/ui/ResultCard";

type TableTab = "ALL" | "OUTSIDE" | "WITHIN";

export default function SummaryPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const {
    sessionId,
    reportLabel,
    tests,
    unparsedRows,
    scannedPages,
    demoMode,
  } = useReportStore();

  const [showAllResults, setShowAllResults] = useState(false);
  const [tableTab, setTableTab] = useState<TableTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  React.useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const summary = useMemo(
    () =>
      buildSummary({
        tests,
        unparsedRows,
        scannedPages,
        reportLabel,
      }),
    [tests, unparsedRows, scannedPages, reportLabel]
  );

  const tableTests = useMemo(() => {
    let list = summary.validTests;
    if (tableTab === "OUTSIDE") {
      list = list.filter((t) => t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL");
    } else if (tableTab === "WITHIN") {
      list = list.filter((t) => t.status === "NORMAL");
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.canonicalName.toLowerCase().includes(q) ||
          (t.referenceRangeText && t.referenceRangeText.toLowerCase().includes(q))
      );
    }

    return list;
  }, [summary.validTests, tableTab, searchQuery]);

  if (authPending) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-[720px] mx-auto w-full px-4 sm:px-6 py-8">
          <BriefingSkeleton />
        </main>
      </div>
    );
  }

  if (!sessionId || tests.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-start justify-center">
          <div className="bg-paper rounded-panel border border-line p-6 w-full space-y-5">
            <div className="w-10 h-10 rounded-control bg-rose-tint text-rose flex items-center justify-center border border-rose-line">
              <SlidersHorizontal className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </div>
            <div className="space-y-2">
              <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
                No active report loaded
              </h1>
              <p className="text-[15px] text-ink-muted leading-relaxed">
                Please load the sample report or upload your pathology PDF on the Briefing page first.
              </p>
            </div>

            <Link
              href="/report"
              className="inline-flex h-10 items-center gap-2 px-5 rounded-control bg-rose hover:brightness-92 text-cream font-semibold text-[15px] transition-all duration-150"
            >
              <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Go to report briefing</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-24">
      <NavBar />

      <main className="flex-1 max-w-[720px] mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        {/* Page Title */}
        <header className="space-y-1 border-b border-line pb-4">
          <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
            Summary
          </h1>
          <p className="font-sans text-[13px] text-ink-muted">
            Point-wise findings and full test table for {reportLabel || "diagnostic report"}.
          </p>
        </header>

        {/* 1. About this report */}
        <section aria-labelledby="about-heading" className="bg-paper rounded-panel border border-line p-6 space-y-3">
          <h2 id="about-heading" className="font-sans font-semibold text-[19px] tracking-[-0.01em] text-ink leading-tight">
            About this report
          </h2>
          <ul className="space-y-2 text-ink font-sans text-[15px] leading-[1.6] list-none">
            {summary.aboutBullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-teal font-bold shrink-0 mt-0.5">•</span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 2. High results */}
        {summary.highResults.length > 0 && (
          <section aria-labelledby="high-heading" className="bg-paper rounded-panel border border-line p-6 space-y-3">
            <h2 id="high-heading" className="font-sans font-semibold text-[19px] tracking-[-0.01em] text-ink leading-tight">
              High results (<span className="font-num tabular-nums">{summary.highResults.length}</span>)
            </h2>
            <ul className="space-y-2 text-ink font-sans text-[15px] leading-[1.6] list-none">
              {summary.highResults.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-0.5">•</span>
                  <span className="font-num tabular-nums">{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 3. Low results */}
        {summary.lowResults.length > 0 && (
          <section aria-labelledby="low-heading" className="bg-paper rounded-panel border border-line p-6 space-y-3">
            <h2 id="low-heading" className="font-sans font-semibold text-[19px] tracking-[-0.01em] text-ink leading-tight">
              Low results (<span className="font-num tabular-nums">{summary.lowResults.length}</span>)
            </h2>
            <ul className="space-y-2 text-ink font-sans text-[15px] leading-[1.6] list-none">
              {summary.lowResults.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-0.5">•</span>
                  <span className="font-num tabular-nums">{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 4. Other findings (qualitative) */}
        {summary.otherFindings.length > 0 && (
          <section aria-labelledby="findings-heading" className="bg-paper rounded-panel border border-line p-6 space-y-3">
            <h2 id="findings-heading" className="font-sans font-semibold text-[19px] tracking-[-0.01em] text-ink leading-tight">
              Other findings (<span className="font-num tabular-nums">{summary.otherFindings.length}</span>)
            </h2>
            <ul className="space-y-2 text-ink font-sans text-[15px] leading-[1.6] list-none">
              {summary.otherFindings.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-teal font-bold shrink-0 mt-0.5">•</span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 5. Not included in this briefing */}
        {summary.couldntRead.length > 0 && (
          <section aria-labelledby="not-included-summary-heading" className="bg-paper rounded-panel border border-line p-6 space-y-3">
            <h2 id="not-included-summary-heading" className="font-sans font-semibold text-[19px] tracking-[-0.01em] text-ink leading-tight">
              Not included in this briefing (<span className="font-num tabular-nums">{summary.couldntRead.length}</span>)
            </h2>
            <ul className="space-y-2 text-ink font-sans text-[15px] leading-[1.6] list-none">
              {summary.couldntRead.map((text, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-0.5">•</span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 6. All results (collapsed, searchable compact table inside bordered disclosure panel) */}
        <section aria-labelledby="all-results-heading">
          <div className="bg-paper rounded-panel border border-line overflow-hidden">
            <button
              type="button"
              id="all-results-heading"
              onClick={() => setShowAllResults(!showAllResults)}
              className="w-full min-h-[56px] px-6 flex items-center justify-between gap-4 hover:bg-cream/50 transition-all duration-150 cursor-pointer text-left"
              aria-expanded={showAllResults}
            >
              <div className="flex items-center gap-3">
                <span className="font-sans text-[16px] font-semibold text-ink">
                  All results
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-control font-num text-[13px] font-semibold bg-cream text-ink-muted border border-line tabular-nums">
                  {summary.validTests.length}
                </span>
              </div>
              {showAllResults ? (
                <ChevronDown className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
              ) : (
                <ChevronRight className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} />
              )}
            </button>

            {showAllResults && (
              <div className="p-6 border-t border-line space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-sans">
                    <button
                      type="button"
                      onClick={() => setTableTab("ALL")}
                      className={`h-10 text-[15px] font-semibold px-3.5 rounded-control transition-all duration-150 cursor-pointer ${
                        tableTab === "ALL"
                          ? "bg-rose text-cream"
                          : "text-ink-muted hover:text-rose-ink hover:bg-cream border border-line"
                      }`}
                    >
                      All (<span className="font-num tabular-nums">{summary.validTests.length}</span>)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTableTab("OUTSIDE")}
                      className={`h-10 text-[15px] font-semibold px-3.5 rounded-control transition-all duration-150 cursor-pointer ${
                        tableTab === "OUTSIDE"
                          ? "bg-rose text-cream"
                          : "text-ink-muted hover:text-rose-ink hover:bg-cream border border-line"
                      }`}
                    >
                      Outside (<span className="font-num tabular-nums">{summary.counts.outside}</span>)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTableTab("WITHIN")}
                      className={`h-10 text-[15px] font-semibold px-3.5 rounded-control transition-all duration-150 cursor-pointer ${
                        tableTab === "WITHIN"
                          ? "bg-teal text-cream"
                          : "text-ink-muted hover:text-rose-ink hover:bg-cream border border-line"
                      }`}
                    >
                      Within (<span className="font-num tabular-nums">{summary.counts.within}</span>)
                    </button>
                  </div>

                  <div className="relative w-full sm:w-60 font-sans">
                    <Search className="w-[18px] h-[18px] text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tests..."
                      className="w-full h-10 pl-9 pr-3 text-[15px] bg-cream border border-line rounded-control text-ink placeholder:text-ink-muted"
                    />
                  </div>
                </div>

                <div className="border border-line rounded-control overflow-x-auto bg-paper font-sans">
                  <table className="w-full text-left text-[15px]">
                    <thead className="bg-cream/80 border-b border-line text-ink-muted font-semibold text-[13px]">
                      <tr>
                        <th className="py-2.5 px-3">Test</th>
                        <th className="py-2.5 px-3">Result</th>
                        <th className="py-2.5 px-3">Range</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Page</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {tableTests.map((t) => {
                        const formattedUnit = formatMedicalUnit(t.unit);
                        const isCritical = t.deviationLevel === "CRITICAL";

                        return (
                          <tr key={t.name} className="hover:bg-cream/50 transition-colors">
                            <td className="py-2.5 px-3 font-medium text-[16px] text-ink">
                              {t.name}
                            </td>
                            <td className="py-2.5 px-3 font-num font-semibold tabular-nums text-[16px] text-ink">
                              {t.value} {formattedUnit}
                            </td>
                            <td className="py-2.5 px-3 font-num text-[13px] text-ink-muted tabular-nums">
                              {t.referenceRangeText || "Not listed"}
                            </td>
                            <td className="py-2.5 px-3 text-[13px]">
                              {isCritical ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-garnet">
                                  <span>Critical</span>
                                </span>
                              ) : t.status === "HIGH" ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose">
                                  <span>High ↑</span>
                                </span>
                              ) : t.status === "LOW" ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose">
                                  <span>Low ↓</span>
                                </span>
                              ) : (
                                <span className="text-teal font-medium">In range</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-num text-[13px] text-ink-muted tabular-nums">
                              {t.pageNumber}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {tableTests.length === 0 && (
                    <p className="py-6 text-center text-[15px] text-ink-muted">
                      No matching test results found.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
