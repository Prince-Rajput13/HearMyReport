"use client";

import { BriefingViewer } from "@/components/report/BriefingViewer";
import { TraceDrawer } from "@/components/debug/TraceDrawer";
import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  FileText,
  MessageSquare,
  Play,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function ReportPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const {
    sessionId,
    reportLabel,
    tests,
    ageBucket,
    briefingSentences,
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
    } catch (e: any) {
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
    } catch (err: any) {
      setErrorMsg("Network error uploading report.");
    }
    setDemoLoading(false);
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="animate-pulse text-[#4B5563] font-semibold">Loading...</div>
      </div>
    );
  }

  // If no report loaded yet
  if (!sessionId || briefingSentences.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
        <NavBar />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-16 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mb-6 shadow-xs border border-[#FECACA]">
            <FileText className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-[#111827] mb-3 tracking-tight">
            No Active Report Loaded
          </h1>
          <p className="text-base text-[#4B5563] mb-8 leading-relaxed">
            Please load the bundled sample Indian diagnostic report or upload your pathology PDF to begin the voice explanation.
          </p>

          {errorMsg && (
            <div className="w-full p-4 mb-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-4 w-full">
            <button
              onClick={loadDemo}
              disabled={demoLoading}
              className="flex-1 py-4 px-6 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white font-extrabold text-base shadow-md transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{demoLoading ? "Loading Sample..." : "Load Sample Report"}</span>
            </button>

            <label className="flex-1 py-4 px-6 rounded-2xl bg-white hover:bg-[#F9FAFB] text-[#111827] font-extrabold text-base border-2 border-[#E5E7EB] hover:border-[#D1D5DB] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 text-center shadow-xs">
              <UploadCloud className="w-5 h-5 text-[#4B5563]" />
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

  // Summary counts computed directly from parsed tests
  const criticalCount = tests.filter((t) => t.deviationLevel === "CRITICAL").length;
  const abnormalCount = tests.filter((t) => t.status === "HIGH" || t.status === "LOW").length;
  const normalCount = tests.filter((t) => t.status === "NORMAL").length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-6 sm:py-10 space-y-8">
        {/* Report Overview Header in Medical White & Red */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5E7EB] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-black uppercase tracking-wider bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] px-2.5 py-0.5 rounded-md">
                Active Session
              </span>
              <span className="text-xs font-bold text-[#4B5563]">
                Age Bracket: <strong className="text-[#111827]">{ageBucket} Yrs</strong>
              </span>
              <Link
                href="/settings"
                className="text-xs font-bold text-[#DC2626] hover:text-[#B91C1C] underline ml-1"
              >
                Change Age
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight">
              {reportLabel || "Laboratory Pathology Report"}
            </h1>
          </div>

          {/* Quick Metrics Badges (Synchronized with exact parsed tests) */}
          <div className="flex items-center gap-3">
            <div className="px-4 py-2.5 rounded-2xl bg-[#F3F4F6] text-center min-w-20">
              <span className="block text-xl font-black text-[#111827]">{tests.length}</span>
              <span className="text-[10px] uppercase font-bold text-[#4B5563]">Tests</span>
            </div>

            <div className="px-4 py-2.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-center min-w-22">
              <span className="block text-xl font-black text-[#DC2626]">{abnormalCount}</span>
              <span className="text-[10px] uppercase font-bold text-[#991B1B]">Abnormal</span>
            </div>

            {criticalCount > 0 && (
              <div className="px-4 py-2.5 rounded-2xl bg-[#DC2626] text-center min-w-20 shadow-xs">
                <span className="block text-xl font-black text-white">{criticalCount}</span>
                <span className="text-[10px] uppercase font-bold text-red-100">Critical</span>
              </div>
            )}
          </div>
        </div>

        {/* Spoken Audio Briefing Viewer */}
        <section aria-label="Spoken Briefing">
          <BriefingViewer />
        </section>

        {/* Floating Clinical Trace Drawer */}
        <TraceDrawer />
      </main>
    </div>
  );
}
