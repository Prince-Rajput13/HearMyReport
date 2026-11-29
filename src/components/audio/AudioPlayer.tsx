"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useReportStore } from "@/store/useReportStore";
import {
  INTER_PARAGRAPH_GAP_MS,
  INTER_PARAGRAPH_GAP_SEC,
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
  const preparingPromisesRef = useRef<Map<string, Promise<string | undefined>>>(new Map());
  const isPlayingRef = useRef<boolean>(false);
  const autoTransitionRef = useRef<boolean>(false);

  useEffect(() => {
    isPlayingRef.current = playbackState === "PLAYING";
  }, [playbackState]);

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

  // Fetch / verify clipId on-demand and pre-decode AudioBuffer into AudioContext memory
  const resolveAndPredecodeClip = useCallback(
    async (item: PlayableItem | undefined): Promise<string | undefined> => {
      if (!item) return undefined;
      if (item.clipId) {
        await sharedAudioController.prefetchClip(`/api/tts/clip/${item.clipId}`).catch(() => {});
        return item.clipId;
      }
      if (!item.isParagraph) return undefined;

      const existing = preparingPromisesRef.current.get(item.id);
      if (existing) return existing;

      const promise = (async () => {
        try {
          const res = await fetch("/api/tts/replay", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: item.spokenText || item.text }),
          });
          if (!res.ok) return undefined;
          const data = await res.json();
          if (data.clipId) {
            updateParagraphClip(item.id, data.clipId, Boolean(data.verified));
            await sharedAudioController.prefetchClip(`/api/tts/clip/${data.clipId}`).catch(() => {});
            return data.clipId as string;
          }
          return undefined;
        } catch {
          return undefined;
        } finally {
          preparingPromisesRef.current.delete(item.id);
        }
      })();

      preparingPromisesRef.current.set(item.id, promise);
      return promise;
    },
    [updateParagraphClip]
  );

  // Prefetch remaining paragraphs in parallel once briefing loads or playback begins
  useEffect(() => {
    if (items.length <= 1) return;
    const toPrefetch = items.slice(1, 4).filter((it) => it.isParagraph && !it.clipId);
    if (toPrefetch.length === 0) return;

    toPrefetch.forEach((it) => {
      resolveAndPredecodeClip(it).catch(() => {});
    });
  }, [items, resolveAndPredecodeClip]);

  const advanceToIndex = useCallback(
    (nextIdx: number) => {
      if (nextIdx < items.length) {
        setSentenceIndex(nextIdx);
      } else {
        setPlaybackState("ENDED");
      }
    },
    [items.length, setSentenceIndex, setPlaybackState]
  );

  const handleNext = useCallback(() => {
    autoTransitionRef.current = false;
    sharedAudioController.stopAll();
    if (safeIndex < items.length - 1) {
      setSentenceIndex(safeIndex + 1);
    } else {
      setPlaybackState("ENDED");
    }
  }, [safeIndex, items.length, setSentenceIndex, setPlaybackState]);

  const handlePrev = useCallback(() => {
    autoTransitionRef.current = false;
    sharedAudioController.stopAll();
    if (safeIndex > 0) {
      setSentenceIndex(safeIndex - 1);
    }
  }, [safeIndex, setSentenceIndex]);

  // Schedule paragraph n+1 sample-accurately on the AudioContext timeline while n plays
  const scheduleNextOnTimeline = useCallback(
    async (currentIdx: number) => {
      const nextIdx = currentIdx + 1;
      const nextItem = items[nextIdx];
      if (!nextItem) return;

      const nextClipId = await resolveAndPredecodeClip(nextItem);
      if (!nextClipId || !isPlayingRef.current) return;

      const nextUrl = `/api/tts/clip/${nextClipId}`;
      await sharedAudioController.scheduleNextClip(nextUrl, {
        gapSec: INTER_PARAGRAPH_GAP_SEC,
        playbackRate: playbackSpeed,
        onStart: () => {
          autoTransitionRef.current = true;
          setSentenceIndex(nextIdx);
          setPlaybackState("PLAYING");
          // Chain prefetch & schedule for n+2 as soon as n+1 starts
          scheduleNextOnTimeline(nextIdx);
        },
        onEnded: () => {
          if (nextIdx >= items.length - 1) {
            setPlaybackState("ENDED");
          } else {
            const followingItem = items[nextIdx + 1];
            const followingUrl = followingItem?.clipId ? `/api/tts/clip/${followingItem.clipId}` : "";
            if (!followingUrl || !sharedAudioController.hasScheduledClip(followingUrl)) {
              autoTransitionRef.current = false;
              advanceToIndex(nextIdx + 1);
            }
          }
        },
      });
    },
    [items, playbackSpeed, resolveAndPredecodeClip, setSentenceIndex, setPlaybackState, advanceToIndex]
  );

  const playCurrent = useCallback(async () => {
    if (!activeItem) return;

    const myToken = sharedAudioController.getToken();
    const clipId = activeItem.clipId || (await resolveAndPredecodeClip(activeItem));

    // If user cancelled/skipped while awaiting TTS synthesis, abort
    if (!sharedAudioController.isCurrentToken(myToken) && !isPlayingRef.current) return;

    const gapMs = safeIndex < items.length - 1 ? INTER_PARAGRAPH_GAP_MS : 0;

    if (clipId) {
      const clipUrl = `/api/tts/clip/${clipId}`;
      sharedAudioController.playClip(clipUrl, activeItem.spokenText, {
        playbackRate: playbackSpeed,
        interParagraphGapMs: gapMs,
        onStart: () => {
          setPlaybackState("PLAYING");
          // Immediately prefetch & schedule paragraph n+1 directly on AudioContext timeline
          scheduleNextOnTimeline(safeIndex);
        },
        onEnded: () => handleNext(),
        onError: () => handleNext(),
      });
    } else {
      // Keyless Demo Mode: smooth single-utterance paragraph playback with Chrome keep-alive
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
    items.length,
    safeIndex,
    playbackSpeed,
    handleNext,
    setPlaybackState,
    resolveAndPredecodeClip,
    scheduleNextOnTimeline,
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

  // Sync playback on index changes (skipping if AudioContext timeline already transitioned seamlessly)
  useEffect(() => {
    if (autoTransitionRef.current) {
      autoTransitionRef.current = false;
      return;
    }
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
      {/* Thin segmented progress bar along top edge */}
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
            <p className="font-sans text-[15px] text-ink-muted truncate max-w-[580px] leading-snug">
              {activeItem ? activeItem.text : "Briefing complete"}
            </p>
          </div>
        </div>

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

      <div className="border-t border-line/60 py-1.5 px-4 text-center">
        <p className="text-[13px] text-ink-muted">
          This app explains what your report says. It is not a doctor.
        </p>
      </div>
    </div>
  );
}
