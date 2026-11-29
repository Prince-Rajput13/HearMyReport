"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { HistorySkeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/lib/auth-client";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import type { BriefingParagraph, BriefingParagraphKind, BriefingSentence } from "@/types/domain";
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

const PARAGRAPH_LABELS: Record<BriefingParagraphKind, string> = {
  overview: "Overview",
  attention: "Needs attention",
  above: "Above range",
  below: "Below range",
  within: "Within range",
  no_range: "No range printed",
  not_included: "Not included",
  closing: "Closing",
};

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
  briefingParagraphs?: BriefingParagraph[];
  templateSentences?: BriefingSentence[];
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
  const [showFactsBySession, setShowFactsBySession] = useState<Record<string, boolean>>({});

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
    } catch {}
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

  const toggleFacts = (sessionId: string) => {
    setShowFactsBySession((prev) => ({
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
    } catch {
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
          briefingParagraphs: data.briefingParagraphs || [],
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

  const handleReplay = async (text: string, knownClipId?: string) => {
    if (knownClipId) {
      sharedAudioController.playClip(`/api/tts/clip/${knownClipId}`, text);
      return;
    }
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
    } catch {
      sharedAudioController.playSpeech(text);
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex flex-col bg-cream text-ink">
        <NavBar />
        <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
          <HistorySkeleton />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <NavBar />

      <main className="flex-1 max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
          <div className="space-y-1">
            <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
              Report history
            </h1>
            <p className="font-sans text-[13px] text-ink-muted">
              Read and replay narrated briefings, fact sentences, and questions from past reports.
            </p>
          </div>

          {sessions.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteHistory}
              disabled={deleting}
              className="h-10 px-4 inline-flex items-center gap-1.5 rounded-control text-[15px] font-semibold text-rose hover:bg-rose-tint border border-rose-line bg-paper transition-all duration-150 self-start sm:self-auto cursor-pointer"
            >
              <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>{deleting ? "Deleting..." : "Delete history"}</span>
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="p-4 rounded-control bg-paper border border-line text-ink text-[15px]">
            {statusMessage}
          </div>
        )}

        {loading ? (
          <HistorySkeleton />
        ) : sessions.length === 0 ? (
          <div className="bg-paper rounded-panel p-6 border border-line max-w-md space-y-4">
            <div className="w-10 h-10 rounded-control bg-rose-tint text-rose flex items-center justify-center border border-rose-line">
              <FileText className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </div>
            <h2 className="font-sans text-[20px] font-semibold tracking-[-0.01em] text-ink">
              Nothing here yet
            </h2>
            <p className="text-[16px] text-ink-muted leading-relaxed">
              After you open or upload a report, its narrated briefing, saved PDF, and question
              history appear here.
            </p>
            <div className="pt-1">
              <Link
                href="/report"
                className="inline-flex h-10 items-center px-5 rounded-control bg-rose hover:brightness-92 text-cream font-semibold text-[15px] transition-all duration-150"
              >
                Go to report briefing
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {sessions.map((sess) => {
              const isExpanded = expandedSessions[sess.id] ?? false;
              const showFacts = showFactsBySession[sess.id] ?? false;

              const paragraphs = sess.briefingParagraphs || [];
              const legacyBriefingItems = sess.items.filter(
                (i) => i.kind === "BRIEFING" || i.kind === "ALERT"
              );
              const templateSentences = sess.templateSentences || [];
              const qaItems = sess.items.filter((i) => i.kind === "QA");

              return (
                <div
                  key={sess.id}
                  className="bg-paper rounded-panel border border-line overflow-hidden"
                >
                  {/* Expandable Session Card Header */}
                  <div
                    onClick={() => toggleSession(sess.id)}
                    className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-cream/40 transition-colors duration-150 select-none"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FileText className="w-[18px] h-[18px] text-teal shrink-0" strokeWidth={1.5} />
                        <h2 className="font-sans text-[20px] font-semibold tracking-[-0.01em] text-ink">
                          {sess.reportLabel}
                        </h2>
                      </div>
                      <p className="text-[13px] text-ink-muted">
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
                        className="h-10 inline-flex items-center gap-1.5 px-4 rounded-control text-[15px] font-semibold bg-rose text-cream hover:brightness-92 transition-all duration-150 cursor-pointer"
                        title="Reopen report in briefing view"
                      >
                        <ExternalLink className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        <span>{reopeningId === sess.id ? "Opening..." : "Open report"}</span>
                      </button>

                      {sess.hasPdf && (
                        <a
                          href={`/api/report/${sess.id}/download`}
                          onClick={(e) => e.stopPropagation()}
                          download={sess.pdfFileName || "report.pdf"}
                          className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-control text-[15px] font-semibold bg-paper hover:bg-rose-tint text-rose border border-rose-line transition-all duration-150 cursor-pointer"
                          title="Download original uploaded PDF"
                        >
                          <Download className="w-[18px] h-[18px] text-rose" strokeWidth={1.5} />
                          <span>PDF</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, sess.id)}
                        disabled={deletingId === sess.id}
                        className="h-10 inline-flex items-center gap-1.5 px-3 rounded-control text-[15px] font-semibold text-rose hover:bg-rose-tint border border-rose-line bg-paper transition-all duration-150 cursor-pointer"
                        title="Delete this report"
                      >
                        <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        <span className="sr-only sm:not-sr-only">
                          {deletingId === sess.id ? "..." : "Delete"}
                        </span>
                      </button>

                      <div className="w-10 h-10 rounded-control bg-cream flex items-center justify-center text-ink-muted border border-line">
                        {isExpanded ? (
                          <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        ) : (
                          <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inside opened session */}
                  {isExpanded && (
                    <div className="px-6 pb-6 pt-4 border-t border-line space-y-8">
                      {/* Section 1: Report briefing (Paragraphs default + "Facts" toggle) */}
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-line">
                          <h3 className="font-sans text-[20px] font-semibold tracking-[-0.01em] text-ink">
                            Report briefing
                          </h3>

                          {(paragraphs.length > 0 || templateSentences.length > 0 || legacyBriefingItems.length > 0) && (
                            <button
                              type="button"
                              onClick={() => toggleFacts(sess.id)}
                              aria-pressed={showFacts}
                              className={`h-10 px-3.5 rounded-control text-[15px] font-semibold border transition-all duration-150 cursor-pointer ${
                                showFacts
                                  ? "bg-rose text-cream border-rose"
                                  : "bg-paper text-rose border-rose-line hover:bg-rose-tint"
                              }`}
                            >
                              {showFacts ? "Facts (showing)" : "Facts"}
                            </button>
                          )}
                        </div>

                        {!showFacts && paragraphs.length > 0 ? (
                          <div className="space-y-3">
                            {paragraphs.map((para) => (
                              <div
                                key={para.id}
                                className={`p-5 rounded-control border flex items-start justify-between gap-4 bg-paper ${
                                  para.kind === "attention"
                                    ? "border-line border-l-[3px] border-l-rose"
                                    : "border-line"
                                }`}
                              >
                                <div className="flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted">
                                    <span className="font-semibold text-ink">
                                      {PARAGRAPH_LABELS[para.kind] || "Paragraph"}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{para.source === "llm" ? "Narrated" : "Template"}</span>
                                    {para.verified && (
                                      <span className="inline-flex items-center gap-1 text-teal font-medium">
                                        <CheckCircle2 className="w-[14px] h-[14px]" strokeWidth={1.5} />
                                        <span>Verified</span>
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-sans text-[15px] leading-[1.6] text-ink font-num tabular-nums">
                                    {para.text}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleReplay(para.spokenText || para.text, para.clipId)}
                                  title="Replay paragraph audio"
                                  aria-label={`Replay ${PARAGRAPH_LABELS[para.kind] || "briefing"} paragraph`}
                                  className="w-10 h-10 rounded-control text-teal hover:bg-teal-tint border border-teal/30 bg-paper shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer"
                                >
                                  <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : templateSentences.length > 0 ? (
                          <div className="space-y-2">
                            {templateSentences.map((sent) => (
                              <div
                                key={sent.id}
                                className={`p-4 rounded-control border flex items-start justify-between gap-3 bg-paper ${
                                  sent.kind === "ALERT"
                                    ? "border-line border-l-[3px] border-l-rose"
                                    : "border-line"
                                }`}
                              >
                                <div className="flex-1 space-y-1">
                                  {sent.kind === "ALERT" && (
                                    <span className="inline-block text-[13px] font-semibold text-rose">
                                      Needs attention
                                    </span>
                                  )}
                                  <p className="font-sans text-[15px] leading-[1.6] text-ink font-num tabular-nums">
                                    {sent.text}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleReplay(sent.text, sent.clipId)}
                                  title="Replay spoken fact"
                                  aria-label="Replay spoken fact"
                                  className="w-10 h-10 rounded-control text-teal hover:bg-teal-tint border border-teal/30 bg-paper shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer"
                                >
                                  <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : legacyBriefingItems.length > 0 ? (
                          <div className="space-y-2">
                            {legacyBriefingItems.map((item) => (
                              <div
                                key={item.id}
                                className={`p-4 rounded-control border flex items-start justify-between gap-3 ${
                                  item.kind === "ALERT"
                                    ? "bg-rose-tint border-rose-line"
                                    : "bg-cream border-line"
                                }`}
                              >
                                <div className="flex-1 space-y-1">
                                  {item.kind === "ALERT" && (
                                    <span className="inline-block text-[13px] font-semibold text-rose">
                                      Needs attention
                                    </span>
                                  )}
                                  <p className="font-sans text-[18px] leading-[1.65] text-ink">
                                    {item.spokenText}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleReplay(item.spokenText)}
                                  title="Replay spoken statement"
                                  aria-label="Replay spoken statement"
                                  className="w-10 h-10 rounded-control text-teal hover:bg-teal-tint border border-teal/30 bg-paper shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer"
                                >
                                  <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[15px] text-ink-muted py-1">
                            No report briefing saved for this session.
                          </p>
                        )}
                      </div>

                      {/* Section 2: Questions & Answers */}
                      <div className="space-y-4">
                        <h3 className="font-sans text-[19px] font-semibold tracking-[-0.01em] text-ink pb-2 border-b border-line">
                          Questions and answers ({qaItems.length})
                        </h3>

                        {qaItems.length === 0 ? (
                          <p className="text-[15px] text-ink-muted py-1">
                            No questions recorded for this session.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {qaItems.map((item) => (
                              <div
                                key={item.id}
                                className="p-4 rounded-control bg-cream border border-line space-y-2.5"
                              >
                                {item.userQuestionText && (
                                  <p className="font-sans text-[16px] font-semibold text-ink">
                                    <span className="text-rose-ink">You asked: </span>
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
                                        <span className="text-rose font-semibold font-num tabular-nums">
                                          {c.value} {c.unit}
                                        </span>
                                        <span className="text-ink-muted">·</span>
                                        <span className="text-ink-muted font-num tabular-nums">
                                          page {c.page}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <p className="font-sans text-[15px] leading-[1.6] text-ink font-num tabular-nums">
                                  {item.spokenText}
                                </p>

                                <div className="pt-2 flex items-center justify-between border-t border-line text-[13px]">
                                  <button
                                    type="button"
                                    onClick={() => handleReplay(item.spokenText)}
                                    className="inline-flex items-center gap-1.5 font-semibold text-teal hover:underline cursor-pointer"
                                  >
                                    <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                                    <span>Replay</span>
                                  </button>

                                  <div className="flex items-center gap-3 text-ink-muted">
                                    {item.verified && (
                                      <span className="inline-flex items-center gap-1 text-teal font-medium">
                                        <CheckCircle2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                                        <span>Audio checked</span>
                                      </span>
                                    )}
                                    <span className="font-num tabular-nums">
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
