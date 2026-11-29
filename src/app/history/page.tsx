"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Trash2,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface HistorySessionItem {
  id: string;
  kind: string;
  userQuestionText: string | null;
  spokenText: string;
  citations: Array<{
    testName: string;
    value: string;
    unit: string;
    range: string;
    status: string;
    page: number;
  }>;
  verified: boolean;
  createdAt: string;
}

interface HistoryReportSession {
  id: string;
  reportLabel: string;
  pdfFileName?: string | null;
  hasPdf?: boolean;
  hasParsedReport?: boolean;
  createdAt: string;
  items: HistorySessionItem[];
}

export default function HistoryPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const { demoMode, setSession } = useReportStore();

  const [sessions, setSessions] = useState<HistoryReportSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/history");
      const data = await res.json();
      if (data.sessions) {
        setSessions(data.sessions);
        if (data.sessions.length > 0) {
          setExpandedSessions({ [data.sessions[0].id]: true });
        }
      }
    } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const toggleSession = (sessionId: string) => {
    setExpandedSessions((prev) => ({
      ...prev,
      [sessionId]: !prev[sessionId],
    }));
  };

  const handleDeleteHistory = async () => {
    if (!confirm("Are you sure you want to delete your entire history? This cannot be undone.")) {
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch("/api/history", { method: "DELETE" });
      const data = await res.json();
      setStatusMessage(data.message || "History deleted successfully.");
      setSessions([]);
    } catch (e) {
      setStatusMessage("Failed to delete history.");
    }
    setDeleting(false);
  };

  const handleOpenReport = async (sessionId: string) => {
    setReopeningId(sessionId);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/report/${sessionId}`);
      const data = await res.json();
      if (res.ok && data.sessionId) {
        setSession({
          sessionId: data.sessionId,
          reportLabel: data.reportLabel,
          tests: data.tests || [],
          unparsedRows: data.unparsedRows || [],
          scannedPages: data.scannedPages || [],
          briefingSentences: data.briefing || [],
          associateAlert: data.associateAlert || null,
        });
        router.push("/report");
        return;
      }
      setStatusMessage(data.error || "Could not reopen report.");
    } catch {
      setStatusMessage("Failed to reopen report session.");
    } finally {
      setReopeningId(null);
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this report session and its saved PDF?")) {
      return;
    }
    setDeletingId(sessionId);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/report/${sessionId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        setStatusMessage("Report deleted successfully.");
      } else {
        setStatusMessage(data.error || "Failed to delete report.");
      }
    } catch {
      setStatusMessage("Failed to delete report.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleReplay = async (text: string) => {
    try {
      const res = await fetch("/api/tts/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (data.clipId) {
        sharedAudioController.playClip(`/api/tts/clip/${data.clipId}`, text);
      } else {
        sharedAudioController.playSpeech(text);
      }
    } catch (e) {
      sharedAudioController.playSpeech(text);
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <NavBar />

      <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
          <div>
            <h1 className="font-serif text-[30px] font-bold text-ink leading-tight">
              Report history
            </h1>
            <p className="font-sans text-[14px] text-ink-muted mt-1">
              Read and replay every spoken sentence from past reports and questions.
            </p>
          </div>

          {sessions.length > 0 && (
            <button
              onClick={handleDeleteHistory}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-bold text-rose hover:bg-rose-tint border border-line transition-colors self-start sm:self-auto cursor-pointer focus-visible:outline-teal"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deleting ? "Deleting..." : "Delete history"}</span>
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="p-3 rounded-control bg-paper border border-line text-ink text-sm">
            {statusMessage}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-ink-muted text-sm">Loading past reports...</div>
        ) : sessions.length === 0 ? (
          <div className="bg-paper rounded-panel p-10 border border-line text-center max-w-md mx-auto space-y-4">
            <div className="w-12 h-12 rounded-control bg-cream text-ink mx-auto flex items-center justify-center border border-line">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-xl font-bold text-ink">Nothing here yet</h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              After you listen to a report, you can read and replay every sentence here.
            </p>
            <div className="pt-2">
              <Link
                href="/report"
                className="inline-block py-2.5 px-5 rounded-control bg-teal hover:opacity-90 text-paper font-bold text-sm transition-opacity"
              >
                Try the sample report
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {sessions.map((sess) => {
              const isExpanded = expandedSessions[sess.id] ?? false;
              const briefingItems = sess.items.filter(
                (i) => i.kind === "BRIEFING" || i.kind === "ALERT"
              );
              const qaItems = sess.items.filter((i) => i.kind === "QA");

              return (
                <div
                  key={sess.id}
                  className="bg-paper rounded-panel border border-line overflow-hidden"
                >
                  {/* Expandable Session Card Header */}
                  <div
                    onClick={() => toggleSession(sess.id)}
                    className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-cream/40 transition-colors select-none"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-teal" />
                        <h2 className="font-serif text-lg font-bold text-ink">
                          {sess.reportLabel}
                        </h2>
                      </div>
                      <p className="text-xs text-ink-muted">
                        Analyzed on{" "}
                        {new Date(sess.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenReport(sess.id);
                        }}
                        disabled={reopeningId === sess.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold bg-teal text-cream hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-teal"
                        title="Reopen report in briefing view"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{reopeningId === sess.id ? "Opening..." : "Open report"}</span>
                      </button>

                      {sess.hasPdf && (
                        <a
                          href={`/api/report/${sess.id}/download`}
                          onClick={(e) => e.stopPropagation()}
                          download={sess.pdfFileName || "report.pdf"}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold bg-cream hover:bg-line/40 text-ink border border-line transition-colors cursor-pointer focus-visible:outline-teal"
                          title="Download original uploaded PDF"
                        >
                          <Download className="w-3.5 h-3.5 text-ink-muted" />
                          <span>PDF</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, sess.id)}
                        disabled={deletingId === sess.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-control text-xs font-semibold text-rose hover:bg-rose-tint border border-line transition-colors cursor-pointer focus-visible:outline-teal"
                        title="Delete this report"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="sr-only sm:not-sr-only">{deletingId === sess.id ? "..." : "Delete"}</span>
                      </button>

                      <div className="w-7 h-7 rounded-control bg-cream flex items-center justify-center text-ink-muted border border-line ml-1">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inside opened session: Grouped sections */}
                  {isExpanded && (
                    <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-line space-y-6">
                      {/* Section 1: Full Report Briefing */}
                      <div className="space-y-3">
                        <h3 className="font-serif text-base font-bold text-ink pb-1.5 border-b border-line">
                          Report briefing ({briefingItems.length} spoken statements)
                        </h3>

                        {briefingItems.length === 0 ? (
                          <p className="text-xs text-ink-muted italic py-1">
                            No briefing sentences saved for this session.
                          </p>
                        ) : (
                          <div className="space-y-2 pt-1">
                            {briefingItems.map((item) => (
                              <div
                                key={item.id}
                                className={`p-3.5 rounded-control border text-left flex items-start justify-between gap-3 ${
                                  item.kind === "ALERT"
                                    ? "bg-rose-tint border-rose text-rose"
                                    : "bg-cream border-line text-ink"
                                }`}
                              >
                                <div className="flex-1 space-y-1">
                                  {item.kind === "ALERT" && (
                                    <span className="inline-block text-[11px] font-bold text-rose">
                                      Needs attention
                                    </span>
                                  )}
                                  <p className="font-serif text-[18px] leading-[1.65] text-ink">
                                    {item.spokenText}
                                  </p>
                                </div>

                                <button
                                  onClick={() => handleReplay(item.spokenText)}
                                  title="Replay spoken statement"
                                  className="p-1.5 rounded-control text-teal hover:text-ink hover:bg-cream border border-line shrink-0 transition-colors cursor-pointer focus-visible:outline-teal"
                                  aria-label="Replay spoken statement"
                                >
                                  <Volume2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Section 2: Questions & Answers */}
                      <div className="space-y-3">
                        <h3 className="font-serif text-base font-bold text-ink pb-1.5 border-b border-line">
                          Questions and answers ({qaItems.length})
                        </h3>

                        {qaItems.length === 0 ? (
                          <p className="text-xs text-ink-muted italic py-1">
                            No questions recorded for this session.
                          </p>
                        ) : (
                          <div className="space-y-3 pt-1">
                            {qaItems.map((item) => (
                              <div
                                key={item.id}
                                className="p-4 rounded-control bg-cream border border-line space-y-2.5"
                              >
                                {item.userQuestionText && (
                                  <p className="font-sans text-[16px] font-bold text-ink">
                                    <span className="text-teal">You asked: </span>
                                    &ldquo;{item.userQuestionText}&rdquo;
                                  </p>
                                )}

                                {item.citations && item.citations.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {item.citations.map((c, i) => (
                                      <span
                                        key={i}
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control bg-paper border border-line text-[13px] font-sans text-ink"
                                      >
                                        <span className="font-semibold text-ink">{c.testName}:</span>
                                        <span className="text-rose font-bold font-num tabular-nums">{c.value} {c.unit}</span>
                                        <span className="text-ink-muted">·</span>
                                        <span className="text-ink-muted font-num tabular-nums">page {c.page}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <p className="font-serif text-[18px] leading-[1.65] text-ink">
                                  {item.spokenText}
                                </p>

                                <div className="pt-2 flex items-center justify-between border-t border-line text-xs">
                                  <button
                                    onClick={() => handleReplay(item.spokenText)}
                                    className="inline-flex items-center gap-1.5 font-bold text-teal hover:underline cursor-pointer"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>Replay</span>
                                  </button>

                                  <div className="flex items-center gap-2 text-ink-muted">
                                    {item.verified && (
                                      <span className="inline-flex items-center gap-1 text-teal font-medium">
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>Audio checked</span>
                                      </span>
                                    )}
                                    <span>
                                      {new Date(item.createdAt).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
