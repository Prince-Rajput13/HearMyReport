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
  isStrict?: boolean;
  tierLabel?: string;
  headlineRangeText?: string;
  allBands?: Array<{ label: string; text: string }>;
  matchedBandLabel?: string;
  expectedText?: string;
  ageBands?: AgeBand[];
  rawText: string;
}

export interface ReportPartitionCounts {
  totalRead: number;
  inRange: number;
  high: number;
  low: number;
  conflict: number;
  qualitativeDiffers: number;
  noRangePrinted: number;
  pending: number;
}

export function computePartitionCounts(tests: TestResult[]): ReportPartitionCounts {
  let inRange = 0;
  let high = 0;
  let low = 0;
  let conflict = 0;
  let qualitativeDiffers = 0;
  let noRangePrinted = 0;
  let pending = 0;

  for (const t of tests) {
    if (t.status === "RESULT_PENDING") {
      pending++;
    } else if (t.status === "CONFLICT") {
      conflict++;
    } else if (t.status === "HIGH") {
      if (t.parsedRange?.kind === "QUALITATIVE") {
        qualitativeDiffers++;
      } else {
        high++;
      }
    } else if (t.status === "LOW") {
      if (t.parsedRange?.kind === "QUALITATIVE") {
        qualitativeDiffers++;
      } else {
        low++;
      }
    } else if (t.status === "NORMAL") {
      inRange++;
    } else {
      // UNSPECIFIED
      noRangePrinted++;
    }
  }

  const totalRead = tests.length;
  return {
    totalRead,
    inRange,
    high,
    low,
    conflict,
    qualitativeDiffers,
    noRangePrinted,
    pending,
  };
}

export interface TestResult {
  name: string;
  canonicalName: string;
  method?: string;
  flag?: string | null;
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
  panel?: string;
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

export type BriefingParagraphKind =
  | "overview"
  | "attention"
  | "above"
  | "below"
  | "within"
  | "no_range"
  | "not_included"
  | "closing";

export interface BriefingParagraph {
  id: string;
  kind: BriefingParagraphKind;
  text: string;
  spokenText: string;
  testIds?: string[];
  source: "llm" | "template";
  verified: boolean;
  clipId?: string;
}

export interface AlertNotificationResult {
  hasAssociate: boolean;
  optedIn: boolean;
  associateName?: string;
  emailSent: boolean;
  whatsappUrl: string;
  smsUrl: string;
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
  briefingParagraphs?: BriefingParagraph[];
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
