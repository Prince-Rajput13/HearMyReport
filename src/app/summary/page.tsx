"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, FileText, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/navbar/NavBar";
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

  // Auth Guard
  React.useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  // Build summary from selector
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

  // Filtered tests for compact table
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
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted font-medium">Loading HearMyReport...</div>
      </div>
    );
  }

  // If no report loaded
  if (!sessionId || tests.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-panel bg-paper text-rose flex items-center justify-center mb-5 border border-line">
            <SlidersHorizontal className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-3xl font-bold text-ink mb-3">
            No active report loaded
          </h1>
          <p className="text-base text-ink-muted mb-8 leading-relaxed max-w-md">
            Please load the sample report or upload your pathology PDF on the Briefing page first.
          </p>

          <Link
            href="/report"
            className="inline-flex items-center gap-2 py-3 px-6 rounded-control bg-teal text-cream font-semibold text-base hover:opacity-90 transition-opacity focus-visible:outline-teal"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to report briefing</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-24">
      <NavBar />

      <main className="flex-1 max-w-[720px] mx-auto w-full px-4 sm:px-6 py-8 space-y-10">
        {/* Page Title */}
        <header className="space-y-1 border-b border-line pb-4">
          <h1 className="font-serif font-bold text-[30px] text-ink leading-tight">
            Summary
          </h1>
          <p className="font-sans text-[14px] text-ink-muted">
            Editorial findings and complete directory for {reportLabel || "diagnostic report"}.
          </p>
        </header>

        {/* 1. About this report */}
        <section aria-labelledby="about-heading" className="space-y-3">
          <h2 id="about-heading" className="font-serif font-bold text-[22px] text-ink">
            About this report
          </h2>
          <ul className="space-y-2 text-ink font-serif text-[18px] leading-[1.65] list-none">
            {summary.aboutBullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-teal font-bold shrink-0 mt-1">•</span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 2. High results */}
        {summary.highResults.length > 0 && (
          <section aria-labelledby="high-heading" className="space-y-3">
            <h2 id="high-heading" className="font-serif font-bold text-[22px] text-ink">
              High results ({summary.highResults.length})
            </h2>
            <ul className="space-y-2 text-ink font-serif text-[18px] leading-[1.65] list-none">
              {summary.highResults.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-1">•</span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 3. Low results */}
        {summary.lowResults.length > 0 && (
          <section aria-labelledby="low-heading" className="space-y-3">
            <h2 id="low-heading" className="font-serif font-bold text-[22px] text-ink">
              Low results ({summary.lowResults.length})
            </h2>
            <ul className="space-y-2 text-ink font-serif text-[18px] leading-[1.65] list-none">
              {summary.lowResults.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-1">•</span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 4. Other findings (qualitative) */}
        {summary.otherFindings.length > 0 && (
          <section aria-labelledby="findings-heading" className="space-y-3">
            <h2 id="findings-heading" className="font-serif font-bold text-[22px] text-ink">
              Other findings ({summary.otherFindings.length})
            </h2>
            <ul className="space-y-2 text-ink font-serif text-[18px] leading-[1.65] list-none">
              {summary.otherFindings.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-teal font-bold shrink-0 mt-1">•</span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 5. Couldn't read */}
        {summary.couldntRead.length > 0 && (
          <section aria-labelledby="couldnt-read-summary-heading" className="space-y-3">
            <h2 id="couldnt-read-summary-heading" className="font-serif font-bold text-[22px] text-ink">
              Couldn&apos;t read
            </h2>
            <ul className="space-y-2 text-ink font-serif text-[18px] leading-[1.65] list-none">
              {summary.couldntRead.map((text, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-rose font-bold shrink-0 mt-1">•</span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 6. All results (collapsed, searchable compact table) */}
        <section aria-labelledby="all-results-heading" className="space-y-4 pt-4 border-t border-line">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAllResults(!showAllResults)}
              className="font-serif font-bold text-[22px] text-ink hover:text-teal flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-teal"
              aria-expanded={showAllResults}
            >
              {showAllResults ? (
                <ChevronDown className="w-5 h-5 text-ink-muted" />
              ) : (
                <ChevronRight className="w-5 h-5 text-ink-muted" />
              )}
              <span>All results ({summary.validTests.length})</span>
            </button>
          </div>

          {showAllResults && (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Filter tabs and search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 border-b sm:border-b-0 border-line pb-2 sm:pb-0 font-sans">
                  <button
                    type="button"
                    onClick={() => setTableTab("ALL")}
                    className={`text-[14px] font-semibold px-3 py-1.5 rounded-control transition-colors cursor-pointer ${
                      tableTab === "ALL"
                        ? "bg-teal text-cream"
                        : "text-ink-muted hover:text-ink hover:bg-paper"
                    }`}
                  >
                    All ({summary.validTests.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableTab("OUTSIDE")}
                    className={`text-[14px] font-semibold px-3 py-1.5 rounded-control transition-colors cursor-pointer ${
                      tableTab === "OUTSIDE"
                        ? "bg-rose text-cream"
                        : "text-ink-muted hover:text-ink hover:bg-paper"
                    }`}
                  >
                    Outside ({summary.counts.outside})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableTab("WITHIN")}
                    className={`text-[14px] font-semibold px-3 py-1.5 rounded-control transition-colors cursor-pointer ${
                      tableTab === "WITHIN"
                        ? "bg-teal text-cream"
                        : "text-ink-muted hover:text-ink hover:bg-paper"
                    }`}
                  >
                    Within ({summary.counts.within})
                  </button>
                </div>

                {/* Search input */}
                <div className="relative w-full sm:w-60 font-sans">
                  <Search className="w-4 h-4 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tests..."
                    className="w-full py-1.5 pl-8 pr-3 text-[14px] bg-paper border border-line rounded-control text-ink placeholder:text-ink-muted focus:outline-teal"
                  />
                </div>
              </div>

              {/* Compact table */}
              <div className="border border-line rounded-panel overflow-hidden bg-paper font-sans">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-cream/80 border-b border-line text-ink-muted font-medium">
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
                          <td className="py-2.5 px-3 font-semibold text-[16px] text-ink">
                            {t.name}
                          </td>
                          <td className="py-2.5 px-3 font-num font-bold tabular-nums text-[18px] text-ink">
                            {t.value} {formattedUnit}
                          </td>
                          <td className="py-2.5 px-3 font-num text-[14px] text-ink-muted">
                            {t.referenceRangeText || "Not listed"}
                          </td>
                          <td className="py-2.5 px-3 text-[14px]">
                            {isCritical ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-garnet">
                                <span>Critical ⚠</span>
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
                              <span className="text-teal font-medium">
                                In range
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-num text-[14px] text-ink-muted tabular-nums">
                            {t.pageNumber}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {tableTests.length === 0 && (
                  <p className="py-6 text-center text-[14px] text-ink-muted">
                    No matching test results found.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
