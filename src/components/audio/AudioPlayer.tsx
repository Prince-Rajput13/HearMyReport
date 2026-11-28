"use client";

import { useReportStore } from "@/store/useReportStore";
import { FastForward, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";

export function AudioPlayer() {
  const {
    briefingSentences,
    currentSentenceIndex,
    playbackState,
    setSentenceIndex,
    setPlaybackState,
  } = useReportStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeSentence = briefingSentences[currentSentenceIndex];

  // Play audio for current sentence
  const playCurrent = useCallback(() => {
    if (!activeSentence) return;

    if (activeSentence.clipId) {
      // Use verified server WAV clip
      const clipUrl = `/api/tts/clip/${activeSentence.clipId}`;
      if (!audioRef.current) {
        audioRef.current = new Audio(clipUrl);
      } else {
        audioRef.current.src = clipUrl;
      }

      audioRef.current
        .play()
        .then(() => setPlaybackState("PLAYING"))
        .catch(() => {
          // Fallback to Web Speech API if browser audio blocked
          fallbackSpeech(activeSentence.text);
        });

      audioRef.current.onended = () => {
        handleNext();
      };
    } else {
      // Text / Demo mode fallback via Web Speech API or timer
      fallbackSpeech(activeSentence.text);
    }
  }, [activeSentence]);

  // Fallback synthesis for demo / keyless mode
  const fallbackSpeech = useCallback(
    (text: string) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.95;
        utterance.lang = "en-IN";
        utterance.onstart = () => setPlaybackState("PLAYING");
        utterance.onend = () => handleNext();
        utterance.onerror = () => handleNext();
        window.speechSynthesis.speak(utterance);
      } else {
        // Fallback visual timer if speech unavailable
        setPlaybackState("PLAYING");
        const timer = setTimeout(() => {
          handleNext();
        }, 3000);
        return () => clearTimeout(timer);
      }
    },
    [currentSentenceIndex, briefingSentences]
  );

  const handlePauseResume = useCallback(() => {
    if (playbackState === "PLAYING") {
      if (audioRef.current) audioRef.current.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.pause();
      }
      setPlaybackState("PAUSED");
    } else {
      if (playbackState === "PAUSED") {
        if (audioRef.current) audioRef.current.play();
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.resume();
        }
        setPlaybackState("PLAYING");
      } else {
        playCurrent();
      }
    }
  }, [playbackState, playCurrent]);

  const handleRepeat = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
    playCurrent();
  }, [playCurrent]);

  const handleNext = useCallback(() => {
    if (currentSentenceIndex < briefingSentences.length - 1) {
      const nextIdx = currentSentenceIndex + 1;
      setSentenceIndex(nextIdx);
    } else {
      setPlaybackState("ENDED");
    }
  }, [currentSentenceIndex, briefingSentences, setSentenceIndex, setPlaybackState]);

  const handleSkipToQa = useCallback(() => {
    if (audioRef.current) audioRef.current.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaybackState("ENDED");
    setSentenceIndex(briefingSentences.length - 1);
    // Smooth scroll to Q&A section
    const qaEl = document.getElementById("qa-section");
    if (qaEl) qaEl.scrollIntoView({ behavior: "smooth" });
  }, [briefingSentences, setPlaybackState, setSentenceIndex]);

  // Keyboard shortcuts: P (Pause/Resume), R (Repeat), N (Next), S (Skip to QA)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "p" || key === " ") {
        e.preventDefault();
        handlePauseResume();
      } else if (key === "r") {
        e.preventDefault();
        handleRepeat();
      } else if (key === "n") {
        e.preventDefault();
        handleNext();
      } else if (key === "s") {
        e.preventDefault();
        handleSkipToQa();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePauseResume, handleRepeat, handleNext, handleSkipToQa]);

  // When current sentence changes during active playback, play next
  useEffect(() => {
    if (playbackState === "PLAYING") {
      playCurrent();
    }
  }, [currentSentenceIndex]);

  if (briefingSentences.length === 0) return null;

  return (
    <div className="w-full bg-slate-900 text-white rounded-2xl p-4 sm:p-6 shadow-xl border border-slate-800">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Status indicator */}
        <div className="flex items-center gap-3">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-white transition-all ${
              playbackState === "PLAYING"
                ? "bg-emerald-500 shadow-lg shadow-emerald-500/30 scale-105"
                : "bg-slate-700"
            }`}
          >
            <Volume2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-extrabold text-sky-400">
                Spoken Audio Briefing
              </span>
              <span className="text-xs text-slate-400">
                Sentence {currentSentenceIndex + 1} of {briefingSentences.length}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-200 truncate max-w-xs md:max-w-md">
              {activeSentence ? activeSentence.text : "Briefing complete"}
            </p>
          </div>
        </div>

        {/* Big accessible controls with shortcut badges */}
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-center">
          <button
            onClick={handleRepeat}
            title="Repeat current sentence (Shortcut: R)"
            className="flex flex-col items-center justify-center min-w-16 h-14 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all border border-slate-700 active:scale-95"
          >
            <RotateCcw className="w-5 h-5 mb-0.5" />
            <span>Repeat (R)</span>
          </button>

          <button
            onClick={handlePauseResume}
            title="Pause / Resume briefing (Shortcut: P or Space)"
            className={`flex flex-col items-center justify-center min-w-24 h-14 rounded-xl text-white text-xs font-extrabold transition-all active:scale-95 shadow-md ${
              playbackState === "PLAYING"
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-sky-600 hover:bg-sky-700"
            }`}
          >
            {playbackState === "PLAYING" ? (
              <>
                <Pause className="w-5 h-5 mb-0.5" />
                <span>Pause (P)</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5 mb-0.5" />
                <span>Play (P)</span>
              </>
            )}
          </button>

          <button
            onClick={handleNext}
            disabled={currentSentenceIndex >= briefingSentences.length - 1}
            title="Next sentence (Shortcut: N)"
            className="flex flex-col items-center justify-center min-w-16 h-14 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold transition-all border border-slate-700 active:scale-95"
          >
            <FastForward className="w-5 h-5 mb-0.5" />
            <span>Next (N)</span>
          </button>

          <button
            onClick={handleSkipToQa}
            title="Skip directly to Voice Q&A (Shortcut: S)"
            className="flex flex-col items-center justify-center min-w-20 h-14 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 text-xs font-bold transition-all border border-indigo-500/30 active:scale-95"
          >
            <span>Skip to Q&A</span>
            <span className="text-[10px] text-indigo-300 font-mono">(S)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
