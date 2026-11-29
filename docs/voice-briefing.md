# HearMyReport Voice Briefing Architecture & Engineering Notes

## A. What Exists Now (Baseline Audit)

### 1. Voice & Engine Files
- **Model Configuration:** `src/config/models.ts`
  - `GEMINI_LLM_MODEL`: `process.env.GEMINI_LLM_MODEL || "gemini-3.8-flash"`
  - `GEMINI_STT_MODEL`: `process.env.GEMINI_STT_MODEL || "gemini-3.8-flash"`
  - `GEMINI_TTS_MODEL`: `process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts"`
- **Providers:**
  - `src/lib/providers/gemini-tts.ts` (`GeminiTTSProvider`) — uses `@google/genai` with `httpOptions: { apiVersion: "v1beta" }`, `responseModalities: ["AUDIO"]`, and prebuilt voice `"Aoede"`.
  - `src/lib/providers/gemini-stt.ts` (`GeminiSTTProvider`) — transcribes `audio/webm` or `audio/wav` with `temperature: 0` and structured `responseSchema`, supporting both patient Q&A mode and `verbatimVerify` clinical verification mode.
  - `src/lib/providers/gemini-llm.ts` (`GeminiLLMProvider`) — de-identified clinical explanation generator.
- **Voice Processing & Verification:**
  - `src/lib/voice/normalizer.ts` — expands acronyms, comparators, ranges, and units for TTS pronunciation.
  - `src/lib/voice/number-parser.ts` — converts spoken number words back to digits (`"seven point one"` -> `"7.1"`) for verification.
  - `src/lib/voice/lexicon.ts` — medical phonetic respelling dictionary and winning-respelling cache.
  - `src/lib/voice/wav.ts` — `sanitizePcm16()` + `pcmToWav()` (24 kHz, 16-bit signed mono PCM to RIFF/WAVE).
  - `src/lib/voice/verify.ts` — LRU audio clip cache (`25 MB` global / `5 MB` per session / shared non-PII generic clips), text claim checks (`verifyClaimText`), and TTS -> STT round-trip verification (`verifyAudioRoundTrip`, `verifyBatchSentences`).
- **Briefing Generation & API Routes:**
  - `src/lib/engine/templates.ts` — deterministic clinical templates (`assembleBriefingSentences`).
  - `src/lib/engine/rag-briefing.ts` — LLM briefing script generation with deterministic fallback.
  - `src/lib/engine/sanitizer.ts` — strips markdown syntax before display/TTS.
  - `src/app/api/report/upload/route.ts` — PDF extraction, briefing generation, initial audio verification, session storage, and DB persistence.
  - `src/app/api/qa/route.ts` — voice/text patient Q&A pipeline (STT -> 5-stage `qa-ladder.ts` -> guardrails -> Gemini grounded answer -> sanitize -> TTS/STT round-trip).
  - `src/app/api/tts/replay/route.ts` & `src/app/api/tts/clip/[clipId]/route.ts` — on-demand verification/synthesis and binary WAV clip serving (`audio/wav`, immutable cache header).
- **Client Audio & UI:**
  - `src/lib/voice/audio-controller.ts` (`SharedAudioController`) — non-overlapping playback singleton with monotonic `playbackToken`.
  - `src/lib/voice/qa-client.ts` — client API wrapper for `/api/qa` and Q&A audio playback.
  - `src/components/audio/AudioPlayer.tsx` — persistent bottom dock player.
  - `src/components/qa/InlineQAChat.tsx` — `MediaRecorder` + `webkitSpeechRecognition` live streaming capture and Q&A feed.

### 2. Baseline Flow: Parsed Report to Sound
1. `POST /api/report/upload` parses the uploaded PDF using `DefaultPDFExtractor` (`src/lib/pdf/extract.ts`).
2. `generateRAGBriefing()` produced a flat list of sentence objects (`BriefingSentence[]`).
3. `upload/route.ts` verified only the first 3 sentences synchronously (`verifyBatchSentences(initialBatch, 4, sessionId)`) and spawned an unawaited background promise for `remainingBatch` (`slice(3)`).
4. Each synthesized sentence passed through `normalizeForSpeech()`, `GeminiTTSProvider.synthesize()` (returning raw 24 kHz PCM wrapped by `pcmToWav()`), and `GeminiSTTProvider.transcribe(..., verbatimVerify=true)`.
5. `AudioPlayer.tsx` played each `BriefingSentence` sequentially via `SharedAudioController.playClip()` or `playSpeech()`.

