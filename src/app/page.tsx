"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useReportStore } from "@/store/useReportStore";
import { Activity, ArrowRight, FileText, Play, Shield, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HomePage() {
  const router = useRouter();
  const { setSession, ageBucket } = useReportStore();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDemoReport = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/report/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: true, ageBucket }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMsg(data.error || "Failed to load sample demo report.");
        setLoading(false);
        return;
      }

      setSession({
        sessionId: data.sessionId,
        reportLabel: data.reportLabel,
        tests: data.tests,
        unparsedRows: data.unparsedRows,
        scannedPages: data.scannedPages,
        briefingSentences: data.briefing,
        associateAlert: data.associateAlert,
      });

      router.push("/report");
    } catch (err: any) {
      setErrorMsg("Network error loading demo report.");
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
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
        setLoading(false);
        return;
      }

      setSession({
        sessionId: data.sessionId,
        reportLabel: data.reportLabel,
        tests: data.tests,
        unparsedRows: data.unparsedRows,
        scannedPages: data.scannedPages,
        briefingSentences: data.briefing,
        associateAlert: data.associateAlert,
      });

      router.push("/report");
    } catch (err: any) {
      setErrorMsg("Network error uploading report.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <NavBar />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 sm:py-12 flex flex-col items-center">
        {/* Hackathon Badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sky-100 text-sky-900 text-xs sm:text-sm font-bold border border-sky-300 mb-6">
          <span>🇮🇳 Scaler × Wispr Hackathon</span>
          <span>•</span>
          <span>India Runs on Voice</span>
        </div>

        {/* Hero Headline */}
        <h1 className="text-3xl sm:text-5xl font-black text-slate-950 text-center tracking-tight max-w-2xl leading-tight mb-4">
          Understand Your Lab Report With Voice
        </h1>

        <p className="text-lg sm:text-xl text-slate-700 text-center max-w-2xl leading-relaxed mb-8">
          Voice-first explainer designed for adults in India.
          Calm spoken summaries, grounded strictly in your report&apos;s exact numbers.
        </p>

        {errorMsg && (
          <div className="w-full max-w-xl p-4 mb-6 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 text-sm font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl mb-10">
          {/* 1-Tap Demo Mode Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-sky-500 shadow-xl flex flex-col justify-between hover:border-sky-600 transition-all">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center mb-4 shadow-md">
                <Play className="w-6 h-6 ml-0.5" />
              </div>
              <h2 className="text-xl font-black text-slate-950 mb-2">1-Tap Demo Mode</h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Instant judge walkthrough with our bundled 22-page synthetic Indian lab report. Zero API keys or login required.
              </p>
            </div>

            <button
              onClick={loadDemoReport}
              disabled={loading}
              className="w-full py-4 px-6 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-base shadow-lg transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              {loading ? (
                <span>Loading Demo...</span>
              ) : (
                <>
                  <span>Load Sample Report</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>

          {/* Upload Custom Report Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-lg flex flex-col justify-between hover:border-slate-300 transition-all">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-slate-800 text-white flex items-center justify-center mb-4 shadow-md">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-black text-slate-950 mb-2">Upload Your Lab PDF</h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Upload your digital pathology report. Coordinate extraction parses tests, ranges, and flags automatically.
              </p>
            </div>

            <label className="w-full py-4 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-base shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 text-center">
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileUpload}
                disabled={loading}
                className="hidden"
              />
              <span>Select Lab PDF</span>
            </label>
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="p-4 rounded-2xl bg-white border border-slate-200">
            <span className="text-2xl mb-1 block">🔒</span>
            <h3 className="font-bold text-sm text-slate-900">Privacy-First</h3>
            <p className="text-xs text-slate-600 mt-1">Raw PDFs &amp; clinical numbers are never saved in the database.</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200">
            <span className="text-2xl mb-1 block">🎙️</span>
            <h3 className="font-bold text-sm text-slate-900">Indian Voice Q&amp;A</h3>
            <p className="text-xs text-slate-600 mt-1">Understand lay terms like &quot;sugar&quot;, &quot;kidney&quot;, &quot;cholesterol&quot;.</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200">
            <span className="text-2xl mb-1 block">🛡️</span>
            <h3 className="font-bold text-sm text-slate-900">Clinical Guardrails</h3>
            <p className="text-xs text-slate-600 mt-1">Automatic 112 emergency routing and prescriptive advice refusal.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
