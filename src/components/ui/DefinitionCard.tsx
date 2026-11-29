"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Volume2, X } from "lucide-react";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { getHeadlineRangeDisplay } from "@/lib/pdf/parse-ranges";
import { useReportStore } from "@/store/useReportStore";
import type { TestResult } from "@/types/domain";
import { RangeBar } from "./RangeBar";
import { formatMedicalUnit } from "./ResultCard";

export interface DefinitionCardProps {
  test: TestResult;
  onClose: () => void;
  onHowChecked?: () => void;
  compact?: boolean;
}

interface ExplainApiData {
  whatItMeasures: string | null;
  whatThisResultGenerallyMeans: string | null;
  spokenExplanation: string;
}

const definitionCache = new Map<string, ExplainApiData>();

export function DefinitionCard({
  test,
  onClose,
  onHowChecked,
  compact = false,
}: DefinitionCardProps) {
  const { ageBucket } = useReportStore();
  const cacheKey = `${test.canonicalName || test.name}::${test.status}::${ageBucket}`;

  const [data, setData] = useState<ExplainApiData | null>(
    () => definitionCache.get(cacheKey) || null
  );
  const [loading, setLoading] = useState<boolean>(!definitionCache.has(cacheKey));
  const [playingAudio, setPlayingAudio] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = definitionCache.get(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        testName: test.canonicalName || test.name,
        status: test.status,
        deviationLevel: test.deviationLevel,
        ageBucket,
      }),
    })
      .then((res) => res.json())
      .then((resData) => {
        if (!active) return;
        const normalized: ExplainApiData = {
          whatItMeasures:
            resData.whatItMeasures ||
            `evaluates ${String(test.canonicalName || test.name).toLowerCase()} in your sample`,
          whatThisResultGenerallyMeans: resData.whatThisResultGenerallyMeans || null,
          spokenExplanation:
            resData.spokenExplanation ||
            `In general, ${test.canonicalName || test.name} measures a biological lab parameter. Your value is ${test.value} ${test.unit}. Please discuss this with your doctor.`,
        };
        definitionCache.set(cacheKey, normalized);
        setData(normalized);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        const fallback: ExplainApiData = {
          whatItMeasures: `evaluates ${String(test.canonicalName || test.name).toLowerCase()} in your sample`,
          whatThisResultGenerallyMeans: null,
          spokenExplanation: `Your ${test.canonicalName || test.name} is ${test.value} ${test.unit}. Please discuss this with your doctor.`,
        };
        setData(fallback);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, test.canonicalName, test.name, test.status, test.deviationLevel, test.value, test.unit, ageBucket]);

  const formattedUnit = formatMedicalUnit(test.unit);
  const headlineRange = getHeadlineRangeDisplay(test.parsedRange, test.referenceRangeText);

  const handleHearExplanation = async () => {
    const textToSpeak = data
      ? `Your ${test.canonicalName || test.name} is ${test.value} ${test.unit}. ${data.spokenExplanation}`
      : `Your ${test.canonicalName || test.name} is ${test.value} ${test.unit}.`;

    setPlayingAudio(true);
    try {
      const res = await fetch("/api/tts/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToSpeak }),
      });
      const replayData = await res.json();
      if (replayData.clipId) {
        sharedAudioController.playClip(`/api/tts/clip/${replayData.clipId}`, textToSpeak, {
          onEnded: () => setPlayingAudio(false),
          onError: () => setPlayingAudio(false),
        });
      } else {
        sharedAudioController.playSpeech(textToSpeak, {
          onEnded: () => setPlayingAudio(false),
          onError: () => setPlayingAudio(false),
        });
      }
    } catch {
      sharedAudioController.playSpeech(textToSpeak, {
        onEnded: () => setPlayingAudio(false),
        onError: () => setPlayingAudio(false),
      });
    }
  };

  const cleanMeasuresText = (raw: string | null) => {
    if (!raw) return "";
    const trimmed = raw.trim();
    if (/^(measures|evaluates|checks)\b/i.test(trimmed)) {
      return `${test.canonicalName || test.name} ${trimmed}.`;
    }
    return trimmed.endsWith(".") ? trimmed : `${trimmed}.`;
  };

  return (
    <div
      className={`rounded-panel bg-cream border border-teal/35 ${
        compact ? "p-4" : "p-5"
      } space-y-3.5 animate-in fade-in duration-150`}
      role="region"
      aria-label={`Plain-language definition for ${test.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <span className="text-[13px] font-medium text-teal">Plain-language definition</span>
          <h4 className="font-sans text-[16px] font-semibold text-ink">
            {test.canonicalName || test.name}
          </h4>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={`Close definition for ${test.name}`}
          className="w-8 h-8 rounded-control flex items-center justify-center text-ink-muted hover:text-ink hover:bg-paper transition-colors cursor-pointer shrink-0"
        >
          <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
        </button>
      </div>

      {/* What it measures */}
      <div className="space-y-1">
        <p className="text-[13px] font-medium text-ink-muted">What it measures</p>
        {loading ? (
          <div className="space-y-1.5 py-1">
            <div className="h-3.5 w-full bg-line/60 rounded-control animate-pulse" />
            <div className="h-3.5 w-2/3 bg-line/60 rounded-control animate-pulse" />
          </div>
        ) : (
          <p className="text-[15px] text-ink leading-[1.6]">
            {cleanMeasuresText(data?.whatItMeasures || null)}
          </p>
        )}
      </div>

      {/* What your result shows */}
      <div className="space-y-2 pt-1 border-t border-line/70">
        <p className="text-[13px] font-medium text-ink-muted">What your result shows</p>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[15px]">
          <span>
            <strong
              className={`font-num font-semibold tabular-nums ${
                test.status === "HIGH" || test.status === "LOW" ? "text-rose" : "text-teal"
              }`}
            >
              {test.value}
              {formattedUnit ? ` ${formattedUnit}` : ""}
            </strong>{" "}
            <span className="text-ink-muted">
              {test.status === "HIGH"
                ? "is above"
                : test.status === "LOW"
                ? "is below"
                : test.status === "NORMAL"
                ? "is within"
                : "reported against"}{" "}
              {headlineRange ? (
                <span className="font-num tabular-nums">the range of {headlineRange}</span>
              ) : (
                "no printed reference range"
              )}
              .
            </span>
          </span>
        </div>

        <RangeBar
          value={test.value}
          low={test.parsedRange?.low}
          high={test.parsedRange?.high}
          limit={test.parsedRange?.limit}
          kind={test.parsedRange?.kind}
          unit={formattedUnit}
          label={test.name}
        />

        {!loading && data?.whatThisResultGenerallyMeans && (
          <p className="text-[15px] text-ink-muted leading-[1.6]">
            A result in this direction {data.whatThisResultGenerallyMeans}
          </p>
        )}
      </div>

      {/* Actions: Hear explanation (teal) + How this was checked */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={handleHearExplanation}
          disabled={loading}
          className="h-9 px-3.5 rounded-control border border-teal text-teal bg-paper hover:bg-teal-tint font-semibold text-[14px] inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50"
        >
          <Volume2 className="w-[16px] h-[16px]" strokeWidth={1.5} />
          <span>{playingAudio ? "Playing..." : "Hear explanation"}</span>
        </button>

        {onHowChecked && (
          <button
            type="button"
            onClick={onHowChecked}
            className="text-[13px] font-medium text-ink-muted hover:text-ink underline underline-offset-2 inline-flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-[15px] h-[15px] text-teal" strokeWidth={1.5} />
            <span>How this was checked</span>
          </button>
        )}
      </div>
    </div>
  );
}