### 3. Why Today's Briefing Fell Back to Template Sentences (Audit Findings)
Auditing `src/lib/engine/rag-briefing.ts`, `src/app/api/report/upload/route.ts`, `src/config/models.ts`, and `docker-compose.yml` identified three distinct causes for template-only briefings:
1. **Optional/Empty Key in Docker & `.env.example`:** Both `.env.example` (`GEMINI_API_KEY=""`) and `docker-compose.yml` (`GEMINI_API_KEY=${GEMINI_API_KEY:-}`) default to an empty string. When `process.env.GEMINI_API_KEY` is unset or blank, `rag-briefing.ts` immediately returns `fallbackBriefing`.
2. **Brittle All-or-Nothing Verification & Unconstrained JSON Parsing in `rag-briefing.ts`:**
   - Even when `GEMINI_API_KEY` is set, the previous `rag-briefing.ts` called `client.models.generateContent` with `responseMimeType: "application/json"` **without** a `responseSchema`, so markdown-wrapped output or unexpected fields caused `JSON.parse` to throw and fall back silently.
   - It then checked every sentence via `verifyClaimText(s.text, matchedTest)` after exact matching `s.testName` against `(t.canonicalName || t.name)`. Any formatting variance (e.g., grouping two tests in one sentence, phrasing `< 148`, or returning a test display name instead of `canonicalName`) caused `if (!verifyRes.valid) return fallbackBriefing;` to discard the **entire** Gemini output and revert to template sentences.
   - Additionally, `GEMINI_LLM_MODEL` defaults to `"gemini-3.8-flash"`; any API 404/permission rejection in the active project falls into the `catch` block and returns `fallbackBriefing`.
3. **Pipelined Verification Drop in `upload/route.ts`:**
   - Because `upload/route.ts` only awaited `initialBatch` (`slice(0, 3)`) before returning HTTP 200, sentences 3+ arrived in the browser Zustand store with `clipId: undefined` and `verified: false`. Even when background verification later succeeded on the server `sessionStore`, the client store was never notified, forcing `AudioPlayer` to fall back to `window.speechSynthesis` for all test-result sentences after index 2.

### 4. Keyed Mode vs. Demo Mode & Browser Speech Fallback
- **Keyed Mode (`GEMINI_API_KEY` present):** Runs Gemini LLM briefing/explanations, Gemini TTS (`Aoede`), and Gemini STT round-trip verification. Verified WAV clips are stored in the server LRU `globalAudioCache` and served from `/api/tts/clip/[clipId]`.
- **Demo Mode (`GEMINI_API_KEY` empty or client `demoMode=true`):** `verifyAudioRoundTrip()` short-circuits with `verified: true, clipId: undefined`, and `SharedAudioController` falls back to `window.speechSynthesis` (`lang = "en-IN"`, `rate = 0.94 * playbackRate`, `pitch = 1.02`, preferring female system voices like Google UK English Female, Samantha, Veena, Karen, Moira, Fiona, Tessa).
- **Q&A Voice Capture:** `InlineQAChat.tsx` runs `MediaRecorder` (`audio/webm` or `audio/mp4`) alongside browser `SpeechRecognition` (`en-IN`, interim results + 1.8 s pause auto-send). On submit, `/api/qa` prefers server `sttProvider.transcribe()` on audio >= 500 bytes and falls back to the client transcript if STT is unconfigured or empty.

### 5. Known Issues (Including Inter-Section Audio Buzz)
1. **Audio buzz / clicks between clips:**
   - Previously, `SharedAudioController` instantiated a fresh `new Audio()` (`HTMLAudioElement`) for every single sentence and tore it down on `stopAll()` (`audio.pause()`, `audio.currentTime = 0`, `audio.src = ""`). Rapidly destroying and reopening media elements per sentence causes hardware audio-stream start/stop transients, decoder clicks, and uneven buffering pauses between sentences.
   - Raw Gemini 24 kHz PCM payloads can also include DC offsets, odd byte lengths, or non-zero boundary amplitudes (partially addressed in `wav.ts` `sanitizePcm16()`, which strips accidental 44-byte RIFF headers, aligns 16-bit samples, subtracts DC offset > 10, and applies an 8 ms raised-cosine fade-in/fade-out on the PCM buffer).
2. **Broken flow due to sentence-level chunking:** Synthesizing one sentence per TTS request stripped natural cross-sentence intonation and created mechanical pauses inside logical thoughts.
3. **Cold latency on later clips:** Background verification in `upload/route.ts` left `clipId` undefined on the client until a replay or manual fetch occurred.

---

## B. What Changed in This Task

