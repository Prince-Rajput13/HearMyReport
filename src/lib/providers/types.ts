import { DeviationLevel, TestStatus } from "../../types/domain";

export type ProviderResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "KEY_NOT_SET" | "API_ERROR"; message: string };

export interface ExplainPromptInput {
  test_name: string;
  status: TestStatus;
  deviation_level: DeviationLevel | null;
  age_range: string;
  groundingExcerpt?: string;
  retryReason?: string;
}

export interface ExplainOutput {
  unknown: boolean;
  what_it_measures: string | null;
  what_this_result_generally_means: string | null;
}

export interface LLMProvider {
  generateExplanation(input: ExplainPromptInput): Promise<ProviderResult<ExplainOutput>>;
}

export interface STTTranscriptResult {
  transcript: string;
  detectedLanguage: string;
  confidence: number;
}

export interface STTProvider {
  transcribe(
    audioBuffer: Buffer | Uint8Array,
    mimeType: "audio/webm" | "audio/wav",
    hints?: string[],
    verbatimVerify?: boolean
  ): Promise<ProviderResult<STTTranscriptResult>>;
}

export interface TTSAudioResult {
  audioBuffer: Buffer;
  mimeType: "audio/wav";
}

export interface TTSSynthesizeOptions {
  plainTextOnly?: boolean;
}

export interface TTSProvider {
  synthesize(text: string, options?: TTSSynthesizeOptions): Promise<ProviderResult<TTSAudioResult>>;
}

export interface EmailAlertInput {
  to: string;
  associateName: string;
  patientName?: string;
  criticalTestName: string;
  reportDate: string;
  value?: string;
  unit?: string;
  shareValues: boolean;
  unsubscribeUrl?: string;
}

export interface EmailProvider {
  sendCriticalAlert(input: EmailAlertInput): Promise<ProviderResult<{ id: string }>>;
}
