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

  // Fallback synthesis with warm female voice for demo / keyless mode
  const fallbackSpeech = useCallback(
    (text: string) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.94;
        utterance.pitch = 1.02;
        utterance.lang = "en-IN";

        // Select warm female English voice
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
        // Visual timer fallback if speech synthesis not available
        setPlaybackState("PLAYING");
        const timer = setTimeout(() => {
          handleNext();
        }, 3200);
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

  // Keyboard shortcuts: P or Space (Pause/Resume), R (Repeat), N (Next)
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
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePauseResume, handleRepeat, handleNext]);

  // When current sentence changes during active playback, play next
  useEffect(() => {
    if (playbackState === "PLAYING") {
      playCurrent();
    }
  }, [currentSentenceIndex]);

  if (briefingSentences.length === 0) return null;

  const total = briefingSentences.length;
  const current = currentSentenceIndex + 1;
  const percentProgress = Math.min(100, Math.round((current / total) * 100));

  return (
    <div className="w-full bg-white text-[#111827] rounded-3xl p-5 sm:p-7 shadow-lg border border-[#E5E7EB]">
      {/* Subtle Progress Bar */}
      <div className="w-full h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden mb-5">
        <div
          className="h-full bg-[#DC2626] transition-all duration-300 rounded-full"
          style={{ width: `${percentProgress}%` }}
        />
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
        {/* Status indicator & current sentence counter */}
        <div className="flex items-center gap-3.5 w-full sm:w-auto">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-white transition-all shadow-sm ${
              playbackState === "PLAYING"
                ? "bg-[#DC2626] ring-4 ring-[#FECACA] scale-105"
                : "bg-[#111827]"
            }`}
          >
            <Volume2 className="w-6 h-6" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-extrabold text-[#DC2626]">
                Spoken Briefing
              </span>
              <span className="text-xs font-bold text-[#4B5563] bg-[#F3F4F6] px-2 py-0.5 rounded-full">
                Sentence {current} of {total}
              </span>
            </div>
            <p className="text-sm font-semibold text-[#111827] truncate max-w-sm md:max-w-md mt-0.5">
              {activeSentence ? activeSentence.text : "Briefing complete"}
            </p>
          </div>
        </div>

        {/* Elevated Medical Controls */}
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-center">
          {/* Outlined Repeat Button */}
          <button
            onClick={handleRepeat}
            title="Repeat current sentence (Shortcut: R)"
            className="flex flex-col items-center justify-center min-w-16 h-13 px-3 rounded-2xl bg-white hover:bg-[#F9FAFB] text-[#4B5563] hover:text-[#111827] text-xs font-bold transition-all border border-[#E5E7EB] hover:border-[#D1D5DB] active:scale-95 cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-4 h-4 mb-0.5" />
            <span>Repeat (R)</span>
          </button>

          {/* Red Circular Play / Pause Button */}
          <button
            onClick={handlePauseResume}
            title="Play / Pause briefing (Shortcut: Space or P)"
            className={`flex items-center justify-center gap-2 px-6 h-13 rounded-2xl text-white text-sm font-extrabold transition-all active:scale-95 shadow-md cursor-pointer ${
              playbackState === "PLAYING"
                ? "bg-[#B91C1C] hover:bg-[#991B1B]"
                : "bg-[#DC2626] hover:bg-[#B91C1C]"
            }`}
          >
            {playbackState === "PLAYING" ? (
              <>
                <Pause className="w-5 h-5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current ml-0.5" />
                <span>Play</span>
              </>
            )}
          </button>

          {/* Outlined Next Button */}
          <button
            onClick={handleNext}
            disabled={currentSentenceIndex >= briefingSentences.length - 1}
            title="Next sentence (Shortcut: N)"
            className="flex flex-col items-center justify-center min-w-16 h-13 px-3 rounded-2xl bg-white hover:bg-[#F9FAFB] disabled:opacity-40 disabled:pointer-events-none text-[#4B5563] hover:text-[#111827] text-xs font-bold transition-all border border-[#E5E7EB] hover:border-[#D1D5DB] active:scale-95 cursor-pointer shadow-xs"
          >
            <FastForward className="w-4 h-4 mb-0.5" />
            <span>Next (N)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
