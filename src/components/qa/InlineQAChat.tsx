"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, Send, ShieldCheck, Square, Volume2 } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import { formatMedicalUnit } from "../ui/ResultCard";
import { askQuestionApi, playAnswerAudio } from "@/lib/voice/qa-client";
import { parseAnswerList } from "@/lib/engine/sanitizer";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import type { TestResult } from "@/types/domain";

const DEFAULT_FALLBACK_CHIPS = [
  "How is my blood sugar?",
  "Check my kidney function",
  "Are my electrolytes normal?",
  "What is my thyroid status?",
];

function buildReportChips(tests: TestResult[]): string[] {
  if (!tests || tests.length === 0) {
    return DEFAULT_FALLBACK_CHIPS;
  }

  const severityRank: Record<string, number> = {
    CRITICAL: 4,
    MARKED: 3,
    MODERATE: 2,
    MILD: 1,
    NONE: 0,
  };

  const outsideFirst = [...tests]
    .filter((t) => t.name && t.value !== undefined)
    .sort((a, b) => {
      const aOut = a.status === "HIGH" || a.status === "LOW" || a.deviationLevel === "CRITICAL" ? 1 : 0;
      const bOut = b.status === "HIGH" || b.status === "LOW" || b.deviationLevel === "CRITICAL" ? 1 : 0;
      if (bOut !== aOut) return bOut - aOut;
      const rA = a.deviationLevel ? severityRank[a.deviationLevel] || 0 : 0;
      const rB = b.deviationLevel ? severityRank[b.deviationLevel] || 0 : 0;
      return rB - rA;
    });

  const seen = new Set<string>();
  const chips: string[] = [];

  for (const t of outsideFirst) {
    const clean = (t.canonicalName || t.name).replace(/\s*\([^)]*\)/g, "").trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);

    // Sentence case prompt grounded in report test name
    const chip =
      t.status === "HIGH" || t.status === "LOW" || t.deviationLevel === "CRITICAL"
        ? `What does my ${clean} result mean?`
        : `How is my ${clean}?`;
    chips.push(chip);
    if (chips.length >= 4) break;
  }

  return chips.length > 0 ? chips : DEFAULT_FALLBACK_CHIPS;
}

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
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSendTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const pressStartTimeRef = useRef<number>(0);
  const customInputRef = useRef<string>(customInput);
  const liveTranscriptRef = useRef<string>("");

  const suggestedChips = useMemo(() => buildReportChips(tests), [tests]);

  useEffect(() => {
    customInputRef.current = customInput;
  }, [customInput]);

  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  useEffect(() => {
    return () => {
      sharedAudioController.stopAll();
    };
  }, []);

  const handleStopAudio = () => {
    sharedAudioController.stopAll();
    setPlayingAudioId(null);
  };

  const handlePlayAudio = (exchangeId: string, text: string, clipId?: string) => {
    if (playingAudioId === exchangeId) {
      handleStopAudio();
      return;
    }

    sharedAudioController.stopAll();
    setPlayingAudioId(exchangeId);
    playAnswerAudio(text, clipId, {
      onStart: () => setPlayingAudioId(exchangeId),
      onEnded: () => setPlayingAudioId((curr) => (curr === exchangeId ? null : curr)),
      onError: () => setPlayingAudioId((curr) => (curr === exchangeId ? null : curr)),
    });
  };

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

      const exchangeId = `qa-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      addQaExchange({
        id: exchangeId,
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
        setPlayingAudioId(exchangeId);
        playAnswerAudio(data.spokenText, data.clipId, {
          onStart: () => setPlayingAudioId(exchangeId),
          onEnded: () => setPlayingAudioId((curr) => (curr === exchangeId ? null : curr)),
          onError: () => setPlayingAudioId((curr) => (curr === exchangeId ? null : curr)),
        });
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
      setPlayingAudioId(null);
      clearAutoSendTimers();
      pressStartTimeRef.current = Date.now();
      setErrorMessage(null);
      setLiveTranscript("");

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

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

        if (duration < 300 && !capturedText.trim()) {
          setErrorMessage("Recording cancelled. Tap Voice to speak your question.");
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

  const hasText = customInput.trim().length > 0;

  return (
    <section
      id="qa-chat"
      aria-labelledby="qa-heading"
      className="pt-8 border-t border-line space-y-6 scroll-mt-24"
    >
      <div>
        <h2
          id="qa-heading"
          className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink"
        >
          Ask about your report
        </h2>
      </div>

      {/* Try asking chips: max 4 chips in sentence case, outside-range tests first */}
      <div className="space-y-2">
        <p className="text-[15px] font-medium text-ink-muted">Try asking</p>
        <div className="flex flex-wrap items-center gap-2">
          {suggestedChips.slice(0, 4).map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading || recording}
              onClick={() => handleAsk(chip)}
              className="min-h-[40px] text-[15px] font-medium py-2 px-3.5 rounded-control border border-line bg-paper hover:brightness-92 text-ink transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Live Voice Streaming Card */}
      {recording && (
        <div className="w-full rounded-panel bg-paper border border-teal p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-teal animate-ping" />
              <span className="font-semibold text-[13px] text-teal">
                {autoSendCountdown !== null
                  ? "Pause detected · Auto-sending..."
                  : "Listening to you speak..."}
              </span>
            </div>

            <div className="flex items-center gap-1 h-4">
              <span className="w-1 bg-teal rounded-full animate-bounce h-3" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.15s] h-5" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.3s] h-4" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.45s] h-6" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.2s] h-3" />
            </div>
          </div>

          <div className="p-3 bg-cream rounded-control border border-line min-h-[52px] flex items-center">
            {liveTranscript ? (
              <p className="font-sans text-[16px] text-ink leading-relaxed">
                &ldquo;{liveTranscript}&rdquo;
              </p>
            ) : (
              <p className="text-[15px] text-ink-muted">
                Speak now... your words will appear here in real time.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between text-[13px] pt-1">
            <span className="text-ink-muted font-medium">
              {autoSendCountdown !== null
                ? "Auto-sending your question..."
                : `Listening (${recordingTime}s) · Will auto-send when you pause`}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={stopVoiceRecording}
                className="font-semibold text-teal hover:underline cursor-pointer"
              >
                Send now
              </button>
              <span className="text-line">|</span>
              <button
                type="button"
                onClick={() => {
                  clearAutoSendTimers();
                  if (recognitionRef.current) {
                    try {
                      recognitionRef.current.stop();
                    } catch {}
                  }
                  if (mediaRecorderRef.current) {
                    try {
                      mediaRecorderRef.current.stop();
                    } catch {}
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

      {/* Ask composer: teal-outline Voice button, rose-filled Ask button when text present / grey when empty */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(customInput);
        }}
        className={`relative flex items-center gap-2 w-full bg-paper border rounded-control p-2 transition-all duration-150 ${
          recording ? "border-teal" : "border-line focus-within:border-rose-ink"
        }`}
      >
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          disabled={loading}
          placeholder={
            recording
              ? "Words appearing live as you speak..."
              : "Ask anything about your tests or tap Voice to speak..."
          }
          className="flex-1 h-10 px-3 text-[16px] text-ink placeholder:text-ink-muted bg-transparent focus:outline-none"
        />

        {/* Voice Stop Button: Visible whenever voice is actively speaking */}
        {playingAudioId && (
          <button
            type="button"
            onClick={handleStopAudio}
            title="Stop voice playback"
            className="h-10 px-3.5 rounded-control font-semibold text-[15px] flex items-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0 border border-rose-line bg-rose-tint text-rose hover:bg-rose hover:text-cream shadow-xs"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop voice</span>
          </button>
        )}

        {/* Voice Button: teal outline (teal means sound) */}
        <button
          type="button"
          onClick={toggleVoiceRecording}
          title={recording ? "Stop and send" : "Speak with voice"}
          className={`h-10 px-4 rounded-control font-semibold text-[15px] flex items-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0 ${
            recording
              ? "bg-teal text-cream animate-pulse"
              : "border border-teal text-teal bg-paper hover:bg-teal-tint"
          }`}
        >
          {recording ? (
            <>
              <MicOff className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Mic className="w-[18px] h-[18px] text-teal" strokeWidth={1.5} />
              <span>Voice</span>
            </>
          )}
        </button>

        {/* Ask Button: rose-filled when there is text, grey when empty */}
        <button
          type="submit"
          disabled={loading || recording || !hasText}
          className={`h-10 px-4 rounded-control font-semibold text-[15px] flex items-center gap-1.5 transition-all duration-150 shrink-0 ${
            hasText && !loading && !recording
              ? "bg-rose text-cream hover:brightness-92 cursor-pointer"
              : "bg-grey/60 text-ink-muted cursor-not-allowed"
          }`}
        >
          <Send className="w-[18px] h-[18px]" strokeWidth={1.5} />
          <span>Ask</span>
        </button>
      </form>

      {/* Error alert */}
      {errorMessage && (
        <div className="p-4 rounded-control bg-rose-tint border border-rose-line text-rose text-[15px] font-semibold">
          {errorMessage}
        </div>
      )}

      {/* Active Voice Playback Banner */}
      {playingAudioId && (
        <div
          role="region"
          aria-label="Active voice answer"
          className="flex items-center justify-between p-3.5 rounded-control bg-teal-tint border border-teal/30 text-teal animate-in fade-in duration-200"
        >
          <div className="flex items-center gap-2.5 font-medium min-w-0">
            <span className="flex items-center gap-1 h-3.5 shrink-0" aria-hidden="true">
              <span className="w-1 bg-teal rounded-full animate-bounce h-2" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.15s] h-4" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.3s] h-3" />
              <span className="w-1 bg-teal rounded-full animate-bounce [animation-delay:0.45s] h-2.5" />
            </span>
            <span className="text-[14px] text-ink truncate">
              Speaking answer aloud...
            </span>
          </div>

          <button
            type="button"
            onClick={handleStopAudio}
            title="Stop voice playback"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-paper border border-rose-line text-rose hover:bg-rose hover:text-cream font-semibold text-[13px] transition-all duration-150 cursor-pointer shadow-xs shrink-0"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop voice</span>
          </button>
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
                <div className="flex justify-end">
                  <div className="bg-rose-tint text-ink rounded-control px-4 py-2.5 max-w-md text-[15px] font-medium">
                    {item.question}
                  </div>
                </div>

                {/* Assistant answer: unified Plus Jakarta Sans 16px / 1.6 */}
                <div className="space-y-2.5 max-w-[640px]">
                  {parseAnswerList(item.answer).length > 1 ? (
                    <ul className="space-y-2 list-none pl-4">
                      {parseAnswerList(item.answer).map((line, liIdx) => (
                        <li
                          key={liIdx}
                          className="font-sans text-[16px] text-ink leading-[1.6] font-num tabular-nums flex items-start gap-2.5"
                        >
                          <span className="text-teal font-bold shrink-0 mt-0.5">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="font-sans text-[16px] text-ink leading-[1.6] font-num tabular-nums">
                      {item.answer}
                    </p>
                  )}

                  {item.citations && item.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1 font-sans text-[15px] text-ink-muted">
                      {item.citations.map((c, i) => {
                        const hasMultipleBands =
                          c.range &&
                          (c.range.includes(";") ||
                            c.range.includes("Optimal:") ||
                            c.range.includes("Deficiency:") ||
                            c.range.includes("Normal:"));
                        return (
                          <div key={i} className="space-y-1">
                            <p className="text-ink-muted">
                              Source: <strong className="font-semibold text-ink">{c.testName}</strong>{" "}
                              <span className="font-num font-semibold text-ink tabular-nums">
                                {c.value} {formatMedicalUnit(c.unit)}
                              </span>
                              , page {c.page}
                            </p>
                            {hasMultipleBands && (
                              <details className="text-[13px] text-ink-muted group cursor-pointer">
                                <summary className="text-rose hover:underline font-medium select-none">
                                  Show the report&apos;s bands
                                </summary>
                                <div className="mt-1 p-3 rounded-control bg-cream border border-line space-y-1">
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

                  <div className="flex items-center gap-4 font-sans text-[13px] text-ink-muted pt-1">
                    {item.verified && (
                      <span className="inline-flex items-center gap-1 text-teal font-medium">
                        <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        <span>Audio checked</span>
                      </span>
                    )}

                    {playingAudioId === item.id ? (
                      <button
                        type="button"
                        onClick={handleStopAudio}
                        title="Stop voice playback"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-control bg-rose-tint border border-rose-line text-rose hover:bg-rose hover:text-cream font-semibold text-[13px] transition-all duration-150 cursor-pointer shadow-xs animate-pulse"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop voice</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePlayAudio(item.id, item.answer, item.clipId)}
                        className="inline-flex items-center gap-1.5 text-teal hover:underline font-medium cursor-pointer"
                      >
                        <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                        <span>Hear again</span>
                      </button>
                    )}

                    {timeLabel && <span className="ml-auto font-num tabular-nums">{timeLabel}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loading && (
        <div className="space-y-2 py-2" aria-label="Checking your report" role="status">
          <div className="h-4 w-3/4 bg-line/60 rounded-control animate-pulse" />
          <div className="h-4 w-1/2 bg-line/60 rounded-control animate-pulse" />
        </div>
      )}
    </section>
  );
}
