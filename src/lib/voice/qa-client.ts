import { Citation, TestResult } from "@/types/domain";
import { sharedAudioController } from "./audio-controller";

export interface AskQuestionParams {
  sessionId: string;
  tests: TestResult[];
  ageBucket: string;
  reportLabel: string;
  questionText?: string;
  audioBlob?: Blob;
}

export interface AskQuestionResult {
  transcript?: string;
  spokenText: string;
  verified: boolean;
  clipId?: string;
  citations?: Citation[];
  resolutionTrace?: string[];
}

export async function askQuestionApi(params: AskQuestionParams): Promise<AskQuestionResult> {
  const { sessionId, tests, ageBucket, reportLabel, questionText, audioBlob } = params;

  let res: Response;
  if (audioBlob) {
    const formData = new FormData();
    formData.append("sessionId", sessionId);
    formData.append("audio", audioBlob, "recording.webm");
    formData.append("tests", JSON.stringify(tests));
    formData.append("ageBucket", ageBucket || "31-45");
    formData.append("reportLabel", reportLabel || "Medical Lab Report");

    res = await fetch("/api/qa", {
      method: "POST",
      body: formData,
    });
  } else {
    res = await fetch("/api/qa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        text: questionText || "",
        tests,
        ageBucket,
        reportLabel,
      }),
    });
  }

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || "Could not resolve your question.");
  }

  return {
    transcript: data.transcript,
    spokenText: data.spokenText,
    verified: data.verified ?? true,
    clipId: data.clipId,
    citations: data.citations || [],
    resolutionTrace: data.resolutionTrace || [],
  };
}

export function playAnswerAudio(
  text: string,
  clipId?: string,
  options?: {
    onStart?: () => void;
    onEnded?: () => void;
    onError?: () => void;
  }
) {
  if (clipId) {
    return sharedAudioController.playClip(`/api/tts/clip/${clipId}`, text, options);
  } else {
    return sharedAudioController.playSpeech(text, options);
  }
}

export function stopAnswerAudio() {
  return sharedAudioController.stopAll();
}

export function fallbackSpeechAnswer(text: string) {
  sharedAudioController.playSpeech(text);
}
