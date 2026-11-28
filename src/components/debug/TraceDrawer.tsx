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
        className="fixed bottom-6 right-6 z-40 px-3.5 py-2 rounded-control bg-paper text-ink font-bold text-xs flex items-center gap-2 shadow-sm hover:bg-cream transition-colors border border-line active:scale-95 cursor-pointer"
      >
        <Code className="w-3.5 h-3.5 text-teal" />
        <span>Clinical trace audit</span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink/40 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-xl bg-paper h-full shadow-md flex flex-col border-l border-line animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-4 border-b border-line flex items-center justify-between bg-cream">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal" />
            <div>
              <h2 className="font-serif font-bold text-base text-ink">Clinical audit and trace</h2>
              <p className="text-xs text-ink-muted">Inspection and safety guardrails engine</p>
            </div>
          </div>
          <button
            onClick={() => setTraceDrawerOpen(false)}
            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-line/40 transition-colors cursor-pointer"
            aria-label="Close trace audit"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs text-ink">
          {/* Active Age Bracket */}
          <div className="p-3.5 rounded-panel bg-cream border border-line">
            <span className="font-bold text-xs text-ink-muted">
              Active age bracket
            </span>
            <p className="text-sm font-bold text-ink mt-0.5">
              {ageBucket} years (Deterministic Indian reference range selector)
            </p>
          </div>

          {/* Q&A Ladder Resolution Trace */}
          <div>
            <h3 className="font-serif font-bold text-sm text-ink mb-2 flex items-center gap-1.5">
              <span>Ladder:</span> Q&amp;A resolution ladder trace
            </h3>
            {latestResolutionTrace.length > 0 ? (
              <div className="p-3.5 rounded-panel bg-cream text-ink font-mono text-xs space-y-1.5 max-h-48 overflow-y-auto border border-line">
                {latestResolutionTrace.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-teal shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{step}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-ink-muted italic p-3 bg-cream rounded-control border border-line">
                No Q&amp;A resolution executed yet. Ask a question to view live ladder evaluation.
              </p>
            )}
          </div>

          {/* 6 Mandatory Safety Validators Verification */}
          <div>
            <h3 className="font-serif font-bold text-sm text-ink mb-2 flex items-center gap-1.5">
              <span>Safety:</span> Locked clinical safety validators (6/6 active)
            </h3>
            <div className="space-y-1.5 p-3.5 rounded-panel bg-teal-tint border border-teal text-teal font-medium text-xs">
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 1: Strict digit rejection in explanations</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 2: Max 1 sentence and max 25 words length caps</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 3: Banned diagnostic and prescriptive medical vocabulary</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 4: Mandatory hedged verb (can, may, might, usually)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 5: Polarity direction lock (HIGH cannot say reduced)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-teal shrink-0" />
                <span>Rule 6: Null explanation mandate for NORMAL and UNSPECIFIED</span>
              </div>
            </div>
          </div>

          {/* Close Associate Alert State */}
          {associateAlert && (
            <div>
              <h3 className="font-serif font-bold text-sm text-ink mb-2">
                Close associate alert state
              </h3>
              <div className="p-3.5 rounded-panel bg-rose-tint border border-rose space-y-1 text-rose text-xs">
                <p><strong>Associate opted in:</strong> {associateAlert.optedIn ? "Yes" : "No"}</p>
                <p><strong>Email sent:</strong> {associateAlert.emailSent ? "Yes" : "No"}</p>
                <p className="truncate"><strong>WhatsApp link:</strong> {associateAlert.whatsappUrl}</p>
              </div>
            </div>
          )}

          {/* Extracted Tests Table */}
          <div>
            <h3 className="font-serif font-bold text-sm text-ink mb-2">
              Parsed test results ({tests.length} total)
            </h3>
            <div className="border border-line rounded-control overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-cream text-xs font-bold text-ink-muted sticky top-0 border-b border-line">
                  <tr>
                    <th className="p-2.5">Test Name</th>
                    <th className="p-2.5">Value</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Deviation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono text-xs">
                  {tests.map((t, i) => (
                    <tr key={i} className="hover:bg-cream">
                      <td className="p-2.5 font-sans font-medium text-ink">{t.name}</td>
                      <td className="p-2.5">{t.value} {t.unit}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-control text-xs font-medium ${
                            t.status === "HIGH" || t.status === "LOW"
                              ? "bg-rose-tint text-rose border border-rose"
                              : t.status === "NORMAL"
                              ? "bg-teal-tint text-teal border border-teal"
                              : "bg-cream text-ink-muted border border-line"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="p-2.5 font-bold text-rose">{t.deviationLevel || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Scanned & Unparsed Status */}
          <div className="space-y-1 text-ink-muted text-xs">
            <p><strong>Scanned unsupported pages:</strong> {scannedPages.length > 0 ? scannedPages.join(", ") : "None"}</p>
            <p><strong>Unparsed unreadable rows:</strong> {unparsedRows.length}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
