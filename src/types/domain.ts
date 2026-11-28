export type TestStatus =
  | "HIGH"
  | "LOW"
  | "NORMAL"
  | "UNSPECIFIED"
  | "RESULT_PENDING"
  | "CONFLICT";

export type DeviationLevel = "MILD" | "MODERATE" | "MARKED" | "CRITICAL";

export type AgeBucket = "18-30" | "31-45" | "46-60" | "61-75" | "76+";

export interface ReportMetadata {
  ageYears?: number;
  ageMonths?: number;
  sex?: "Male" | "Female" | "Other";
  collectionDate?: string;
  reportDate?: string;
  status?: "Interim" | "Final";
}

export interface AgeBand {
  minAge: number;
  maxAge: number;
  low: number;
  high: number;
  unit?: string;
}

export type RangeKind =
  | "TWO_SIDED"
  | "LESS_THAN"
  | "GREATER_THAN"
  | "QUALITATIVE"
  | "AGE_BANDED"
  | "UNSPECIFIED";

export interface ParsedReferenceRange {
  kind: RangeKind;
  low?: number;
  high?: number;
  limit?: number;
  expectedText?: string;
  ageBands?: AgeBand[];
  rawText: string;
}

export interface TestResult {
  name: string;
  canonicalName: string;
  value: number | string;
  numericValue: number | null;
  unit: string;
  referenceRangeText: string;
  parsedRange: ParsedReferenceRange;
  status: TestStatus;
  deviationLevel: DeviationLevel | null;
  flagFromReport: string | null;
  pageNumber: number;
  ageSensitive: boolean;
  ageStraddleNote?: string;
  bbox?: {
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface UnparsedRow {
  rawText: string;
  pageNumber: number;
  reason: string;
}

export type BriefingKind =
  | "DISCLAIMER"
  | "HEADER"
  | "COUNTS"
  | "SKIPPED"
  | "ALERT"
  | "TEST_RESULT"
  | "QA_PROMPT";

export interface BriefingSentence {
  id: string;
  kind: BriefingKind;
  text: string;
  testResultRef?: TestResult;
  verified: boolean;
  clipId?: string;
}

export interface ActiveSession {
  sessionId: string;
  userId: string;
  ageBucket: AgeBucket;
  reportLabel: string;
  metadata?: ReportMetadata;
  tests: TestResult[];
  unparsedRows: UnparsedRow[];
  scannedPages: number[];
  briefingSentences: BriefingSentence[];
  createdAt: number;
  expiresAt: number;
}

export interface Citation {
  testName: string;
  value: string;
  unit: string;
  range: string;
  status: TestStatus;
  page: number;
}

export interface QAResponse {
  transcript: string;
  detectedLanguage: string;
  confidence: number;
  clarificationNeeded: boolean;
  disambiguationOptions?: string[];
  spokenText: string;
  verified: boolean;
  clipId?: string;
  citations: Citation[];
  resolutionTrace: string[];
}
