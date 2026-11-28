"use client";

import React, { useRef, useState } from "react";
import { Mic, MicOff, Send, Sparkles, Volume2, ShieldCheck, FileText, ArrowRight, RotateCcw } from "lucide-react";
import { useReportStore, QAExchange } from "@/store/useReportStore";
import { Citation } from "@/types/domain";
import { RangeBar } from "../ui/RangeBar";
import { StatusPill } from "../ui/StatusPill";
import { formatMedicalUnit } from "../ui/ResultCard";

const SUGGESTED_CHIPS = [
  "How is my blood sugar?",
  "Check my kidney function",
  "Are my electrolytes normal?",
  "What is my potassium level?",
  "What is my thyroid status?",
  "How is my cholesterol looking?",
];

export function InlineQAChat() {
  const {
    sessionId,
    tests,
    ageBucket,
    reportLabel,
    qaHistory,
    addQaExchange,
  } = useReportStore();

  const [inputQuestion, setInputQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Replay answer audio
  const handleReplayAnswer = (text: string, clipId?: string) => {
    if (clipId) {
      new Audio(`/api/tts/clip/${clipId}`).play().catch(() => {
        fallbackSpeak(text);
      });
    } else {
      fallbackSpeak(text);
    }
  };

  const fallbackSpeak = (text: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";
      window.speechSynthesis.speak(utt);
    }
  };

  const handleAsk = async (questionText: string, audioBlob?: Blob) => {
    if (!questionText.trim() && !audioBlob) return;
    if (!sessionId) {
      setErrorMessage("Please load a report first before asking questions.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    const questionForHistory = questionText.trim() || "Spoken voice question";

    try {
      let res: Response;

      if (audioBlob) {
        const formData = new FormData();
        formData.append("sessionId", sessionId);
        formData.append("audio", audioBlob, "recording.webm");
        formData.append("tests", JSON.stringify(tests));
        formData.append("ageBucket", ageBucket || "31-45");
        formData.append("reportLabel", reportLabel || "Medical Lab Report");

        res = await fetch("/api/qa", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/qa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            text: questionText,
            tests,
            ageBucket,
            reportLabel,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMessage(data.error || "Could not resolve your question.");
        setLoading(false);
        return;
      }

      // Add to store history
      addQaExchange({
        question: data.transcript || questionForHistory,
        answer: data.spokenText,
        verified: data.verified ?? true,
        clipId: data.clipId,
        citations: data.citations || [],
        trace: data.resolutionTrace || [],
      });

      setInputQuestion("");

      // Automatically speak the response
      if (data.spokenText) {
        handleReplayAnswer(data.spokenText, data.clipId);
      }
    } catch {
      setErrorMessage("Network error communicating with the clinical explainer engine.");
    } finally {
      setLoading(false);
    }
  };

  // Push-to-talk microphone handlers
  const startRecording = async () => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 0) {
          handleAsk("", blob);
        }
      };

      recorder.start(100);
      setRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch {
      setErrorMessage("Microphone access was denied or is not supported by your browser.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  return (
    <section
      id="qa-chat"
      aria-label="Voice and Chat Q&A"
      className="bg-paper rounded-panel border border-line p-6 sm:p-7 space-y-6 shadow-sm scroll-mt-24"
    >
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div>
          <h2 className="font-serif font-bold text-xl sm:text-2xl text-ink flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal" />
            <span>Ask questions about your report</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Hold the microphone to speak or type any question in Indian English.
          </p>
        </div>
      </div>

      {/* Suggested question chips */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Suggested questions:
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading || recording}
              onClick={() => handleAsk(chip)}
              className="text-xs font-medium py-1.5 px-3 rounded-control border border-line bg-cream hover:bg-cream/80 text-ink transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-teal"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="p-3.5 rounded-control bg-rose-tint border border-rose text-rose text-xs font-semibold">
          {errorMessage}
        </div>
      )}

      {/* Live Conversation Feed */}
      {qaHistory.length > 0 && (
        <div className="space-y-4 pt-2 divide-y divide-line/60">
          {qaHistory.map((item) => {
            const timeLabel = item.createdAt
              ? new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "";

            return (
              <div key={item.id} className="pt-4 first:pt-0 space-y-3">
                {/* User question bubble */}
                <div className="flex justify-end">
                  <div className="bg-teal text-cream rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-md text-sm font-medium shadow-xs">
                    {item.question}
                  </div>
                </div>

                {/* Assistant answer bubble */}
                <div className="flex flex-col items-start gap-2">
                  <div className="bg-cream border border-line/70 rounded-2xl rounded-tl-sm p-4 max-w-xl space-y-2 shadow-xs">
                    <p className="font-serif text-ink text-base leading-relaxed">
                      {item.answer}
                    </p>

                    <div className="flex items-center gap-3 pt-1 text-xs text-ink-muted">
                      {item.verified && (
                        <span className="inline-flex items-center gap-1 text-teal font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Audio checked ✓
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleReplayAnswer(item.answer, item.clipId)}
                        className="inline-flex items-center gap-1 text-teal hover:underline font-semibold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Hear again</span>
                      </button>

                      {timeLabel && <span className="ml-auto text-[11px]">{timeLabel}</span>}
                    </div>
                  </div>

                  {/* Citations cards for retrieved tests */}
                  {item.citations && item.citations.length > 0 && (
                    <div className="w-full pl-2 space-y-2">
                      <p className="text-[11px] uppercase tracking-wider text-ink-muted font-bold">
                        Report evidence &amp; reference:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {item.citations.map((c: Citation, idx: number) => {
                          const formattedUnit = formatMedicalUnit(c.unit);
                          return (
                            <div
                              key={idx}
                              className="bg-paper border border-line rounded-control p-3 text-xs space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-ink truncate" title={c.testName}>
                                  {c.testName}
                                </span>
                                <StatusPill status={c.status} />
                              </div>
                              <div className="flex items-baseline justify-between">
                                <span className="font-bold text-sm text-ink">
                                  {c.value} {formattedUnit}
                                </span>
                                <span className="text-[11px] text-ink-muted">
                                  Page {c.page}
                                </span>
                              </div>
                              {c.range && (
                                <p className="text-[11px] text-ink-muted truncate">
                                  Ref: {c.range}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Input controls (Push to talk + text bar) */}
      <div className="space-y-3 pt-2 border-t border-line">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(inputQuestion);
          }}
          className="flex items-center gap-2"
        >
          {/* Push to talk button */}
          <button
            type="button"
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onTouchStart={startRecording}
            onTouchEnd={stopRecording}
            title={recording ? "Release to send spoken question" : "Hold to speak your question"}
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              recording
                ? "bg-rose text-cream animate-pulse scale-105 shadow-md"
                : "bg-cream border border-line text-teal hover:bg-teal hover:text-cream shadow-xs"
            }`}
          >
            {recording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Text input box */}
          <input
            type="text"
            value={inputQuestion}
            onChange={(e) => setInputQuestion(e.target.value)}
            disabled={loading || recording}
            placeholder={
              recording
                ? `Listening (${recordingTime}s)... Release when finished`
                : "Ask about any test result or type your question..."
            }
            className="flex-1 py-3 px-4 rounded-control border border-line bg-cream text-ink text-sm placeholder:text-ink-muted focus:outline-teal focus:bg-paper transition-all"
          />

          {/* Submit button */}
          <button
            type="submit"
            disabled={!inputQuestion.trim() || loading || recording}
            className="py-3 px-5 rounded-control bg-teal text-cream text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center gap-1.5 cursor-pointer focus-visible:outline-teal shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        </form>

        {recording && (
          <p className="text-xs text-rose font-medium text-center animate-pulse">
            Recording audio in Indian English... Release the microphone button to submit.
          </p>
        )}
      </div>
    </section>
  );
}
