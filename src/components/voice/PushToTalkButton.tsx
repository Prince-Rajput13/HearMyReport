"use client";

import { useReportStore } from "@/store/useReportStore";
import { Mic, MicOff, Send, Sparkles } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

export interface PushToTalkButtonProps {
  onSuggestedQuestionClick?: (question: string) => void;
  onOpenTrace?: (answerText: string, trace: string[]) => void;
}

export function PushToTalkButton({ onSuggestedQuestionClick }: PushToTalkButtonProps) {
  const {
    sessionId,
    tests,
    ageBucket,
    reportLabel,
    recordingState,
    setRecordingState,
    addQaExchange,
    disambiguationOptions,
    setDisambiguationOptions,
    setPlaybackState,
    setLatestResolutionTrace,
    demoMode,
  } = useReportStore();

  const [hasApiKey, setHasApiKey] = useState(true);
  const [showTextInput, setShowTextInput] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastSoundTimeRef = useRef<number>(Date.now());
  const animFrameRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const pressStartTimeRef = useRef<number>(0);
  const liveTranscriptRef = useRef<string>("");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((d) => {
        const keyConfigured = Boolean(d.geminiConfigured);
        setHasApiKey(keyConfigured);
        if (!keyConfigured || demoMode) {
          setShowTextInput(true);
        }
      })
      .catch(() => {
        setHasApiKey(false);
        setShowTextInput(true);
      });
  }, [demoMode]);

  // Suggested questions from actual report tests (abnormal first, max 4)
  const abnormalTests = tests.filter((t) => t.status === "HIGH" || t.status === "LOW");
  const otherTests = tests.filter((t) => t.status === "NORMAL" || t.status === "UNSPECIFIED");
  const candidateTests = [...abnormalTests, ...otherTests].slice(0, 4);

  const suggestedQuestions = candidateTests.map((t) => {
    if (t.status === "HIGH") return `Why is my ${t.name} high?`;
    if (t.status === "LOW") return `Why is my ${t.name} low?`;
    return `What does my ${t.name} reading mean?`;
  });

  const triggerBargeIn = () => {
    setPlaybackState("PAUSED");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const startRecording = async () => {
    triggerBargeIn();
    setErrorMessage(null);
    pressStartTimeRef.current = Date.now();
    liveTranscriptRef.current = "";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      // Start live speech recognition if supported
      if (typeof window !== "undefined") {
        const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRec) {
          try {
            const recognition = new SpeechRec();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = "en-IN";
            recognition.onresult = (event: any) => {
              let interim = "";
              for (let i = event.resultIndex; i < event.results.length; ++i) {
                interim += event.results[i][0].transcript;
              }
              if (interim.trim()) {
                liveTranscriptRef.current = interim.trim();
                setTextInput(interim.trim());
              }
            };
            recognition.onerror = () => {};
            recognition.start();
            recognitionRef.current = recognition;
          } catch {}
        }
      }

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: mediaRecorder.mimeType || "audio/webm",
        });
        sendAudioQuery(audioBlob, liveTranscriptRef.current);
        stream.getTracks().forEach((track) => track.stop());
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      };

      mediaRecorder.start(250);
      setRecordingState("RECORDING");

      setupSilenceDetector(stream);
    } catch {
      setErrorMessage("Microphone access unavailable. You can type your question below.");
      setShowTextInput(true);
      setRecordingState("IDLE");
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      setRecordingState("PROCESSING");
      mediaRecorderRef.current.stop();
    }
  };

  const handleMicClick = () => {
    if (recordingState === "RECORDING") {
      stopRecording();
    } else if (recordingState === "IDLE") {
      startRecording();
    }
  };

  const handleMouseDown = () => {
    pressStartTimeRef.current = Date.now();
    if (recordingState === "IDLE") {
      startRecording();
    }
  };

  const handleMouseUp = () => {
    const holdDuration = Date.now() - pressStartTimeRef.current;
    if (holdDuration > 400 && recordingState === "RECORDING") {
      stopRecording();
    }
  };

  const setupSilenceDetector = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      lastSoundTimeRef.current = Date.now();

      const checkVolume = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
        const average = sum / bufferLength;

        if (average > 12) lastSoundTimeRef.current = Date.now();

        if (Date.now() - lastSoundTimeRef.current > 8000) {
          stopRecording();
          return;
        }

        animFrameRef.current = requestAnimationFrame(checkVolume);
      };

      animFrameRef.current = requestAnimationFrame(checkVolume);
    } catch {}
  };

  const sendAudioQuery = async (audioBlob: Blob, capturedText?: string) => {
    if (!sessionId) return;
    setRecordingState("PROCESSING");

    const formData = new FormData();
    formData.append("sessionId", sessionId);
    formData.append("audio", audioBlob, "voice-query.webm");
    if (capturedText && capturedText.trim().length > 0) {
      formData.append("text", capturedText.trim());
    }
    formData.append("tests", JSON.stringify(tests));
    formData.append("ageBucket", ageBucket);
    formData.append("reportLabel", reportLabel || "");

    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMessage(data.error || "Could not understand the question. Please try again.");
        setShowTextInput(true);
        setRecordingState("IDLE");
        return;
      }

      handleQaSuccess(data);
    } catch {
      setErrorMessage("Network error. Please try typing your question.");
      setShowTextInput(true);
      setRecordingState("IDLE");
    }
  };

  const submitTextQuestion = async (queryText?: string) => {
    const q = (queryText || textInput).trim();
    if (!sessionId || !q) return;

    setRecordingState("PROCESSING");
    setErrorMessage(null);

    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          text: q,
          tests,
          ageBucket,
          reportLabel,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMessage(data.error || "Failed to process question.");
        setRecordingState("IDLE");
        return;
      }

      setTextInput("");
      handleQaSuccess(data);
    } catch {
      setErrorMessage("Failed to submit question.");
      setRecordingState("IDLE");
    }
  };

  const handleQaSuccess = (data: any) => {
    if (data.disambiguationOptions && data.disambiguationOptions.length > 0) {
      setDisambiguationOptions(data.disambiguationOptions);
    } else {
      setDisambiguationOptions(null);
    }

    addQaExchange({
      question: data.transcript,
      answer: data.spokenText,
      citations: data.citations || [],
      verified: data.verified,
      clipId: data.clipId,
      trace: data.resolutionTrace || [],
    });

    setLatestResolutionTrace(data.resolutionTrace || []);
    setRecordingState("IDLE");

    // Inline auto-play response audio if available
    if (data.clipId) {
      new Audio(`/api/tts/clip/${data.clipId}`).play().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(data.spokenText);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";
      window.speechSynthesis.speak(utt);
    }
  };

  const isDemo = demoMode || !hasApiKey;

  return (
    <div className="w-full space-y-5">
      {/* Suggested question chips from actual report */}
      {suggestedQuestions.length > 0 && (
        <div className="space-y-2">
          <span className="text-xs font-semibold text-ink-muted block">
            Suggested questions from your report:
          </span>
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions.map((sq, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onSuggestedQuestionClick?.(sq);
                  submitTextQuestion(sq);
                }}
                className="py-1.5 px-3 rounded-control text-xs font-medium bg-paper hover:bg-cream border border-line text-ink transition-colors cursor-pointer text-left"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Disambiguation choices if needed */}
      {disambiguationOptions && disambiguationOptions.length > 0 && (
        <div className="p-4 rounded-panel bg-cream border border-line space-y-2.5">
          <p className="text-sm font-semibold text-ink flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal" />
            <span>Did you mean one of these specific tests?</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {disambiguationOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setDisambiguationOptions(null);
                  submitTextQuestion(opt);
                }}
                className="py-1.5 px-3 rounded-control bg-paper hover:bg-line/40 text-ink text-xs font-semibold border border-line transition-colors"
              >
                Check {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-control bg-rose-tint border border-rose text-rose text-xs font-semibold">
          {errorMessage}
        </div>
      )}

      {/* Main Mic & Text Input Area */}
      <div className="bg-paper rounded-panel border border-line p-6 flex flex-col items-center justify-center text-center space-y-4">
        {isDemo && (
          <p className="text-xs text-ink-muted">
            Demo mode active: Speech uses your browser&apos;s voice. Type your question below or use the microphone.
          </p>
        )}

        {/* Large Teal Microphone Button */}
        <div className="relative flex flex-col items-center">
          {recordingState === "RECORDING" && (
            <div className="absolute -inset-3 rounded-full bg-teal-tint animate-pulse-wave pointer-events-none" />
          )}

          <button
            type="button"
            onClick={handleMicClick}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onTouchStart={handleMouseDown}
            onTouchEnd={handleMouseUp}
            disabled={recordingState === "PROCESSING"}
            aria-label={recordingState === "RECORDING" ? "Click to stop and send" : "Click to speak"}
            className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center text-cream transition-all cursor-pointer active:scale-95 focus-visible:outline-teal ${
              recordingState === "RECORDING"
                ? "bg-rose ring-4 ring-rose-tint animate-pulse"
                : recordingState === "PROCESSING"
                ? "bg-teal-tint text-teal animate-pulse"
                : "bg-teal hover:opacity-90"
            }`}
          >
            {recordingState === "RECORDING" ? (
              <MicOff className="w-7 h-7" />
            ) : (
              <Mic className="w-7 h-7" />
            )}
          </button>

          <p className="text-xs text-ink-muted mt-2" aria-live="polite" aria-atomic="true">
            {recordingState === "RECORDING"
              ? "Listening to you... Speak now (Tap mic when done or wait for silence)"
              : recordingState === "PROCESSING"
              ? "Synthesizing answer..."
              : "Click to speak or hold down"}
          </p>
        </div>

        {/* "Type instead" link toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowTextInput(!showTextInput)}
            className="text-xs font-semibold text-teal hover:underline"
          >
            {showTextInput ? "Hide text input" : "Type instead"}
          </button>
        </div>

        {/* Text Input Box */}
        {showTextInput && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitTextQuestion();
            }}
            className="w-full flex items-center gap-2 pt-2 max-w-xl"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask about kidney, sugar, thyroid, or a specific test..."
              className="flex-1 px-3.5 py-2.5 rounded-control border border-line bg-cream text-ink text-sm focus-visible:outline-teal placeholder:text-ink-muted/50"
            />
            <button
              type="submit"
              disabled={recordingState === "PROCESSING" || !textInput.trim()}
              className="py-2.5 px-4 rounded-control bg-teal text-cream hover:opacity-90 disabled:opacity-40 font-semibold text-sm transition-opacity flex items-center gap-1.5 focus-visible:outline-teal"
            >
              <span>Ask</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
