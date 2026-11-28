"use client";

import { useReportStore } from "@/store/useReportStore";
import { Check, ChevronRight, Code, ShieldCheck, X } from "lucide-react";

export function TraceDrawer() {
  const {
    traceDrawerOpen,
    setTraceDrawerOpen,
    tests,
    unparsedRows,
    scannedPages,
    latestResolutionTrace,
    ageBucket,
    associateAlert,
  } = useReportStore();

  if (!traceDrawerOpen) {
    return (
      <button
        onClick={() => setTraceDrawerOpen(true)}
        className="fixed bottom-6 right-6 z-40 px-4 py-2.5 rounded-full bg-[#111827] text-white font-bold text-xs flex items-center gap-2 shadow-2xl hover:bg-[#1F2937] transition-all border border-[#374151] active:scale-95 cursor-pointer"
      >
        <Code className="w-4 h-4 text-[#DC2626]" />
        <span>Clinical Trace Drawer</span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-2xs flex justify-end">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-[#E5E7EB] animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-4 border-b border-[#E5E7EB] flex items-center justify-between bg-[#FAFAFA]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#DC2626]" />
            <div>
              <h2 className="font-extrabold text-base text-[#111827]">Clinical Audit &amp; Trace Drawer</h2>
              <p className="text-xs text-[#6B7280]">Hackathon Inspection &amp; Guardrails Engine</p>
            </div>
          </div>
          <button
            onClick={() => setTraceDrawerOpen(false)}
            className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#E5E7EB] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs text-[#374151]">
          {/* Active Age Bracket */}
          <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA]">
            <span className="font-extrabold uppercase text-[10px] text-[#DC2626] tracking-wider">
              Active Age Bracket
            </span>
            <p className="text-sm font-bold text-[#991B1B] mt-0.5">
              {ageBucket} Years (Deterministic Indian Reference Range Selector)
            </p>
          </div>

          {/* Q&A Ladder Resolution Trace */}
          <div>
            <h3 className="font-extrabold text-sm text-[#111827] uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span>🪜</span> Q&amp;A Resolution Ladder Trace
            </h3>
            {latestResolutionTrace.length > 0 ? (
              <div className="p-3.5 rounded-2xl bg-[#111827] text-slate-200 font-mono text-[11px] space-y-1.5 max-h-48 overflow-y-auto">
                {latestResolutionTrace.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{step}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[#6B7280] italic p-3 bg-[#F9FAFB] rounded-xl border border-[#E5E7EB]">
                No Q&amp;A resolution executed yet. Ask a question to view live ladder evaluation.
              </p>
            )}
          </div>

          {/* 6 Mandatory Safety Validators Verification */}
          <div>
            <h3 className="font-extrabold text-sm text-[#111827] uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span>🛡️</span> Locked Safety Validators (6/6 Active)
            </h3>
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-[#065F46] font-semibold text-[11px]">
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 1: Strict Digit Rejection (<code>/\d/</code>) in explanations</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 2: Max 1 sentence &amp; max 25 words length caps</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 3: Banned diagnostic &amp; prescriptive medical vocabulary</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 4: Mandatory hedged verb (can, may, might, usually)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 5: Polarity direction lock (HIGH cannot say reduced)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>Rule 6: Null explanation mandate for NORMAL / UNSPECIFIED</span>
              </div>
            </div>
          </div>

          {/* Close Associate Alert State */}
          {associateAlert && (
            <div>
              <h3 className="font-extrabold text-sm text-[#111827] uppercase tracking-wider mb-2">
                🚨 Close Associate Alert State
              </h3>
              <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] space-y-1 text-[#991B1B]">
                <p><strong>Associate Opted In:</strong> {associateAlert.optedIn ? "Yes" : "No"}</p>
                <p><strong>Email Sent:</strong> {associateAlert.emailSent ? "Yes" : "No"}</p>
                <p className="truncate"><strong>WhatsApp Link:</strong> {associateAlert.whatsappUrl}</p>
              </div>
            </div>
          )}

          {/* Extracted Tests Table */}
          <div>
            <h3 className="font-extrabold text-sm text-[#111827] uppercase tracking-wider mb-2">
              🧪 Parsed Test Results ({tests.length} Total)
            </h3>
            <div className="border border-[#E5E7EB] rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F9FAFB] text-[10px] uppercase font-bold text-[#4B5563] sticky top-0">
                  <tr>
                    <th className="p-2.5">Test Name</th>
                    <th className="p-2.5">Value</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Deviation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] font-mono text-[11px]">
                  {tests.map((t, i) => (
                    <tr key={i} className="hover:bg-[#FAFAFA]">
                      <td className="p-2.5 font-sans font-semibold text-[#111827]">{t.name}</td>
                      <td className="p-2.5">{t.value} {t.unit}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                            t.status === "HIGH" || t.status === "LOW"
                              ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                              : t.status === "NORMAL"
                              ? "bg-[#ECFDF5] text-[#059669] border border-emerald-200"
                              : "bg-[#F3F4F6] text-[#4B5563]"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="p-2.5 font-bold text-[#DC2626]">{t.deviationLevel || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Scanned & Unparsed Status */}
          <div className="space-y-1 text-[#6B7280]">
            <p><strong>Scanned Unsupported Pages:</strong> {scannedPages.length > 0 ? scannedPages.join(", ") : "None"}</p>
            <p><strong>Unparsed Corrupted Rows:</strong> {unparsedRows.length}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
