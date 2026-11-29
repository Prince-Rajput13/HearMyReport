"use client";

import React, { useEffect, useState } from "react";
import { BriefingViewer } from "@/components/report/BriefingViewer";
import { ReportSidebar } from "@/components/report/ReportSidebar";
import { InlineQAChat } from "@/components/qa/InlineQAChat";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { NavBar } from "@/components/navbar/NavBar";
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

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-32">
      <NavBar />

      <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8">
        {/* Two-Column Desktop Layout */}
        <div className="flex flex-col lg:flex-row items-start justify-center gap-10">
          {/* Main Reading Column (720px) */}
          <div className="w-full lg:w-[720px] lg:max-w-[720px] space-y-10">
            {/* Spoken RAG Briefing */}
            <BriefingViewer />

            {/* Inline Voice & Chat Q&A Session */}
            <InlineQAChat />
          </div>

          {/* Sticky Sidebar (about 340px): Report Overview & Top 5 Priority Issues */}
          <aside className="w-full lg:w-[340px] shrink-0 lg:sticky lg:top-20 space-y-6">
            <ReportSidebar />

            {/* Upload another PDF action */}
            <div className="bg-paper rounded-panel border border-line p-5 space-y-3">
              <div className="text-xs text-ink-muted flex items-center justify-between">
                <span>Age bracket: <strong className="text-ink">{ageBucket} yrs</strong></span>
                <Link href="/settings" className="text-teal hover:underline font-semibold">
                  Change
                </Link>
              </div>

              <label className="w-full py-2.5 px-3 rounded-control bg-cream hover:bg-line/40 text-ink text-xs font-semibold border border-line flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-center focus-within:outline-teal">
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
                  Analyzing uploaded report...
                </p>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Persistent Bottom Audio Player Bar */}
      <AudioPlayer />
    </div>
  );
}
