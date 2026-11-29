"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import {
  INTER_PARAGRAPH_GAP_MS,
  sharedAudioController,
} from "@/lib/voice/audio-controller";
import type { BriefingParagraphKind } from "@/types/domain";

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

interface PlayableItem {
  id: string;
  label: string;
  text: string;
  spokenText: string;
  clipId?: string;
  isParagraph: boolean;
}

export function AudioPlayer() {
  const {
    briefingSentences,
    briefingParagraphs,
    currentSentenceIndex,
    playbackState,
    setSentenceIndex,
    setPlaybackState,
    updateParagraphClip,
  } = useReportStore();

  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const preparingIdsRef = useRef<Set<string>>(new Set());

  // Use narrated paragraphs when present; fall back seamlessly to template sentences for older sessions
  const items: PlayableItem[] = useMemo(() => {
    if (briefingParagraphs && briefingParagraphs.length > 0) {
      return briefingParagraphs.map((p) => ({
        id: p.id,
        label: PARAGRAPH_LABELS[p.kind] || "Report briefing",
        text: p.text,
        spokenText: p.spokenText || p.text,
        clipId: p.clipId,
        isParagraph: true,
      }));
    }
    return briefingSentences.map((s) => ({
      id: s.id,
      label: "Report briefing",
      text: s.text,
      spokenText: s.text,
      clipId: s.clipId,
      isParagraph: false,
    }));
  }, [briefingParagraphs, briefingSentences]);

  const safeIndex = Math.min(currentSentenceIndex, Math.max(0, items.length - 1));
  const activeItem = items[safeIndex];

  // Prefetch paragraph n+1 while paragraph n is playing
  const ensureClipAndPrefetch = useCallback(
    async (item: PlayableItem | undefined) => {
      if (!item) return;
      if (item.clipId) {
        sharedAudioController.prefetchClip(`/api/tts/clip/${item.clipId}`).catch(() => {});
        return;
      }
      if (!item.isParagraph || preparingIdsRef.current.has(item.id)) return;
      preparingIdsRef.current.add(item.id);
      try {
        const res = await fetch("/api/tts/replay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: item.spokenText || item.text }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.clipId) {
            updateParagraphClip(item.id, data.clipId, Boolean(data.verified));
            sharedAudioController.prefetchClip(`/api/tts/clip/${data.clipId}`).catch(() => {});
          }
        }
      } catch {
        // Non-fatal: browser speech fallback remains available
      } finally {
        preparingIdsRef.current.delete(item.id);
      }
    },
    [updateParagraphClip]
  );

  const handleNext = useCallback(() => {
    sharedAudioController.stopAll();
    if (safeIndex < items.length - 1) {
      setSentenceIndex(safeIndex + 1);
    } else {
      setPlaybackState("ENDED");
    }
  }, [safeIndex, items.length, setSentenceIndex, setPlaybackState]);

  const handlePrev = useCallback(() => {
    sharedAudioController.stopAll();
    if (safeIndex > 0) {
      setSentenceIndex(safeIndex - 1);
    }
  }, [safeIndex, setSentenceIndex]);

  const playCurrent = useCallback(async () => {
    if (!activeItem) return;

    // Trigger prefetch of paragraph n+1 immediately while paragraph n starts
    const nextItem = items[safeIndex + 1];
    if (nextItem) {
      ensureClipAndPrefetch(nextItem);
    }

    let clipId = activeItem.clipId;
    if (!clipId && activeItem.isParagraph) {
      try {
        const res = await fetch("/api/tts/replay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: activeItem.spokenText || activeItem.text }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.clipId) {
            clipId = data.clipId;
            updateParagraphClip(activeItem.id, data.clipId, Boolean(data.verified));
          }
        }
      } catch {}
    }

    const gapMs = safeIndex < items.length - 1 ? INTER_PARAGRAPH_GAP_MS : 0;

    if (clipId) {
      const clipUrl = `/api/tts/clip/${clipId}`;
      sharedAudioController.playClip(clipUrl, activeItem.spokenText, {
        playbackRate: playbackSpeed,
        interParagraphGapMs: gapMs,
        onStart: () => setPlaybackState("PLAYING"),
        onEnded: () => handleNext(),
        onError: () => handleNext(),
      });
    } else {
      sharedAudioController.playSpeech(activeItem.spokenText, {
        playbackRate: playbackSpeed,
        interParagraphGapMs: gapMs,
        onStart: () => setPlaybackState("PLAYING"),
        onEnded: () => handleNext(),
        onError: () => handleNext(),
      });
    }
  }, [
    activeItem,
    items,
    safeIndex,
    playbackSpeed,
    handleNext,
    setPlaybackState,
    ensureClipAndPrefetch,
    updateParagraphClip,
  ]);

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
      if (playbackState === "ENDED") {
        setSentenceIndex(0);
      }
      setPlaybackState("PLAYING");
      playCurrent();
    }
  }, [playbackState, playCurrent, setPlaybackState, setSentenceIndex]);

  const toggleSpeed = () => {
    const nextSpeed = playbackSpeed === 1 ? 1.25 : playbackSpeed === 1.25 ? 0.75 : 1;
    setPlaybackSpeed(nextSpeed);
    sharedAudioController.setPlaybackRate(nextSpeed);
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

  // Sync paragraph change during active playback
  useEffect(() => {
    if (playbackState === "PLAYING") {
      playCurrent();
    }
  }, [safeIndex]);

  if (items.length === 0) return null;

  const total = items.length;
  const current = safeIndex + 1;
  const progressPercent = (current / total) * 100;

  return (
    <div
      role="region"
      aria-label="Audio Briefing Controls"
      className="fixed bottom-0 inset-x-0 z-40 bg-paper/95 backdrop-blur-md border-t border-line shadow-[0_-4px_16px_rgba(43,30,38,0.06)] transition-all duration-150"
    >
      {/* Thin segmented progress bar along the top edge */}
      <div className="relative w-full h-1 bg-line/40 overflow-hidden flex">
        <div
          className="h-full bg-teal transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
        {Array.from({ length: total - 1 }).map((_, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0 w-px bg-paper/60 pointer-events-none"
            style={{ left: `${((i + 1) / total) * 100}%` }}
          />
        ))}
      </div>

      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Left: Play/Pause, Previous/Next, Paragraph label with progress */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={handlePauseResume}
            title={playbackState === "PLAYING" ? "Pause (Space)" : "Play (Space)"}
            aria-label={playbackState === "PLAYING" ? "Pause audio briefing" : "Play audio briefing"}
            className="w-10 h-10 rounded-full bg-teal text-cream hover:brightness-92 flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer"
          >
            {playbackState === "PLAYING" ? (
              <Pause className="w-[18px] h-[18px] fill-current" strokeWidth={1.5} />
            ) : (
              <Play className="w-[18px] h-[18px] fill-current ml-0.5" strokeWidth={1.5} />
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              disabled={safeIndex <= 0}
              title="Previous paragraph (Left Arrow)"
              aria-label="Previous paragraph"
              className="w-10 h-10 rounded-control flex items-center justify-center text-ink-muted hover:text-ink hover:bg-cream disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 cursor-pointer"
            >
              <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={safeIndex >= total - 1}
              title="Next paragraph (Right Arrow or N)"
              aria-label="Next paragraph"
              className="w-10 h-10 rounded-control flex items-center justify-center text-ink-muted hover:text-ink hover:bg-cream disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 cursor-pointer"
            >
              <ChevronRight className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          </div>

          <div className="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
            <div className="flex items-center gap-2 text-[13px] text-ink-muted">
              <span className="font-semibold text-ink">
                {activeItem ? activeItem.label : "Report briefing"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-num font-semibold text-ink tabular-nums">
                {current} / {total}
              </span>
            </div>
            <p className="font-sans text-[15px] text-ink-muted truncate max-w-[540px] leading-snug">
              {activeItem ? activeItem.text : "Briefing complete"}
            </p>
          </div>
        </div>

        {/* Right: Speed Toggle */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={toggleSpeed}
            title="Playback speed"
            aria-label={`Playback speed ${playbackSpeed}x`}
            className="h-10 px-3 text-[15px] font-semibold rounded-control text-ink-muted hover:text-ink hover:bg-cream border border-line bg-paper transition-all duration-150 cursor-pointer font-num tabular-nums"
          >
            {playbackSpeed}×
          </button>
        </div>
      </div>

      {/* Footer disclaimer */}
      <div className="border-t border-line/60 py-1.5 px-4 text-center">
        <p className="text-[13px] text-ink-muted">
          This app explains what your report says. It is not a doctor.
        </p>
      </div>
    </div>
  );
}
