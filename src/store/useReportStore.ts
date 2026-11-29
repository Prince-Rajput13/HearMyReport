import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AgeBucket,
  AlertNotificationResult,
  BriefingParagraph,
  BriefingSentence,
  Citation,
  TestResult,
  UnparsedRow,
} from "../types/domain";

export interface QAExchange {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  verified: boolean;
  clipId?: string;
  trace: string[];
  createdAt: number;
}

export type PlaybackState = "IDLE" | "PLAYING" | "PAUSED" | "ENDED";
export type RecordingState = "IDLE" | "RECORDING" | "PROCESSING";

interface ReportStoreState {
  // Session details
  sessionId: string | null;
  reportLabel: string | null;
  ageBucket: AgeBucket;
  tests: TestResult[];
  unparsedRows: UnparsedRow[];
  scannedPages: number[];
  briefingSentences: BriefingSentence[];
  briefingParagraphs: BriefingParagraph[];
  associateAlert: AlertNotificationResult | null;
  demoMode: boolean;

  // Briefing Playback state (tracks paragraph index when briefingParagraphs are loaded)
  currentSentenceIndex: number;
  playbackState: PlaybackState;

  // Voice Q&A state
  recordingState: RecordingState;
  failedVoiceAttempts: number;
  qaHistory: QAExchange[];
  disambiguationOptions: string[] | null;

  // Inspection Drawer
  traceDrawerOpen: boolean;
  latestResolutionTrace: string[];

  // Actions
  setSession: (session: {
    sessionId: string;
    reportLabel: string;
    ageBucket?: AgeBucket;
    tests?: TestResult[];
    unparsedRows?: UnparsedRow[];
    scannedPages?: number[];
    briefingSentences: BriefingSentence[];
    briefingParagraphs?: BriefingParagraph[];
    associateAlert?: AlertNotificationResult | null;
  }) => void;
  setSentenceIndex: (index: number) => void;
  setPlaybackState: (state: PlaybackState) => void;
  updateParagraphClip: (paragraphId: string, clipId: string, verified?: boolean) => void;
  setRecordingState: (state: RecordingState) => void;
  incrementFailedAttempts: () => void;
  resetFailedAttempts: () => void;
  addQaExchange: (exchange: Omit<QAExchange, "id" | "createdAt"> & { id?: string }) => void;
  setDisambiguationOptions: (options: string[] | null) => void;
  toggleTraceDrawer: () => void;
  setTraceDrawerOpen: (open: boolean) => void;
  setLatestResolutionTrace: (trace: string[]) => void;
  setAgeBucket: (bucket: AgeBucket) => void;
  setDemoMode: (demoMode: boolean) => void;
  resetAll: () => void;
}

export const useReportStore = create<ReportStoreState>()(
  persist(
    (set) => ({
      sessionId: null,
      reportLabel: null,
      ageBucket: "31-45",
      tests: [],
      unparsedRows: [],
      scannedPages: [],
      briefingSentences: [],
      briefingParagraphs: [],
      associateAlert: null,
      demoMode: false,

      currentSentenceIndex: 0,
      playbackState: "IDLE",

      recordingState: "IDLE",
      failedVoiceAttempts: 0,
      qaHistory: [],
      disambiguationOptions: null,

      traceDrawerOpen: false,
      latestResolutionTrace: [],

      setSession: (data) =>
        set({
          sessionId: data.sessionId,
          reportLabel: data.reportLabel,
          ageBucket: data.ageBucket || "31-45",
          tests: data.tests || [],
          unparsedRows: data.unparsedRows || [],
          scannedPages: data.scannedPages || [],
          briefingSentences: data.briefingSentences,
          briefingParagraphs: data.briefingParagraphs || [],
          associateAlert: data.associateAlert || null,
          currentSentenceIndex: 0,
          playbackState: "IDLE",
          disambiguationOptions: null,
        }),

      setSentenceIndex: (index) => set({ currentSentenceIndex: index }),

      setPlaybackState: (playbackState) => set({ playbackState }),

      updateParagraphClip: (paragraphId, clipId, verified = true) =>
        set((state) => ({
          briefingParagraphs: state.briefingParagraphs.map((p) =>
            p.id === paragraphId ? { ...p, clipId, verified } : p
          ),
        })),

      setRecordingState: (recordingState) => set({ recordingState }),

      incrementFailedAttempts: () =>
        set((state) => ({ failedVoiceAttempts: state.failedVoiceAttempts + 1 })),

      resetFailedAttempts: () => set({ failedVoiceAttempts: 0 }),

      addQaExchange: (exchange) =>
        set((state) => ({
          qaHistory: [
            ...state.qaHistory,
            {
              id: exchange.id || `qa-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              ...exchange,
              createdAt: Date.now(),
            },
          ],
          latestResolutionTrace: exchange.trace,
        })),

      setDisambiguationOptions: (options) =>
        set({ disambiguationOptions: options }),

      toggleTraceDrawer: () =>
        set((state) => ({ traceDrawerOpen: !state.traceDrawerOpen })),

      setTraceDrawerOpen: (open) => set({ traceDrawerOpen: open }),

      setLatestResolutionTrace: (trace) => set({ latestResolutionTrace: trace }),

      setAgeBucket: (ageBucket) => set({ ageBucket }),

      setDemoMode: (demoMode) => set({ demoMode }),

      resetAll: () =>
        set({
          sessionId: null,
          reportLabel: null,
          tests: [],
          unparsedRows: [],
          scannedPages: [],
          briefingSentences: [],
          briefingParagraphs: [],
          associateAlert: null,
          demoMode: false,
          currentSentenceIndex: 0,
          playbackState: "IDLE",
          recordingState: "IDLE",
          failedVoiceAttempts: 0,
          qaHistory: [],
          disambiguationOptions: null,
          traceDrawerOpen: false,
          latestResolutionTrace: [],
        }),
    }),
    {
      name: "reportvoice-client-store",
      partialize: (state) => ({
        ageBucket: state.ageBucket,
        sessionId: state.sessionId,
        reportLabel: state.reportLabel,
        tests: state.tests,
        unparsedRows: state.unparsedRows,
        scannedPages: state.scannedPages,
        briefingSentences: state.briefingSentences,
        briefingParagraphs: state.briefingParagraphs,
        qaHistory: state.qaHistory,
        demoMode: state.demoMode,
      }),
    }
  )
);
