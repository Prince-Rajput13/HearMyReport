"use client";

import { useReportStore } from "@/store/useReportStore";
import { AlertCircle, CheckCircle2, Mic, MicOff, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function PushToTalkButton() {
  const {
    sessionId,
    recordingState,
    failedVoiceAttempts,
    setRecordingState,
    incrementFailedAttempts,
    resetFailedAttempts,
    addQaExchange,
    disambiguationOptions,
    setDisambiguationOptions,
    setPlaybackState,
    setLatestResolutionTrace,
  } = useReportStore();

  const [hasApiKey, setHasApiKey] = useState(true);
  const [textInput, setTextInput] = useState("");
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [echoUnderstanding, setEchoUnderstanding] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSoundTimeRef = useRef<number>(Date.now());
  const animFrameRef = useRef<number | null>(null);

  // Check if Gemini key is active
  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((d) => setHasApiKey(Boolean(d.geminiConfigured)))
      .catch(() => setHasApiKey(false));
  }, []);

  // Barge-in: Stop any active speech immediately
  const triggerBargeIn = () => {
    setPlaybackState("PAUSED");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const startRecording = async () => {
    triggerBargeIn();
    setErrorMessage(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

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
        stream.getTracks().forEach((track) => track.stop());
        cleanupAudioContext();
        submitAudioQuestion(audioBlob);
      };

      mediaRecorder.start(250);
      setRecordingState("RECORDING");

      // Set up 8-second Web Audio silence detector
      setupSilenceDetector(stream);
    } catch (err: any) {
      console.warn("Microphone access denied or unavailable:", err);
      incrementFailedAttempts();
      setErrorMessage("Microphone access denied. You can use the text input below.");
      setRecordingState("IDLE");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      setRecordingState("PROCESSING");
      mediaRecorderRef.current.stop();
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
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;

        // If sound above threshold (~12/255), reset silence clock
        if (average > 12) {
          lastSoundTimeRef.current = Date.now();
        }

        // If 8 seconds of continuous silence elapsed, auto-stop
        if (Date.now() - lastSoundTimeRef.current > 8000) {
          stopRecording();
          return;
        }

        animFrameRef.current = requestAnimationFrame(checkVolume);
      };

      animFrameRef.current = requestAnimationFrame(checkVolume);
    } catch (e) {
      console.warn("Silence detector setup fallback:", e);
    }
  };

  const cleanupAudioContext = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  };

  const submitAudioQuestion = async (audioBlob: Blob) => {
    if (!sessionId) return;
    setRecordingState("PROCESSING");

    const formData = new FormData();
    formData.append("sessionId", sessionId);
    formData.append("audio", audioBlob, "voice-query.webm");

    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        incrementFailedAttempts();
        setErrorMessage(data.error || "Could not understand the question. Please try again.");
        setRecordingState("IDLE");
        return;
      }

      handleQaSuccess(data);
    } catch (err: any) {
      incrementFailedAttempts();
      setErrorMessage("Network error processing voice query. Please try again or use text.");
      setRecordingState("IDLE");
    }
  };

  const submitTextQuestion = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!sessionId || !textInput.trim()) return;

    setRecordingState("PROCESSING");
    setErrorMessage(null);

    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          text: textInput.trim(),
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
    } catch (err: any) {
      setErrorMessage("Failed to submit question.");
      setRecordingState("IDLE");
    }
  };

  const handleQaSuccess = (data: any) => {
    resetFailedAttempts();
    setLastTranscript(data.transcript);

    // Echo understanding
    if (data.citations && data.citations.length > 0) {
      const testNames = data.citations.map((c: any) => c.testName).join(", ");
      setEchoUnderstanding(`Understood: Asking about ${testNames}`);
    } else {
      setEchoUnderstanding(`Understood: "${data.transcript}"`);
    }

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

    // Play response audio or speech with female voice
    if (data.clipId) {
      const audio = new Audio(`/api/tts/clip/${data.clipId}`);
      audio.play().catch(() => {});
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(data.spokenText);
      utt.rate = 0.94;
      utt.pitch = 1.02;
      utt.lang = "en-IN";

      const voices = window.speechSynthesis.getVoices();
      const preferredNames = ["Google UK English Female", "Samantha", "Veena", "Karen", "Moira", "Fiona"];
      let selectedVoice = voices.find(v => preferredNames.some(name => v.name.toLowerCase().includes(name.toLowerCase())));
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith("en") && (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("woman")));
      }
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith("en"));
      }
      if (selectedVoice) {
        utt.voice = selectedVoice;
      }

      window.speechSynthesis.speak(utt);
    }
  };

  const handleDisambiguationSelect = (optionName: string) => {
    setDisambiguationOptions(null);
    setTextInput(optionName);
    if (!sessionId) return;
    setRecordingState("PROCESSING");

    fetch("/api/qa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, text: optionName }),
    })
      .then((r) => r.json())
      .then((data) => {
        handleQaSuccess(data);
      })
      .catch(() => setRecordingState("IDLE"));
  };

  // Condition to reveal text input: >= 2 failed voice attempts OR no Gemini key
  const showFallbackInput = failedVoiceAttempts >= 2 || !hasApiKey;

  return (
    <div id="qa-section" className="w-full flex flex-col items-center">
      {/* Disambiguation Buttons */}
      {disambiguationOptions && disambiguationOptions.length > 0 && (
        <div className="w-full max-w-xl mb-6 p-4 rounded-3xl bg-amber-50 border-2 border-amber-300 shadow-sm">
          <p className="text-sm font-bold text-amber-900 mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600" />
            Did you mean one of these specific tests?
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {disambiguationOptions.map((opt) => (
              <button
                key={opt}
                onClick={() => handleDisambiguationSelect(opt)}
                className="py-3 px-4 rounded-2xl bg-white hover:bg-amber-100 text-amber-950 font-extrabold text-sm border border-amber-300 shadow-2xs transition-all text-center focus-visible:ring-4 active:scale-95 cursor-pointer"
              >
                Check {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Push-To-Talk Button */}
      <div className="relative flex flex-col items-center justify-center my-4">
        {/* Pulsing visual rings during active recording */}
        {recordingState === "RECORDING" && (
          <div className="absolute w-36 h-36 rounded-full bg-[#DC2626]/20 animate-ping pointer-events-none" />
        )}

        <button
          onMouseDown={startRecording}
          onMouseUp={stopRecording}
          onTouchStart={(e) => {
            e.preventDefault();
            startRecording();
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            stopRecording();
          }}
          disabled={recordingState === "PROCESSING"}
          className={`relative z-10 w-28 h-28 sm:w-34 sm:h-34 rounded-full flex flex-col items-center justify-center font-extrabold text-white shadow-xl transition-all select-none cursor-pointer active:scale-95 ${
            recordingState === "RECORDING"
              ? "bg-[#DC2626] ring-8 ring-[#FECACA] scale-105"
              : recordingState === "PROCESSING"
              ? "bg-amber-600 opacity-90 animate-pulse"
              : "bg-[#DC2626] hover:bg-[#B91C1C] ring-6 ring-[#FEF2F2]"
          }`}
        >
          {recordingState === "RECORDING" ? (
            <>
              <MicOff className="w-10 h-10 mb-1" />
              <span className="text-[11px] uppercase tracking-wider font-extrabold">Release</span>
            </>
          ) : recordingState === "PROCESSING" ? (
            <>
              <Sparkles className="w-10 h-10 mb-1 animate-spin" />
              <span className="text-[11px] uppercase tracking-wider font-extrabold">Analyzing...</span>
            </>
          ) : (
            <>
              <Mic className="w-10 h-10 mb-1" />
              <span className="text-[11px] uppercase tracking-wider font-extrabold">Hold to Talk</span>
            </>
          )}
        </button>

        <p className="mt-4 text-sm font-semibold text-[#4B5563] text-center">
          {recordingState === "RECORDING"
            ? "Listening... Speak your question now (Auto-stops on 8s silence)"
            : recordingState === "PROCESSING"
            ? "Verifying clinical data and synthesizing response..."
            : "Press & hold the microphone to ask about any test"}
        </p>
      </div>

      {/* Transcript & Understanding Echo */}
      {echoUnderstanding && (
        <div className="w-full max-w-xl p-4 mt-2 mb-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-sm flex items-center gap-2.5 shadow-2xs">
          <CheckCircle2 className="w-5 h-5 text-[#DC2626] shrink-0" />
          <span className="font-bold">{echoUnderstanding}</span>
        </div>
      )}

      {/* Error message banner */}
      {errorMessage && (
        <div className="w-full max-w-xl p-4 mt-2 mb-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Fallback Text Input (Revealed after 2 failed voice attempts or if GEMINI_API_KEY is unset) */}
      {showFallbackInput && (
        <div className="w-full max-w-xl mt-4 p-5 rounded-3xl bg-white border border-[#E5E7EB] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563]">
              {hasApiKey ? "Text Fallback Active (2 Voice Attempts Failed)" : "Text Mode Active (Zero-Key Demo)"}
            </span>
          </div>

          <form onSubmit={submitTextQuestion} className="flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="e.g. What does my potassium level mean?"
              className="flex-1 px-4 py-3 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#111827] text-base focus:ring-2 focus:ring-[#DC2626] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || recordingState === "PROCESSING"}
              className="px-5 py-3 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-40 text-white font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-xs"
            >
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
