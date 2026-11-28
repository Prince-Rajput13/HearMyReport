"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { Clock, FileText, Trash2, Volume2 } from "lucide-react";
import Link from "next/link";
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
  const [sessions, setSessions] = useState<HistoryReportSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/history");
      const data = await res.json();
      if (data.sessions) {
        setSessions(data.sessions);
      }
    } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    fetchHistory();
  }, []);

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
      } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = "en-IN";
        window.speechSynthesis.speak(utt);
      }
    } catch (e) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = "en-IN";
        window.speechSynthesis.speak(utt);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <NavBar />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 sm:py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight flex items-center gap-2">
              <Clock className="w-7 h-7 text-sky-600" />
              <span>Report History</span>
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Review previously analyzed reports and spoken Q&amp;A sessions.
            </p>
          </div>

          {sessions.length > 0 && (
            <button
              onClick={handleDeleteHistory}
              disabled={deleting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-sm border border-red-200 transition-all active:scale-95 self-start sm:self-auto"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? "Deleting..." : "Delete My History"}</span>
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-semibold text-sm">
            {statusMessage}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-500 font-semibold">Loading history...</div>
        ) : sessions.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 shadow-sm text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center mb-4">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">No Past History</h2>
            <p className="text-sm text-slate-600 mb-6">
              You haven&apos;t analyzed any reports yet. Upload or load a demo report to get started.
            </p>
            <Link
              href="/"
              className="inline-block py-3 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-md transition-all active:scale-95"
            >
              Start Explaining
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                  <div>
                    <h2 className="text-lg font-black text-slate-950">{sess.reportLabel}</h2>
                    <p className="text-xs text-slate-500">
                      Analyzed on {new Date(sess.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <span className="text-xs font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-full self-start sm:self-auto">
                    {sess.items.length} Spoken Answers
                  </span>
                </div>

                <div className="space-y-4 pt-2">
                  {sess.items.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No Q&amp;A questions recorded for this session.</p>
                  ) : (
                    sess.items.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                      >
                        {item.userQuestionText && (
                          <p className="font-bold text-slate-900 text-sm">
                            <span className="text-sky-600">Q:</span> &quot;{item.userQuestionText}&quot;
                          </p>
                        )}
                        <p className="text-slate-800 text-sm leading-relaxed">{item.spokenText}</p>

                        <div className="pt-2 flex items-center justify-between border-t border-slate-200/50">
                          <button
                            onClick={() => handleReplay(item.spokenText)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-800 active:scale-95"
                          >
                            <Volume2 className="w-4 h-4" />
                            <span>Replay Audio</span>
                          </button>
                          <span className="text-[11px] text-slate-400">
                            {new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
