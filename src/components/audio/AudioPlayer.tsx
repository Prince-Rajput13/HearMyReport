"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Mic, MicOff, Pause, Play, RotateCcw, Send } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import { askQuestionApi, playAnswerAudio } from "@/lib/voice/qa-client";
import { sharedAudioController } from "@/lib/voice/audio-controller";

export function AudioPlayer() {
  const {
    sessionId,
    tests,
    ageBucket,
    reportLabel,
    briefingSentences,
    currentSentenceIndex,
    playbackState,
    setSentenceIndex,
    setPlaybackState,
    addQaExchange,
    demoMode,
  } = useReportStore();

  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Q&A Question input & recording state in bottom dock
  const [questionInput, setQuestionInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [autoSending, setAutoSending] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSendTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const pressStartTimeRef = useRef<number>(0);
  const questionInputRef = useRef<string>(questionInput);

  useEffect(() => {
    questionInputRef.current = questionInput;
  }, [questionInput]);

  const clearAutoSendTimers = () => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    setAutoSending(false);
  };

  const scheduleAutoSend = (text: string) => {
    clearAutoSendTimers();
    if (!text || text.trim().length < 3) return;
    setAutoSending(true);
    autoSendTimerRef.current = setTimeout(() => {
      setAutoSending(false);
      stopRecording();
    }, 1800);
  };

  const activeSentence = briefingSentences[currentSentenceIndex];

  const handleNext = useCallback(() => {
    sharedAudioController.stopAll();
    if (currentSentenceIndex < briefingSentences.length - 1) {
      setSentenceIndex(currentSentenceIndex + 1);
    } else {
      setPlaybackState("ENDED");
    }
  }, [currentSentenceIndex, briefingSentences.length, setSentenceIndex, setPlaybackState]);

  const handlePrev = useCallback(() => {
    sharedAudioController.stopAll();
    if (currentSentenceIndex > 0) {
      setSentenceIndex(currentSentenceIndex - 1);
    }
  }, [currentSentenceIndex, setSentenceIndex]);

  // Play audio for current sentence using the single shared audio controller
  const playCurrent = useCallback(() => {
    if (!activeSentence) return;

    if (activeSentence.clipId) {
      const clipUrl = `/api/tts/clip/${activeSentence.clipId}`;
      sharedAudioController.playClip(clipUrl, activeSentence.text, {
        playbackRate: playbackSpeed,
        onStart: () => setPlaybackState("PLAYING"),
        onEnded: () => handleNext(),
        onError: () => handleNext(),
      });
    } else {
      sharedAudioController.playSpeech(activeSentence.text, {
        playbackRate: playbackSpeed,
        onStart: () => setPlaybackState("PLAYING"),
        onEnded: () => handleNext(),
        onError: () => handleNext(),
      });
    }
  }, [activeSentence, playbackSpeed, handleNext, setPlaybackState]);

  const handleRepeat = useCallback(() => {
    sharedAudioController.stopAll();
    setPlaybackState("PLAYING");
    playCurrent();
  }, [playCurrent, setPlaybackState]);

  const handlePauseResume = useCallback(() => {
    if (playbackState === "PLAYING") {
      sharedAudioController.stopAll();
      setPlaybackState("PAUSED");
    } else {
      setPlaybackState("PLAYING");
      playCurrent();
    }
  }, [playbackState, playCurrent, setPlaybackState]);

  const toggleSpeed = () => {
    const nextSpeed = playbackSpeed === 1 ? 1.25 : playbackSpeed === 1.25 ? 0.75 : 1;
    setPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      const key = e.key.toLowerCase();
      if (e.code === "Space" || key === "p") {
        e.preventDefault();
        handlePauseResume();
      } else if (key === "r") {
        e.preventDefault();
        handleRepeat();
      } else if (key === "n" || e.code === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePauseResume, handleRepeat, handleNext, handlePrev]);

  // Sync sentence change during active playback
  useEffect(() => {
    if (playbackState === "PLAYING") {
      playCurrent();
    }
  }, [currentSentenceIndex]);

  // Q&A submit handler
  const handleAskDock = async (text: string, audioBlob?: Blob) => {
    if (!text.trim() && !audioBlob) return;
    if (!sessionId) return;

    setAsking(true);
    setQaError(null);

    try {
      const data = await askQuestionApi({
        sessionId,
        tests,
        ageBucket,
        reportLabel: reportLabel || "Medical Lab Report",
        questionText: text,
        audioBlob,
      });

      addQaExchange({
        question: data.transcript || text || "Spoken question",
        answer: data.spokenText,
        verified: data.verified,
        clipId: data.clipId,
        citations: data.citations || [],
        trace: data.resolutionTrace || [],
      });

      setQuestionInput("");

      if (data.spokenText) {
        playAnswerAudio(data.spokenText, data.clipId);
      }
    } catch (err: any) {
      setQaError(err?.message || "Could not resolve question");
    } finally {
      setAsking(false);
    }
  };

  // Push to talk mic in dock with live SpeechRecognition & click-to-toggle support
  const startRecording = async () => {
    try {
      sharedAudioController.stopAll();
      clearAutoSendTimers();
      pressStartTimeRef.current = Date.now();

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      // Start live browser speech recognition if supported for real-time feedback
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
                setQuestionInput(clean);
                questionInputRef.current = clean;
                scheduleAutoSend(clean);
              }
            };
            recognition.onspeechend = () => {
              if (questionInputRef.current.trim().length >= 3) {
                scheduleAutoSend(questionInputRef.current);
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
        const capturedText = questionInputRef.current || "";
        const duration = Date.now() - pressStartTimeRef.current;

        if (duration < 300 && !capturedText.trim()) {
          setQaError("Listening cancelled. Tap mic to speak.");
          return;
        }

        if (blob.size > 300 || capturedText.trim().length > 0) {
          handleAskDock(capturedText, blob.size > 300 ? blob : undefined);
        }
      };

      recorder.start(100);
      setRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch {
      setQaError("Microphone access was denied or not supported.");
    }
  };

  const stopRecording = () => {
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

  const handleMicClick = () => {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const handleMouseDown = () => {
    pressStartTimeRef.current = Date.now();
    if (!recording) {
      startRecording();
    }
  };

  const handleMouseUp = () => {
    const holdDuration = Date.now() - pressStartTimeRef.current;
    // Only stop on release if user actually pressed and held for > 400ms
    // If it was a quick click, keep recording active in toggle mode so they can speak!
    if (holdDuration > 400 && recording) {
      stopRecording();
    }
  };

  if (briefingSentences.length === 0) return null;

  const total = briefingSentences.length;
  const current = currentSentenceIndex + 1;
  const progressPct = Math.min(100, Math.round((current / total) * 100));

  return (
    <div
      role="region"
      aria-label="Audio player and question dock"
      className="fixed bottom-0 left-0 right-0 z-40 bg-paper border-t border-line shadow-lg"
    >
      {/* Subtle Progress Bar with Section Ticks */}
      <div className="relative w-full h-1 bg-line/50 overflow-hidden">
        <div
          className="h-full bg-teal transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
        {briefingSentences.map((_, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0 w-px bg-paper/60 pointer-events-none"
            style={{ left: `${(i / total) * 100}%` }}
          />
        ))}
      </div>

      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 sm:gap-6">
        {/* Left: Player Controls & Current Sentence */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* 52px Teal Circle Play / Pause Button */}
          <button
            type="button"
            onClick={handlePauseResume}
            title={playbackState === "PLAYING" ? "Pause (Space)" : "Play (Space)"}
            className="w-[48px] h-[48px] sm:w-[52px] sm:h-[52px] rounded-full bg-teal text-cream hover:opacity-90 flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer focus-visible:outline-teal"
          >
            {playbackState === "PLAYING" ? (
              <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
            ) : (
              <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
            )}
          </button>

          {/* Prev / Next controls */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentSentenceIndex <= 0}
              title="Previous (Left Arrow)"
              className="p-1.5 rounded-control text-ink-muted hover:text-ink disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={currentSentenceIndex >= briefingSentences.length - 1}
              title="Next (Right Arrow or N)"
              className="p-1.5 rounded-control text-ink-muted hover:text-ink disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {/* Sentence Counter and Caption */}
          <div className="space-y-0.5 min-w-0" aria-live="polite" aria-atomic="true">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="font-num font-bold text-ink tabular-nums">
                {current} / {total}
              </span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline">Briefing</span>
            </div>
            <p className="font-serif text-xs sm:text-sm text-ink truncate max-w-[200px] sm:max-w-[320px] leading-snug">
              {activeSentence ? activeSentence.text : "Briefing complete"}
            </p>
          </div>
        </div>

        {/* Right: Question Box with Mic & Speed */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 w-full sm:w-auto justify-end">
          {/* Question Box Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskDock(questionInput);
            }}
            className="flex items-center gap-1.5 flex-1 sm:flex-initial"
          >
            <div className="relative flex items-center flex-1 sm:w-64">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                disabled={asking || recording}
                placeholder={
                  recording
                    ? autoSending
                      ? "Pause detected... auto-sending"
                      : `Listening (${recordingTime}s)... speak now`
                    : "Ask a question or tap mic..."
                }
                className="w-full py-1.5 pl-3 pr-8 rounded-control border border-line bg-cream text-ink text-xs placeholder:text-ink-muted focus:outline-teal focus:bg-paper transition-all"
              />
              {/* Mic button embedded in question field with clean 1-tap click-to-toggle */}
              <button
                type="button"
                onClick={handleMicClick}
                title={recording ? "Click to stop and send" : "Click to speak"}
                className={`absolute right-1 p-1 rounded-control transition-colors cursor-pointer ${
                  recording
                    ? "bg-rose text-cream animate-pulse ring-2 ring-rose/50"
                    : "text-teal hover:bg-line/40"
                }`}
              >
                {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Ask / Enter button */}
            {questionInput.trim() && (
              <button
                type="submit"
                disabled={asking || recording}
                className="py-1.5 px-2.5 rounded-control bg-teal text-cream text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
              >
                <Send className="w-3 h-3" />
              </button>
            )}
          </form>

          {/* Speed Toggle: 0.75x, 1x, 1.25x */}
          <button
            type="button"
            onClick={toggleSpeed}
            title="Playback speed"
            className="px-2 py-1 text-xs font-semibold rounded-control text-ink-muted hover:text-ink border border-line bg-cream transition-colors cursor-pointer font-num tabular-nums"
          >
            {playbackSpeed}×
          </button>
        </div>
      </div>
    </div>
  );
}
