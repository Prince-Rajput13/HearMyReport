"use client";

import React, { useEffect, useState } from "react";
import { BriefingViewer } from "@/components/report/BriefingViewer";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { NavBar } from "@/components/navbar/NavBar";
import { SeverityBar } from "@/components/ui/SeverityBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { FileText, Play, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function ReportPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const {
    sessionId,
    reportLabel,
    tests,
    ageBucket,
    briefingSentences,
    unparsedRows,
    scannedPages,
    demoMode,
    setSession,
  } = useReportStore();

  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const loadDemo = async () => {
    setDemoLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/report/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: true, ageBucket }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMsg(data.error || "Failed to load demo report");
        setDemoLoading(false);
        return;
      }
      if (data.sessionId) {
        setSession({
          sessionId: data.sessionId,
          reportLabel: data.reportLabel,
          tests: data.tests || [],
          unparsedRows: data.unparsedRows || [],
          scannedPages: data.scannedPages || [],
          briefingSentences: data.briefing || [],
          associateAlert: data.associateAlert || null,
        });
      }
    } catch {
      setErrorMsg("Network error loading demo report.");
    }
    setDemoLoading(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setDemoLoading(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append("pdf", file);
    formData.append("ageBucket", ageBucket);

    try {
      const res = await fetch("/api/report/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMsg(data.error || "Failed to parse uploaded PDF.");
        setDemoLoading(false);
        return;
      }

      setSession({
        sessionId: data.sessionId,
        reportLabel: data.reportLabel,
        tests: data.tests || [],
        unparsedRows: data.unparsedRows || [],
        scannedPages: data.scannedPages || [],
        briefingSentences: data.briefing || [],
        associateAlert: data.associateAlert || null,
      });
    } catch {
      setErrorMsg("Network error uploading report.");
    }
    setDemoLoading(false);
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted font-medium">Loading HearMyReport...</div>
      </div>
    );
  }

  // If no report loaded yet
  if (!sessionId || briefingSentences.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-panel bg-paper text-rose flex items-center justify-center mb-5 border border-line">
            <FileText className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-3xl font-bold text-ink mb-3">
            No active report loaded
          </h1>
          <p className="text-base text-ink-muted mb-8 leading-relaxed max-w-md">
            Load the sample diagnostic report or upload your pathology PDF to begin listening to your briefing.
          </p>

          {errorMsg && (
            <div className="w-full p-4 mb-6 rounded-control bg-rose-tint border border-rose text-rose text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <button
              type="button"
              onClick={loadDemo}
              disabled={demoLoading}
              className="flex-1 py-3.5 px-6 rounded-control bg-teal hover:opacity-90 disabled:opacity-50 text-cream font-semibold text-base transition-opacity flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-teal"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{demoLoading ? "Loading sample..." : "Load sample report"}</span>
            </button>

            <label className="flex-1 py-3.5 px-6 rounded-control bg-paper hover:bg-cream text-ink font-semibold text-base border border-line transition-colors flex items-center justify-center gap-2 cursor-pointer text-center focus-within:outline-teal">
              <UploadCloud className="w-5 h-5 text-ink-muted" />
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileUpload}
                disabled={demoLoading}
                className="hidden"
              />
              <span>Upload PDF</span>
            </label>
          </div>
        </main>
      </div>
    );
  }

  // Summary counts
  const criticalCount = tests.filter((t) => t.deviationLevel === "CRITICAL").length;
  const abnormalCount = tests.filter((t) => t.status === "HIGH" || t.status === "LOW").length;
  const normalCount = tests.filter((t) => t.status === "NORMAL").length;
  const totalPages = Math.max(
    ...tests.map((t) => t.pageNumber),
    ...(scannedPages || []),
    1
  );

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-28">
      <NavBar />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-8">
        {/* Two-Column Desktop Layout */}
        <div className="flex flex-col lg:flex-row items-start gap-8 lg:gap-12">
          {/* Left Summary Rail (Sticky on Desktop) */}
          <aside className="w-full lg:w-72 shrink-0 bg-paper rounded-panel border border-line p-5 sm:p-6 space-y-6 lg:sticky lg:top-20 self-start">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-ink-muted">Lab report</span>
              <h1 className="font-serif font-bold text-xl text-ink leading-snug">
                {reportLabel || "Diagnostic lab report"}
              </h1>
              <p className="text-xs text-ink-muted pt-1">
                {totalPages} {totalPages === 1 ? "page" : "pages"}
              </p>
            </div>

            {/* Severity counts bar */}
            <div className="pt-2 border-t border-line">
              <SeverityBar
                total={tests.length}
                inRange={normalCount}
                outsideRange={abnormalCount}
                needsAttention={criticalCount}
              />
            </div>

            {/* Couldn't Read Summary Section */}
            {(unparsedRows.length > 0 || scannedPages.length > 0) && (
              <div className="pt-4 border-t border-line space-y-2">
                <span className="text-xs font-bold text-ink-muted">Couldn&apos;t read</span>
                <ul className="text-xs text-ink-muted space-y-1">
                  {unparsedRows.map((r, i) => (
                    <li key={`unparsed-${i}`}>• Page {r.pageNumber} row</li>
                  ))}
                  {scannedPages.map((pageNum) => (
                    <li key={`scanned-${pageNum}`}>• Page {pageNum}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Active Age Bracket notice and action */}
            <div className="pt-4 border-t border-line text-xs text-ink-muted space-y-1.5">
              <div>
                <span>Age bracket: </span>
                <strong className="text-ink">{ageBucket} years</strong>
              </div>
              <Link
                href="/settings"
                className="text-teal hover:underline font-semibold block"
              >
                Change age group
              </Link>
            </div>

            {/* Upload another PDF action */}
            <div className="pt-4 border-t border-line space-y-2">
              <label className="w-full py-2.5 px-3 rounded-control bg-cream hover:bg-line/40 text-ink text-xs font-bold border border-line flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-center">
                <UploadCloud className="w-4 h-4 text-ink-muted" />
                <span>Upload another report</span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileUpload}
                  disabled={demoLoading}
                  className="hidden"
                />
              </label>
              {demoLoading && (
                <p className="text-xs text-ink-muted text-center animate-pulse">
                  Analyzing report...
                </p>
              )}
            </div>
          </aside>

          {/* Main Reading Column (about 65 characters wide) */}
          <div className="flex-1 min-w-0">
            <BriefingViewer />
          </div>
        </div>
      </main>

      {/* Persistent Bottom Audio Player Bar */}
      <AudioPlayer />
    </div>
  );
}