1. **Panel-Aware De-identified Facts Packet & Gemini Narrated Paragraphs (`src/lib/engine/rag-briefing.ts`, `src/lib/engine/panel.ts`, `src/lib/pdf/extract.ts`):**
   - Added `inferClinicalPanel()` and attached `panel` to parsed `TestResult` items.
   - Built `buildDeidentifiedFactsPacket()` containing only counts, page count, interim/final status, `notIncludedPages`, and per-test clean facts + grounding `templateSentence` (no names, IDs, dates, raw PDF, or clinical notes).
   - Configured Gemini (`temperature: 0.3`, strict `responseSchema`) with the calm, warm nurse persona to output `paragraphs[{ kind, text, testIds }]` (at most 6 paragraphs, <= 90 words each, grouping related panel results, omitting empty kinds, restricting page numbers strictly to `not_included`).
   - Implemented `verifyNarratedParagraphs()` checking allowed numbers per paragraph, abnormal test coverage (each abnormal test in exactly one paragraph), direction wording (`above`/`higher` vs `below`/`lower`), banned medical/reassurance phrases, and zero markdown. Added 1 verification-error retry and per-kind deterministic fallback (`buildDeterministicBriefingParagraphs`), tagging each paragraph `source: "llm" | "template"` and `verified: boolean`.
2. **Paragraph-Level TTS Verification, Caching & Nurse Style Prompting (`src/lib/providers/gemini-tts.ts`, `src/lib/voice/verify.ts`, `src/lib/voice/normalizer.ts`):**
   - Expanded `normalizeForSpeech()` to convert `/cmm`, `mg/dL`, `fL`, `µIU/mL`, `%`, `< 148`, and `4000 - 10000` cleanly for speech while keeping clinical symbols in display text.
   - Added nurse style instruction (`"Speak like a caring nurse explaining results to a patient: calm, warm, unhurried, clear numbers, short natural pauses."`) formatted via `# DIRECTOR'S NOTES` / `#### TRANSCRIPT` for 2.5 preview TTS models (and kept plain-text safe for 3.8 models / `plainTextOnly` retries).
   - Added `verifyParagraphAudioRoundTrip()` and `verifyBatchParagraphs()` verifying all digits and polarity per paragraph via verbatim STT; on failure, regenerates once with spelled-out units/decimals (`plainTextOnly: true`), and if still failing, falls back to synthesizing and verifying the deterministic paragraph version. Audio cache keys are SHA-256 hashes of normalized `spokenText`.
3. **Web Audio `AudioContext` Playback, 8 ms Fades, 450 ms Silence & `n+1` Prefetching (`src/lib/voice/audio-controller.ts`, `src/components/audio/AudioPlayer.tsx`):**
   - Upgraded `SharedAudioController` to decode and play WAV clips on a single shared `AudioContext` (`AudioBufferSourceNode` + `GainNode`), applying an explicit 8 ms linear envelope fade-in and fade-out per clip in addition to `sanitizePcm16` PCM-level tapering.
   - Added `prefetchClip(url)` and wired `AudioPlayer` to prefetch paragraph `n+1` (even triggering `/api/tts/replay` if `clipId` is not yet populated) while paragraph `n` is playing, with an exact 450 ms inter-paragraph silence (`INTER_PARAGRAPH_GAP_MS = 450`) and zero gaps inside a paragraph.
   - Removed the dock Q&A text/mic input from `AudioPlayer.tsx`; dock now exclusively controls playback, paragraph progress (`"2 / 6"`), and speed.
4. **History Storage & UI (`src/db/schema.ts`, `src/app/api/report/upload/route.ts`, `src/app/api/report/[id]/route.ts`, `src/app/api/history/route.ts`, `src/app/history/page.tsx`):**
   - Added `briefingParagraphs` and `templateSentences` `jsonb` columns on `reportSessions`.
   - Updated the History page to display narrated paragraphs by default with per-paragraph replay and a `"Facts"` toggle to inspect and replay the deterministic template sentences.

---

## C. What Can Be Improved to Sound Like a Real Doctor or Nurse

1. **Persona & Natural Phrasing:**
   - Introduce transitional cadence across panel groups (*"Starting with your blood sugar..."*, *"Turning to your cholesterol panel..."*) rather than repetitive clause templates when falling back deterministically.
   - Group related tests smoothly in prose (e.g., citing shared units once at the end of a clause when safe to verify) so numbers feel conversational rather than read from a ledger.
2. **Pacing, Pauses & Emphasis on Numbers:**
   - Insert short natural phrasing pauses (commas or ellipses where supported by the TTS model) right before critical values and ranges so listeners have cognitive time to register digits.
   - Normalize multi-digit counts (e.g., `7716` vs `7,716` -> `"seven thousand seven hundred sixteen"` when STT verification confirms clean digit round-trip) and slow decimal delivery slightly in instructions for decimal-heavy labs (`100.39`).
