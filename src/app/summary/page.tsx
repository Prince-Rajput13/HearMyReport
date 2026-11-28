"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Filter, MessageSquare, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/navbar/NavBar";
import { ResultCard } from "@/components/ui/ResultCard";
import { SeverityBar } from "@/components/ui/SeverityBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { TestResult, TestStatus } from "@/types/domain";

type FilterTab = "ALL" | "ABNORMAL" | "CRITICAL" | "NORMAL";

export default function SummaryPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const {
    sessionId,
    reportLabel,
    tests,
    ageBucket,
    demoMode,
    briefingSentences,
  } = useReportStore();

  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Auth Guard
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const criticalTests = useMemo(
    () => tests.filter((t) => t.deviationLevel === "CRITICAL"),
    [tests]
  );
  const abnormalTests = useMemo(
    () => tests.filter((t) => (t.status === "HIGH" || t.status === "LOW") && t.deviationLevel !== "CRITICAL"),
    [tests]
  );
  const normalTests = useMemo(
    () => tests.filter((t) => t.status === "NORMAL"),
    [tests]
  );

  const filteredTests = useMemo(() => {
    let result = tests;
    if (activeTab === "ABNORMAL") {
      result = tests.filter((t) => t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL");
    } else if (activeTab === "CRITICAL") {
      result = criticalTests;
    } else if (activeTab === "NORMAL") {
      result = normalTests;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.canonicalName.toLowerCase().includes(q) ||
          (t.referenceRangeText && t.referenceRangeText.toLowerCase().includes(q))
      );
    }

    return result;
  }, [tests, activeTab, searchQuery, criticalTests, normalTests]);

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted font-medium">Loading HearMyReport...</div>
      </div>
    );
  }

  // If no report loaded yet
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
            className="inline-flex items-center gap-2 py-3.5 px-6 rounded-control bg-teal text-cream font-semibold text-base hover:opacity-90 transition-opacity focus-visible:outline-teal"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to report briefing</span>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-20">
      <NavBar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif font-bold text-2xl sm:text-3xl text-ink">
              Report Summary &amp; Test Directory
            </h1>
            <p className="text-sm text-ink-muted mt-1">
              Complete index of all {tests.length} diagnostic parameters extracted from {reportLabel}.
            </p>
          </div>

          <Link
            href="/report#qa-chat"
            className="self-start sm:self-auto py-2 px-4 rounded-control bg-teal text-cream text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 focus-visible:outline-teal"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Ask Q&amp;A about report</span>
          </Link>
        </div>

        {/* Severity Overview Strip */}
        <div className="bg-paper rounded-panel border border-line p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="font-serif font-bold text-base text-ink">
              Clinical Parameter Overview
            </span>
            <span className="text-xs text-ink-muted">
              Age profile: <strong>{ageBucket} years</strong>
            </span>
          </div>

          <SeverityBar
            total={tests.length}
            inRange={normalTests.length}
            outsideRange={abnormalTests.length + criticalTests.length}
            needsAttention={criticalTests.length}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-control bg-cream border border-line/60 text-center">
              <span className="text-xs text-ink-muted block font-medium">Total Tests</span>
              <span className="font-serif font-bold text-2xl text-ink">{tests.length}</span>
            </div>
            <div className="p-3 rounded-control bg-cream border border-line/60 text-center">
              <span className="text-xs text-ink-muted block font-medium">Within Range</span>
              <span className="font-serif font-bold text-2xl text-teal">{normalTests.length}</span>
            </div>
            <div className="p-3 rounded-control bg-cream border border-line/60 text-center">
              <span className="text-xs text-ink-muted block font-medium">Outside Range</span>
              <span className="font-serif font-bold text-2xl text-rose">{abnormalTests.length}</span>
            </div>
            <div className="p-3 rounded-control bg-cream border border-line/60 text-center">
              <span className="text-xs text-ink-muted block font-medium">Needs Attention</span>
              <span className="font-serif font-bold text-2xl text-garnet">{criticalTests.length}</span>
            </div>
          </div>
        </div>

        {/* Filter Pills & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveTab("ALL")}
              className={`py-2 px-3.5 rounded-control text-xs font-semibold transition-colors shrink-0 ${
                activeTab === "ALL"
                  ? "bg-ink text-cream"
                  : "bg-paper border border-line text-ink-muted hover:text-ink"
              }`}
            >
              All ({tests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ABNORMAL")}
              className={`py-2 px-3.5 rounded-control text-xs font-semibold transition-colors shrink-0 ${
                activeTab === "ABNORMAL"
                  ? "bg-rose text-cream"
                  : "bg-paper border border-line text-ink-muted hover:text-ink"
              }`}
            >
              Outside Range ({abnormalTests.length + criticalTests.length})
            </button>
            {criticalTests.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("CRITICAL")}
                className={`py-2 px-3.5 rounded-control text-xs font-semibold transition-colors shrink-0 ${
                  activeTab === "CRITICAL"
                    ? "bg-garnet text-cream"
                    : "bg-paper border border-line text-ink-muted hover:text-ink"
                }`}
              >
                Needs Attention ({criticalTests.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("NORMAL")}
              className={`py-2 px-3.5 rounded-control text-xs font-semibold transition-colors shrink-0 ${
                activeTab === "NORMAL"
                  ? "bg-teal text-cream"
                  : "bg-paper border border-line text-ink-muted hover:text-ink"
              }`}
            >
              Within Range ({normalTests.length})
            </button>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search test name..."
              className="w-full pl-9 pr-3 py-2 rounded-control bg-paper border border-line text-ink text-xs placeholder:text-ink-muted focus:outline-teal"
            />
          </div>
        </div>

        {/* Test Cards List */}
        <div className="space-y-4">
          {filteredTests.length === 0 ? (
            <div className="bg-paper rounded-panel border border-line p-12 text-center text-ink-muted text-sm space-y-2">
              <p>No tests match your current filter or search criteria.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("ALL");
                  setSearchQuery("");
                }}
                className="text-teal font-semibold hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredTests.map((test) => {
              const matchingSentences = briefingSentences.filter(
                (s) => s.testResultRef?.name === test.name
              );

              return (
                <div key={test.name} className="relative group">
                  <ResultCard
                    test={test}
                    sentences={matchingSentences}
                  />

                  {/* Quick Ask about this button */}
                  <div className="mt-2 flex justify-end">
                    <Link
                      href={`/report#qa-chat`}
                      className="inline-flex items-center gap-1.5 text-xs text-teal hover:underline font-semibold"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask question about {test.name}</span>
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
