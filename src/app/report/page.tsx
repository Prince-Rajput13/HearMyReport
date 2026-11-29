"use client";

import React, { useEffect, useState } from "react";
import { BriefingViewer } from "@/components/report/BriefingViewer";
import { ReportSidebar } from "@/components/report/ReportSidebar";
import { InlineQAChat } from "@/components/qa/InlineQAChat";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { NavBar } from "@/components/navbar/NavBar";
import { BriefingSkeleton } from "@/components/ui/Skeleton";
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
    tests,
    ageBucket,
    briefingSentences,
    briefingParagraphs,
    demoMode,
    setSession,
  } = useReportStore();

  const [demoLoading, setDemoLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
          briefingParagraphs: data.briefingParagraphs || [],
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

    setUploading(true);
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
        setUploading(false);
        return;
      }

      setSession({
        sessionId: data.sessionId,
        reportLabel: data.reportLabel,
        tests: data.tests || [],
        unparsedRows: data.unparsedRows || [],
        scannedPages: data.scannedPages || [],
        briefingSentences: data.briefing || [],
        briefingParagraphs: data.briefingParagraphs || [],
        associateAlert: data.associateAlert || null,
      });
    } catch {
      setErrorMsg("Network error uploading report.");
    }
    setUploading(false);
    e.target.value = "";
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8">
          <BriefingSkeleton />
        </main>
      </div>
    );
  }

  const hasLoadedReport =
    Boolean(sessionId) && (briefingSentences.length > 0 || briefingParagraphs.length > 0 || tests.length > 0);

  if (!hasLoadedReport) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-start justify-center">
          {uploading || demoLoading ? (
            <div className="w-full space-y-4">
              <p className="text-[15px] font-semibold text-ink">
                {uploading ? "Analyzing uploaded report..." : "Loading sample report..."}
              </p>
              <BriefingSkeleton />
            </div>
          ) : (
            <div className="bg-paper rounded-panel border border-line p-6 w-full space-y-6">
              <div className="w-10 h-10 rounded-control bg-rose-tint text-rose flex items-center justify-center border border-rose-line">
                <FileText className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </div>

              <div className="space-y-2">
                <h1 className="font-serif font-normal text-[34px] text-rose-ink leading-tight">
                  Report briefing
                </h1>
                <p className="text-[16px] text-ink-muted leading-relaxed">
                  Load the sample diagnostic report or upload your pathology PDF to hear a calm,
                  verified spoken briefing of your results.
                </p>
              </div>

              {errorMsg && (
                <div className="w-full p-4 rounded-control bg-rose-tint border border-rose-line text-rose text-[15px] font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 w-full">
                <button
                  type="button"
                  onClick={loadDemo}
                  disabled={demoLoading || uploading}
                  className="flex-1 h-10 px-4 rounded-control bg-rose hover:brightness-92 disabled:opacity-50 text-cream font-semibold text-[15px] transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-[18px] h-[18px] fill-current" strokeWidth={1.5} />
                  <span>Load sample report</span>
                </button>

                <label className="flex-1 h-10 px-4 rounded-control bg-paper hover:bg-rose-tint text-rose font-semibold text-[15px] border border-rose-line transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer">
                  <UploadCloud className="w-[18px] h-[18px] text-rose" strokeWidth={1.5} />
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileUpload}
                    disabled={demoLoading || uploading}
                    className="hidden"
                  />
                  <span>Upload PDF</span>
                </label>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink pb-32">
      <NavBar />

      <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8">
        <div className="flex flex-col lg:flex-row items-start justify-center gap-8">
          {/* Main Reading Column (720px) */}
          <div className="w-full lg:w-[720px] lg:max-w-[720px] space-y-8">
            {uploading ? (
              <div className="space-y-4">
                <p className="text-[15px] font-semibold text-ink">Analyzing uploaded report...</p>
                <BriefingSkeleton />
              </div>
            ) : (
              <>
                <BriefingViewer />
                <InlineQAChat />
              </>
            )}
          </div>

          {/* Sticky Sidebar (340px) */}
          <aside className="w-full lg:w-[340px] shrink-0 lg:sticky lg:top-20 space-y-6">
            <ReportSidebar />

            {/* Upload another PDF card */}
            <div className="bg-paper rounded-panel border border-line p-6 space-y-4">
              <div className="text-[15px] text-ink-muted flex items-center justify-between">
                <span>
                  Age bracket:{" "}
                  <strong className="text-ink font-semibold font-num tabular-nums">
                    {ageBucket} yrs
                  </strong>
                </span>
                <Link href="/settings" className="text-rose hover:underline font-semibold text-[15px]">
                  Change
                </Link>
              </div>

              <label
                className={`w-full h-10 px-4 rounded-control bg-paper hover:bg-rose-tint text-rose text-[15px] font-semibold border border-rose-line flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 ${
                  uploading ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                <UploadCloud className="w-[18px] h-[18px] text-rose" strokeWidth={1.5} />
                <span>Upload another report</span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              {uploading && (
                <div className="space-y-2 pt-1" role="status">
                  <p className="text-[13px] text-ink-muted font-medium">
                    Analyzing uploaded report...
                  </p>
                  <div className="h-2 w-full bg-line/60 rounded-control animate-pulse" />
                </div>
              )}

              {errorMsg && (
                <p className="text-[13px] text-rose font-semibold">{errorMsg}</p>
              )}
            </div>
          </aside>
        </div>
      </main>

      <AudioPlayer />
    </div>
  );
}
