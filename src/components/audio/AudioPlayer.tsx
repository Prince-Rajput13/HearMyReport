"use client";

import { useReportStore } from "@/store/useReportStore";
import { ChevronLeft, ChevronRight, FastForward, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export function AudioPlayer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    playbackState,
    setSentenceIndex,
    setPlaybackState,
  } = useReportStore();

  const [hasApiKey, setHasApiKey] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((d) => setHasApiKey(Boolean(d.geminiConfigured)))
      .catch(() => setHasApiKey(false));
  }, []);

  const activeSentence = briefingSentences[currentSentenceIndex];

  const handleNext = useCallback(() => {
    if (currentSentenceIndex < briefingSentences.length - 1) {
      setSentenceIndex(currentSentenceIndex + 1);
    } else {
      setPlaybackState("ENDED");
    }
  }, [currentSentenceIndex, briefingSentences.length, setSentenceIndex, setPlaybackState]);

  const handlePrev = useCallback(() => {
    if (currentSentenceIndex > 0) {
      setSentenceIndex(currentSentenceIndex - 1);
    }
  }, [currentSentenceIndex, setSentenceIndex]);

  const handleRepeat = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      setPlaybackState("PLAYING");
    } else if (activeSentence) {
      fallbackSpeech(activeSentence.text);
    }
  }, [activeSentence]);

  // Fallback synthesis with warm female voice for demo / keyless mode
  const fallbackSpeech = useCallback(
    (text: string) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.94 * playbackSpeed;
        utterance.pitch = 1.02;
        utterance.lang = "en-IN";

        const voices = window.speechSynthesis.getVoices();
        const preferredVoices = [
          "Google UK English Female",
          "Samantha",
          "Veena",
          "Karen",
          "Moira",
          "Fiona",
          "Tessa",
        ];
        let femaleVoice = voices.find((v) =>
          preferredVoices.some((p) => v.name.toLowerCase().includes(p.toLowerCase()))
        );
        if (!femaleVoice) {
          femaleVoice = voices.find(
            (v) =>
              v.lang.startsWith("en") &&
              (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("woman"))
          );
        }
        if (!femaleVoice) {
          femaleVoice = voices.find((v) => v.lang.startsWith("en"));
        }
        if (femaleVoice) {
          utterance.voice = femaleVoice;
        }

        utterance.onstart = () => setPlaybackState("PLAYING");
        utterance.onend = () => handleNext();
        utterance.onerror = () => handleNext();
        window.speechSynthesis.speak(utterance);
      } else {
        setPlaybackState("PLAYING");
        const timer = setTimeout(() => {
          handleNext();
        }, 3200);
        return () => clearTimeout(timer);
      }
    },
    [playbackSpeed, handleNext, setPlaybackState]
  );

  // Play audio for current sentence
  const playCurrent = useCallback(() => {
    if (!activeSentence) return;

    if (activeSentence.clipId) {
      const clipUrl = `/api/tts/clip/${activeSentence.clipId}`;
      if (!audioRef.current) {
        audioRef.current = new Audio(clipUrl);
      } else {
        audioRef.current.src = clipUrl;
      }

      audioRef.current.playbackRate = playbackSpeed;
      audioRef.current
        .play()
        .then(() => setPlaybackState("PLAYING"))
        .catch(() => {
          fallbackSpeech(activeSentence.text);
        });

      audioRef.current.onended = () => {
        handleNext();
      };
    } else {
      fallbackSpeech(activeSentence.text);
    }
  }, [activeSentence, playbackSpeed, fallbackSpeech, handleNext, setPlaybackState]);

  const handlePauseResume = useCallback(() => {
    if (playbackState === "PLAYING") {
      if (audioRef.current) audioRef.current.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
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

  if (briefingSentences.length === 0) return null;

  const total = briefingSentences.length;
  const current = currentSentenceIndex + 1;
  const progressPct = Math.min(100, Math.round((current / total) * 100));

  return (
    <div
      role="region"
      aria-label="Audio Player Bar"
      className="fixed bottom-0 left-0 right-0 z-40 bg-paper border-t border-line shadow-lg"
    >
      {/* Subtle Progress Bar with Section Ticks */}
      <div className="relative w-full h-1.5 bg-line/50 overflow-hidden">
        <div
          className="h-full bg-teal transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
        {/* Progress Ticks */}
        {briefingSentences.map((_, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0 w-px bg-paper/60 pointer-events-none"
            style={{ left: `${(i / total) * 100}%` }}
          />
        ))}
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Caption and active sentence display */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="space-y-0.5 min-w-0" aria-live="polite" aria-atomic="true">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="font-semibold text-ink">
                Sentence {current} of {total}
              </span>
              <span>•</span>
              <span>Spoken briefing</span>
            </div>
            <p className="font-serif text-sm sm:text-base text-ink truncate leading-snug">
              {activeSentence ? activeSentence.text : "Briefing complete"}
            </p>
          </div>
        </div>

        {/* Player Controls */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {/* Previous sentence button */}
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentSentenceIndex <= 0}
            title="Previous sentence (Shortcut: Left Arrow)"
            className="p-2 rounded-control text-ink-muted hover:text-ink disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Repeat current sentence button */}
          <button
            type="button"
            onClick={handleRepeat}
            title="Repeat current sentence (Shortcut: R)"
            className="p-2 rounded-control text-ink-muted hover:text-ink transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* 52px Teal Circle Play / Pause Button */}
          <button
            type="button"
            onClick={handlePauseResume}
            title={playbackState === "PLAYING" ? "Pause (Shortcut: Space)" : "Play (Shortcut: Space)"}
            className="w-[52px] h-[52px] rounded-full bg-teal text-cream hover:opacity-90 flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-sm focus-visible:outline-teal"
          >
            {playbackState === "PLAYING" ? (
              <Pause className="w-6 h-6 fill-current" />
            ) : (
              <Play className="w-6 h-6 fill-current ml-0.5" />
            )}
          </button>

          {/* Next sentence button */}
          <button
            type="button"
            onClick={handleNext}
            disabled={currentSentenceIndex >= briefingSentences.length - 1}
            title="Next sentence (Shortcut: Right Arrow or N)"
            className="p-2 rounded-control text-ink-muted hover:text-ink disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Speed Toggle: 0.75x, 1x, 1.25x */}
          <button
            type="button"
            onClick={toggleSpeed}
            title="Playback speed (click to toggle)"
            className="px-2.5 py-1 text-xs font-semibold rounded-control text-ink-muted hover:text-ink border border-line bg-cream transition-colors"
          >
            {playbackSpeed}×
          </button>
        </div>
      </div>
    </div>
  );
}
