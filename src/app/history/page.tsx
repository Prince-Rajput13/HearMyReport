"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  MessageSquare,
  Sparkles,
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
  createdAt: string;
  items: HistorySessionItem[];
}

export default function HistoryPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const { demoMode } = useReportStore();

  const [sessions, setSessions] = useState<HistoryReportSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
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
        // Expand the first session by default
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

  const handleReplay = async (text: string) => {
    try {
      const res = await fetch("/api/tts/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (data.clipId) {
        new Audio(`/api/tts/clip/${data.clipId}`).play().catch(() => {});
      } else {
        speakFallback(text);
      }
    } catch (e) {
      speakFallback(text);
    }
  };

  const speakFallback = (text: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";

      const voices = window.speechSynthesis.getVoices();
      const preferredNames = ["Google UK English Female", "Samantha", "Veena", "Karen", "Moira", "Fiona"];
      let selectedVoice = voices.find((v) =>
        preferredNames.some((name) => v.name.toLowerCase().includes(name.toLowerCase()))
      );
      if (!selectedVoice) {
        selectedVoice = voices.find(
          (v) =>
            v.lang.startsWith("en") &&
            (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("woman"))
        );
      }
      if (selectedVoice) utt.voice = selectedVoice;
      window.speechSynthesis.speak(utt);
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="animate-pulse text-[#4B5563] font-semibold">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 sm:py-12 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight flex items-center gap-2">
              <Clock className="w-7 h-7 text-[#DC2626]" />
              <span>Report History</span>
            </h1>
            <p className="text-sm text-[#4B5563] mt-1">
              Review previously analyzed reports, spoken briefings, and interactive Q&amp;A exchanges.
            </p>
          </div>

          {sessions.length > 0 && (
            <button
              onClick={handleDeleteHistory}
              disabled={deleting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] font-bold text-sm border border-[#FECACA] transition-all active:scale-95 self-start sm:self-auto cursor-pointer shadow-2xs"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? "Deleting..." : "Delete My History"}</span>
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] font-semibold text-sm">
            {statusMessage}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-[#4B5563] font-semibold">Loading history...</div>
        ) : sessions.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-[#E5E7EB] shadow-sm text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] text-[#DC2626] mx-auto flex items-center justify-center mb-4 border border-[#FECACA]">
              <FileText className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-[#111827] mb-2">No Past History</h2>
            <p className="text-sm text-[#4B5563] mb-6 leading-relaxed">
              You haven&apos;t analyzed any reports yet. Upload or load a demo report to get started.
            </p>
            <Link
              href="/report"
              className="inline-block py-3 px-6 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm shadow-md transition-all active:scale-95"
            >
              Start Explaining
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {sessions.map((sess) => {
              const isExpanded = expandedSessions[sess.id] ?? false;
              const briefingItems = sess.items.filter(
                (i) => i.kind === "BRIEFING" || i.kind === "ALERT"
              );
              const qaItems = sess.items.filter((i) => i.kind === "QA");

              return (
                <div
                  key={sess.id}
                  className="bg-white rounded-3xl border border-[#E5E7EB] shadow-sm overflow-hidden transition-all"
                >
                  {/* Expandable Session Card Header */}
                  <div
                    onClick={() => toggleSession(sess.id)}
                    className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-[#FAFAFA] transition-colors select-none"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#DC2626]" />
                        <h2 className="text-lg font-black text-[#111827]">
                          {sess.reportLabel}
                        </h2>
                      </div>
                      <p className="text-xs text-[#6B7280]">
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

                    <div className="flex items-center gap-3 self-start sm:self-auto">
                      <span className="text-xs font-bold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] px-3.5 py-1.5 rounded-full">
                        {briefingItems.length} Briefing Items · {qaItems.length} Q&amp;A Exchanges
                      </span>
                      <div className="w-8 h-8 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#4B5563]">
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
                    <div className="px-6 sm:px-7 pb-7 pt-2 border-t border-[#F3F4F6] space-y-8 animate-in fade-in duration-200">
                      {/* Section 1: Full Report Briefing */}
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 pb-2 border-b border-[#E5E7EB]">
                          <span className="w-6 h-6 rounded-lg bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center">
                            1
                          </span>
                          <h3 className="font-extrabold text-base text-[#111827]">
                            Report Briefing ({briefingItems.length} Spoken Statements)
                          </h3>
                        </div>

                        {briefingItems.length === 0 ? (
                          <p className="text-xs text-[#6B7280] italic py-2">
                            No briefing sentences saved for this session.
                          </p>
                        ) : (
                          <div className="space-y-2.5 pt-1">
                            {briefingItems.map((item, idx) => (
                              <div
                                key={item.id}
                                className={`p-4 rounded-2xl border text-left ${
                                  item.kind === "ALERT"
                                    ? "bg-[#FEF2F2] border-[#FECACA]"
                                    : "bg-[#FAFAFA] border-[#E5E7EB]"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span
                                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                          item.kind === "ALERT"
                                            ? "bg-[#DC2626] text-white"
                                            : "bg-[#E5E7EB] text-[#4B5563]"
                                        }`}
                                      >
                                        {item.kind === "ALERT" ? "Critical Alert" : `Item #${idx + 1}`}
                                      </span>
                                    </div>
                                    <p className="text-sm text-[#111827] leading-relaxed">
                                      {item.spokenText}
                                    </p>
                                  </div>

                                  <button
                                    onClick={() => handleReplay(item.spokenText)}
                                    title="Replay Spoken Statement"
                                    className="p-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#DC2626] border border-[#E5E7EB] shrink-0 transition-all active:scale-95 cursor-pointer"
                                  >
                                    <Volume2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Section 2: Your Questions & Answers */}
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 pb-2 border-b border-[#E5E7EB]">
                          <span className="w-6 h-6 rounded-lg bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center">
                            2
                          </span>
                          <h3 className="font-extrabold text-base text-[#111827]">
                            Your Questions &amp; Answers ({qaItems.length})
                          </h3>
                        </div>

                        {qaItems.length === 0 ? (
                          <p className="text-xs text-[#6B7280] italic py-2">
                            No Q&amp;A questions recorded for this session.
                          </p>
                        ) : (
                          <div className="space-y-3 pt-1">
                            {qaItems.map((item) => (
                              <div
                                key={item.id}
                                className="p-5 rounded-2xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-3"
                              >
                                {item.userQuestionText && (
                                  <div className="flex items-start gap-2 text-[#111827] font-bold text-sm">
                                    <span className="text-[#DC2626]">Q:</span>
                                    <p>&quot;{item.userQuestionText}&quot;</p>
                                  </div>
                                )}

                                {item.citations && item.citations.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {item.citations.map((c, i) => (
                                      <span
                                        key={i}
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white border border-[#E5E7EB] text-[11px] font-mono text-[#374151]"
                                      >
                                        <strong className="text-[#111827]">{c.testName}:</strong>
                                        <span className="text-[#DC2626] font-bold">{c.value} {c.unit}</span>
                                        <span className="text-[#9CA3AF]">•</span>
                                        <span>p.{c.page}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <p className="text-[#374151] text-sm leading-relaxed">
                                  {item.spokenText}
                                </p>

                                <div className="pt-2 flex items-center justify-between border-t border-[#E5E7EB]">
                                  <button
                                    onClick={() => handleReplay(item.spokenText)}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626] hover:text-[#B91C1C] active:scale-95 cursor-pointer"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>Replay Spoken Audio</span>
                                  </button>

                                  <div className="flex items-center gap-2 text-[11px] text-[#6B7280]">
                                    {item.verified && (
                                      <span className="inline-flex items-center gap-1 text-[#059669] font-bold">
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>Verified</span>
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