3. **Voice Selection:**
   - Benchmark `"Aoede"` against `"Kore"`, `"Leda"`, and `"Sulafat"` on Indian laboratory terminology (`Creatinine`, `Bilirubin`, `HbA1c`, `Eosinophils`, `µIU/mL`) with real Indian-English listeners to maximize warmth, intelligibility, and low phonetic error rates.
4. **Streaming & Time to First Audio (TTFA):**
   - Currently `/api/report/upload` blocks until paragraphs 0 and 1 complete full TTS + STT round-trip before returning the session. Decoupling PDF upload response from TTS generation via Server-Sent Events (SSE) or returning paragraphs immediately while streaming `clipId` readiness would let UI render immediately and begin speaking paragraph 0 faster.
   - Use Gemini Live / streaming PCM audio endpoints so playback begins on first audio chunk rather than buffering an entire 90-word WAV file (~15–25 seconds of audio).
5. **True Sample-Accurate Gapless Scheduling:**
   - While `AudioContext` + 8 ms `GainNode` fades eliminate `HTMLAudioElement` hardware teardown buzz, the 450 ms inter-paragraph silence currently triggers via `source.onended` + `setTimeout(450)`. Pre-decoding paragraph `n+1`'s `AudioBuffer` before `n` ends and calling `nextSource.start(currentEndTime + 0.45)` directly on the `AudioContext` timeline achieves sub-millisecond timing accuracy.
6. **Listening-Test Procedure & Target Metrics:**
   - **Test Corpus:** 3 real multi-page reports (normal report, multi-panel abnormal report, critical alert report) across desktop Chrome, Safari macOS, and mobile Android Chrome in both keyed and demo modes.
   - **Metrics to Track:**
     - *Inter-paragraph gap length:* Target `450 ms ± 20 ms` (0 ms gaps inside paragraphs).
     - *Time to First Audio (TTFA):* Target `< 1.5 s` from clicking Play on paragraph 1 (and `< 150 ms` transition jitter between prefetched paragraphs).
     - *Number & polarity accuracy:* `100%` exact digit retention and zero polarity inversions across STT round-trip checks and human audit.
     - *Artifact check:* Zero audible clicks, pops, or 50/60 Hz boundary buzz across full 6-paragraph playback at `0.75×`, `1×`, and `1.25×` speeds.

---

## D. Risks, Open Questions & What Was Not Verified

1. **Unverified in This Task (No Terminal, Docker, Browser, or Live API Execution):**
   - Per strict working rules for this turn, **no terminal commands (`pnpm test`, `pnpm build`, `tsc`, `drizzle-kit push`, `docker compose up`) or browser/audio tests were executed**.
   - Live Gemini API behavior (`GEMINI_LLM_MODEL="gemini-3.8-flash"`, `GEMINI_TTS_MODEL="gemini-2.5-flash-preview-tts"` with `# DIRECTOR'S NOTES` / `#### TRANSCRIPT`, and `GEMINI_STT_MODEL`) was **not** tested against a live API key in this run.
   - Browser Web Audio `AudioContext` decoding, 8 ms `GainNode` ramp behavior, `450 ms` gap timing, and real-ear absence of inter-clip buzz were **not** audibly tested in a browser.
2. **Key Technical Risks:**
   - **TTS Model Divergence (`2.5` vs `3.8`):** If `GEMINI_TTS_MODEL` is overridden to a `3.8` model, inline prompt directives can be spoken verbatim; `GeminiTTSProvider` guards against `"3.8"` in the model string and `verifyParagraphTranscriptMatch` rejects leaked instruction phrases, falling back to `plainTextOnly: true`, but edge-case directive leaks in other model versions should be tested with a live key.
   - **Model Endpoint Availability (`404 NotFound`):** `src/config/models.ts` defaults to `gemini-3.8-flash` for LLM/STT and `gemini-2.5-flash-preview-tts` for TTS; if a user's Google AI project restricts any of those endpoints, narration/TTS will fail over to deterministic templates / browser `speechSynthesis` until env vars (`GEMINI_LLM_MODEL`, `GEMINI_STT_MODEL`, `GEMINI_TTS_MODEL`) are set to accessible endpoints.
   - **Long Abnormal Lists vs. 90-Word / 6-Paragraph Cap:** If a complex report contains 10+ abnormal results in `above` or `below`, squeezing all test values, units, and ranges into 90 words can cause Gemini to drop a test ID or exceed 90 words, triggering fallback to deterministic `buildDeterministicBriefingParagraphs`.
   - **Database Migration Required:** `src/db/schema.ts` adds `briefingParagraphs` and `templateSentences` (`jsonb`) to `reportSessions`. Running `pnpm db:push` (or `drizzle-kit push`) is required before persisting sessions to PostgreSQL.
