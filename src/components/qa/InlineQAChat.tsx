"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, ShieldCheck, Volume2 } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import { formatMedicalUnit } from "../ui/ResultCard";
import { askQuestionApi, playAnswerAudio } from "@/lib/voice/qa-client";
import { parseAnswerList } from "@/lib/engine/sanitizer";
import { sharedAudioController } from "@/lib/voice/audio-controller";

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

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [autoSendCountdown, setAutoSendCountdown] = useState<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSendTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const pressStartTimeRef = useRef<number>(0);
  const customInputRef = useRef<string>(customInput);
  const liveTranscriptRef = useRef<string>("");

  useEffect(() => {
    customInputRef.current = customInput;
  }, [customInput]);

  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  const clearAutoSendTimers = () => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    setAutoSendCountdown(null);
  };

  const scheduleAutoSend = (text: string) => {
    clearAutoSendTimers();
    if (!text || text.trim().length < 3) return;

    setAutoSendCountdown(2);
    autoSendTimerRef.current = setTimeout(() => {
      setAutoSendCountdown(null);
      stopVoiceRecording();
    }, 1800);
  };

  const handleAsk = async (questionText: string, audioBlob?: Blob) => {
    clearAutoSendTimers();
    const q = (questionText || customInputRef.current || liveTranscriptRef.current).trim();
    if (!q && !audioBlob) return;
    if (!sessionId) {
      setErrorMessage("Please load a report first before asking questions.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const data = await askQuestionApi({
        sessionId,
        tests,
        ageBucket,
        reportLabel: reportLabel || "Medical Lab Report",
        questionText: q,
        audioBlob,
      });

      addQaExchange({
        question: data.transcript || q || "Spoken question",
        answer: data.spokenText,
        verified: data.verified,
        clipId: data.clipId,
        citations: data.citations || [],
        trace: data.resolutionTrace || [],
      });

      setCustomInput("");
      setLiveTranscript("");

      if (data.spokenText) {
        playAnswerAudio(data.spokenText, data.clipId);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Could not resolve your question.");
    } finally {
      setLoading(false);
    }
  };

  const startVoiceRecording = async () => {
    try {
      sharedAudioController.stopAll();
      clearAutoSendTimers();
      pressStartTimeRef.current = Date.now();
      setErrorMessage(null);
      setLiveTranscript("");

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      // Start live real-time speech recognition for continuous captioning
      if (typeof window !== "undefined") {
        const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRec) {
          try {
            const recognition = new SpeechRec();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = "en-IN";
            recognition.onresult = (event: any) => {
              let spoken = "";
              for (let i = 0; i < event.results.length; ++i) {
                spoken += event.results[i][0].transcript + " ";
              }
              const clean = spoken.trim();
              if (clean) {
                setLiveTranscript(clean);
                liveTranscriptRef.current = clean;
                setCustomInput(clean);
                customInputRef.current = clean;
                // Auto-send when user pauses speaking for 1.8 seconds
                scheduleAutoSend(clean);
              }
            };
            recognition.onspeechend = () => {
              if (customInputRef.current.trim().length >= 3) {
                scheduleAutoSend(customInputRef.current);
              }
            };
            recognition.onerror = () => {};
            recognition.start();
            recognitionRef.current = recognition;
          } catch {}
        }
      }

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
        const capturedText = customInputRef.current || liveTranscriptRef.current || "";
        const duration = Date.now() - pressStartTimeRef.current;

        // Prevent accidental micro-clicks (< 300ms) with no speech from erroring
        if (duration < 300 && !capturedText.trim()) {
          setErrorMessage("Recording cancelled. Tap the mic to speak your question.");
          return;
        }

        if (blob.size > 300 || capturedText.trim().length > 0) {
          handleAsk(capturedText, blob.size > 300 ? blob : undefined);
        }
      };

      recorder.start(100);
      setRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch {
      setErrorMessage("Microphone access was denied or not supported.");
    }
  };

  const stopVoiceRecording = () => {
    clearAutoSendTimers();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const toggleVoiceRecording = () => {
    if (recording) {
      stopVoiceRecording();
    } else {
      startVoiceRecording();
    }
  };

  return (
    <section
      id="qa-chat"
      aria-labelledby="qa-heading"
      className="pt-8 border-t border-line space-y-6 scroll-mt-24"
    >
      <div>
        <h2 id="qa-heading" className="font-serif font-bold text-xl text-ink">
          Ask about your report
        </h2>
      </div>

      {/* Suggested question chips: sentence case, no caps label */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-muted">Suggested:</span>
        {SUGGESTED_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading || recording}
            onClick={() => handleAsk(chip)}
            className="text-xs font-normal py-1 px-3 rounded-control border border-line bg-cream hover:bg-paper text-ink transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-teal"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Prominent Live Voice Streaming Card with Waveform & Auto-Send Status */}
      {recording && (
        <div className="w-full max-w-2xl rounded-control bg-paper border-2 border-rose shadow-md p-4 space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose animate-ping" />
              <span className="font-bold text-xs uppercase tracking-wider text-rose">
                {autoSendCountdown !== null ? "Pause detected • Auto-sending..." : "Listening to you speak..."}
              </span>
            </div>

            {/* Animated Audio Waveform Bars */}
            <div className="flex items-center gap-1 h-4">
              <span className="w-1 bg-rose rounded-full animate-bounce h-3" />
              <span className="w-1 bg-rose rounded-full animate-bounce [animation-delay:0.15s] h-5" />
              <span className="w-1 bg-rose rounded-full animate-bounce [animation-delay:0.3s] h-4" />
              <span className="w-1 bg-rose rounded-full animate-bounce [animation-delay:0.45s] h-6" />
              <span className="w-1 bg-rose rounded-full animate-bounce [animation-delay:0.2s] h-3" />
            </div>
          </div>

          {/* Streaming Live Caption Display */}
          <div className="p-3 bg-cream/70 rounded-control border border-line min-h-[52px] flex items-center">
            {liveTranscript ? (
              <p className="font-serif text-[17px] text-ink italic leading-relaxed">
                &ldquo;{liveTranscript}&rdquo;
              </p>
            ) : (
              <p className="text-xs text-ink-muted italic">
                Speak now... your exact words will stream here in real time.
              </p>
            )}
          </div>

          {/* Auto-send action status */}
          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-ink-muted font-medium">
              {autoSendCountdown !== null
                ? "⚡ Auto-sending your question..."
                : `Listening (${recordingTime}s) • Will auto-send when you pause`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={stopVoiceRecording}
                className="font-bold text-teal hover:underline cursor-pointer"
              >
                Send Now
              </button>
              <span className="text-line">|</span>
              <button
                type="button"
                onClick={() => {
                  clearAutoSendTimers();
                  if (recognitionRef.current) {
                    try { recognitionRef.current.stop(); } catch {}
                  }
                  if (mediaRecorderRef.current) {
                    try { mediaRecorderRef.current.stop(); } catch {}
                  }
                  setRecording(false);
                  setLiveTranscript("");
                }}
                className="font-medium text-ink-muted hover:text-rose cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Voice & Text Question Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(customInput);
        }}
        className={`relative flex items-center gap-2 w-full max-w-2xl bg-paper border rounded-control p-1.5 shadow-xs transition-all ${
          recording ? "border-rose ring-2 ring-rose/30" : "border-line focus-within:border-teal"
        }`}
      >
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          disabled={loading}
          placeholder={
            recording
              ? "Words appearing live as you speak... (or type here)"
              : "Ask anything about your tests or tap Voice to speak..."
          }
          className="flex-1 py-2 px-3 text-sm text-ink placeholder:text-ink-muted bg-transparent focus:outline-none"
        />

        {/* Mic Button: clean 1-tap click-to-toggle */}
        <button
          type="button"
          onClick={toggleVoiceRecording}
          title={recording ? "Click to stop and send" : "Click to speak with voice"}
          className={`flex items-center gap-1.5 py-2 px-3.5 rounded-control font-medium text-xs transition-all cursor-pointer ${
            recording
              ? "bg-rose text-cream animate-pulse shadow-md ring-2 ring-rose/50"
              : "bg-teal/10 hover:bg-teal/20 text-teal"
          }`}
        >
          {recording ? (
            <>
              <MicOff className="w-4 h-4 text-cream" />
              <span>Stop &amp; Send</span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 text-teal" />
              <span>Voice</span>
            </>
          )}
        </button>

        {/* Send Button */}
        <button
          type="submit"
          disabled={loading || recording || !customInput.trim()}
          className="py-2 px-3.5 rounded-control bg-teal text-cream text-xs font-medium hover:opacity-90 disabled:opacity-30 transition-opacity cursor-pointer flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Ask</span>
        </button>
      </form>

      {/* Error alert */}
      {errorMessage && (
        <div className="p-3 rounded-control bg-rose-tint border border-rose text-rose text-xs font-semibold">
          {errorMessage}
        </div>
      )}

      {/* Conversation Feed */}
      {qaHistory.length > 0 && (
        <div className="space-y-6 pt-2">
          {qaHistory.map((item) => {
            const timeLabel = item.createdAt
              ? new Date(item.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";

            return (
              <div key={item.id} className="space-y-3">
                {/* User question bubble: right-aligned light rose-tint bubble */}
                <div className="flex justify-end">
                  <div className="bg-rose-tint text-ink rounded-control px-4 py-2.5 max-w-md text-sm font-medium">
                    {item.question}
                  </div>
                </div>

                {/* Assistant answer: Literata 18/1.65, max width 640px */}
                <div className="space-y-2.5 max-w-[640px]">
                  {parseAnswerList(item.answer).length > 1 ? (
                    <ul className="space-y-2 list-none pl-5">
                      {parseAnswerList(item.answer).map((line, liIdx) => (
                        <li
                          key={liIdx}
                          className="font-serif text-[18px] text-ink leading-[1.65] flex items-start gap-2"
                        >
                          <span className="text-teal font-bold shrink-0 mt-0.5">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="font-serif text-[18px] text-ink leading-[1.65]">
                      {item.answer}
                    </p>
                  )}

                  {/* Clean evidence citations: one muted line per cited test + bands disclosure */}
                  {item.citations && item.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1 font-sans text-[14px] text-ink-muted">
                      {item.citations.map((c, i) => {
                        const hasMultipleBands = c.range && (c.range.includes(";") || c.range.includes("Optimal:") || c.range.includes("Deficiency:") || c.range.includes("Normal:"));
                        return (
                          <div key={i} className="space-y-1">
                            <p className="text-ink-muted">
                              Source: <strong className="font-bold text-ink">{c.testName}</strong>{" "}
                              <span className="font-num font-bold text-ink tabular-nums">{c.value} {formatMedicalUnit(c.unit)}</span>, page {c.page}
                            </p>
                            {hasMultipleBands && (
                              <details className="text-[13px] text-ink-muted group cursor-pointer">
                                <summary className="text-teal hover:underline font-medium select-none focus-visible:outline-teal">
                                  Show the report&apos;s bands
                                </summary>
                                <div className="mt-1 p-2.5 rounded-control bg-cream border border-line space-y-1">
                                  {c.range.split(/[;\n\r]+/).map((b, bi) => (
                                    <div key={bi} className="font-num tabular-nums text-ink-muted">
                                      {b.trim()}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* One muted row: Audio checked, Hear again */}
                  <div className="flex items-center gap-4 font-sans text-[14px] text-ink-muted pt-1">
                    {item.verified && (
                      <span className="inline-flex items-center gap-1 text-teal font-medium text-[13px]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Audio checked ✓</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => playAnswerAudio(item.answer, item.clipId)}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-teal font-medium cursor-pointer focus-visible:outline-teal"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Hear again</span>
                    </button>

                    {timeLabel && <span className="text-[13px] text-ink-muted ml-auto">{timeLabel}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loading && (
        <p className="font-serif text-sm italic text-ink-muted">
          Checking your report...
        </p>
      )}
    </section>
  );
}
