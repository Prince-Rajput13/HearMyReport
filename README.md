# HearMyReport

**Voice-first clinical lab report explainer built on deterministic PDF parsing, closed-loop Gemini TTS-STT audio verification, and strict clinical guardrails.**

Built for the **Scaler x Wispr "India Runs on Voice" Hackathon**.

- **Live Deployed App:** `[Insert Live App URL]`
- **3-Minute Demo Video:** `[Insert 3-Minute Demo Video URL]`
- **Pitch Deck:** [HearMyReport-Pitch-Deck.pdf](./HearMyReport-Pitch-Deck.pdf)

---

## Overview

Patients and caregivers across India routinely receive 15-to-25-page diagnostic pathology PDFs directly on WhatsApp filled with clinical abbreviations, quirky font encodings, multi-band reference intervals, and confusing high/low flags. Generic chatbots are unsafe here: they fabricate numbers, invert high/low interpretations, and offer ungrounded medical advice.

HearMyReport separates deterministic clinical extraction from language narration:

1. **Zero-guess extraction:** Reads digital PDF text layers cleanly using `pdfjs-dist` coordinate parsing, surfaces unparseable rows transparently, and refuses image-only scanned PDFs rather than hallucinating values.
2. **Calm voice briefings:** Streams nurse-paced, panel-grouped briefings through a gapless Web Audio pipeline (or browser `speechSynthesis` in Demo Mode).
3. **Closed-loop speech verification:** Every generated audio clip is transcribed back via STT and checked for exact spoken digits and biomarker names before reaching the patient.
4. **Hard clinical boundaries:** 6 programmatic output validators, a 5-stage Q&A resolution ladder, and escalate-only `112` emergency triage keep explanations strictly informational.

---

## End-to-End User Flow

1. **Sign In or Enter Demo Mode (`/login`):** Create an account via Better Auth or continue directly in Demo Mode (works out of the box with zero API keys).
2. **Upload Report or Run Sample (`/report`):** Upload an original digital lab PDF (`<= 10 MB`, `<= 60` pages) or load the bundled 22-page synthetic Indian lab report (`data/sample-report.pdf`).
3. **Review Prioritized Results (`/report`):** Results are grouped cleanly into **Outside range** (Critical / High / Low), **Within range**, **No range printed**, and **Not included in this briefing**, with a sticky **Top 5 to know** sidebar and normalized visual range bars.
4. **Listen & Interrogate by Voice:** Play the gapless briefing from the persistent bottom audio dock (`Play/Pause`, `Prev/Next`, `1x` speed, inline voice or text Q&A), tap any biomarker name for lay definitions (`data/test-glossary.json`), or review auto-generated questions for your doctor.
5. **Summary, Encrypted History & Safety Settings:** Explore point-wise plain-sentence takeaways and filterable tables on `/summary`, replay transcripts/Q&A audio or download/delete original per-user PDFs on `/history`, and configure age brackets or verified Close Associate alerts on `/settings`.

---

## Architecture & Clinical Safety Design

```text
  Digital PDF (<= 10 MB, <= 60 pages, 15s timeout)
       |
       v
  [1. Deterministic PDF Parser - src/lib/pdf/extract.ts]
       |  - Remaps Microsoft Print-to-PDF Private Use Area (U+F020..U+F0FF)
       |  - Normalizes Greek Eta / H / L flags & comparators (< 150, > 40)
       |  - Evaluates TWO_SIDED, LESS_THAN, GREATER_THAN, AGE_BANDED, QUALITATIVE ranges
       |  - Computes CRITICAL vs heuristic MILD (<= 0.15) / MODERATE (<= 0.50) / MARKED (> 0.50)
       v
  [2. De-Identified Facts Packet - src/lib/engine/rag-briefing.ts]
       |  - Strips patient/doctor PII before LLM prompt construction
       |  - Generates panel-grouped narration (Gemini LLM or deterministic templates fallback)
       v
  [3. Safety Guardrails & 6 Validators - guardrails.ts / validators.ts]
       |  - 6 rules: no disallowed digits, 1-sentence/25-word cap, banned diagnostic/Rx words,
       |    hedged verbs required, strict HIGH/LOW direction lock, null elaboration for NORMAL
       |  - 5-stage Q&A ladder: Guardrails (112) -> Exact Match -> Lay Terms -> Fuse.js +
       |    Double-Metaphone (<= 0.12 disambiguation) -> Constrained Gemini Mapper -> Fallback
       v
  [4. Closed-Loop Audio Verifier - src/lib/voice/verify.ts]
       |  - Gemini TTS (WAV, Aoede) -> Gemini STT transcript check on numbers & medical terms
       |  - Retries via digit-by-digit expansion or phonetic lexicon respellings
       |  - Falls back to "Audio unverified — read on screen" on double failure
       v
  [5. Client Playback & Encrypted Storage]
          - Web Audio gapless scheduler (8 ms clip fades, 450 ms pauses, 25 MB LRU cache)
          - Browser speechSynthesis fallback when GEMINI_API_KEY is unset
          - Postgres + Drizzle ORM, Better Auth, AES-256-GCM encrypted fields & user PDF vault
          - Opt-in verified critical alerts via Resend email (max 3/hr) + WhatsApp/SMS links
```

### Clinical Safety Invariants

- **Strict medical scope:** Explanations describe what a biomarker measures and may generally mean; diagnostic labels and treatment/dosage directives are blocked regex-side and prompt-side (`BANNED_MEDICAL_WORDS_REGEX`).
- **Escalate-only 112 triage:** Emergency phrases (such as chest pain, severe bleeding, shortness of breath, fainting) trigger `"Please get urgent medical care or call 112."` deterministically. When configured, a `temperature: 0` Gemini safety classifier can escalate borderline queries to `112` but can never downgrade deterministic blocks.
- **No silent OCR guessing:** Image-only or scanned pages return explicit notifications (`HTTP 422` when fully scanned) rather than running unverified visual guesses on lab numbers.
- **Account isolation & deletion:** Report sessions, raw PDFs (`reportSessions.pdfBase64`), encrypted Q&A entries, and associate contacts are isolated per `userId` and permanently removable via `DELETE /api/report/[id]`.

---

## Voice & AI Stack

HearMyReport uses Google Gemini (`@google/genai`) configured centrally in `src/config/models.ts`, wrapped behind clean TypeScript service interfaces in `src/lib/providers/types.ts`:

| Capability | Default Model / Engine | Adapter Interface | Fallback Behavior (Zero-Key) |
| :--- | :--- | :--- | :--- |
| Narration & Q&A Mapping | `gemini-3.5-flash-lite` | `LLMProvider` | Deterministic clinical templates (`src/lib/engine/templates.ts`) |
| Speech-to-Text & Audit | `gemini-3.5-flash-lite` | `STTProvider` | Deterministic Q&A ladder Steps 0-3 (`qa-ladder.ts`) |
| Text-to-Speech | `gemini-3.8-flash-lite-tts` (`v1beta`, voice `Aoede`) | `TTSProvider` | Browser `speechSynthesis` (`SharedAudioController`) |
| Critical Associate Email | Resend (`resend`) | `EmailProvider` | Pre-filled `wa.me` WhatsApp & `sms:` links |

Supported TTS voice overrides via `GEMINI_TTS_VOICE`: `Aoede` (default), `Leda`, `Sulafat`, `Kore`.

---

## Zero-Key Docker Quick Start

Run the entire stack—PostgreSQL, automatic schema push (`drizzle-kit push`), `demo-user` seed, and the Next.js production server—with **no `.env` file or API keys required**:

```bash
git clone <repository-url>
cd HearMyReport
docker compose up --build
```

Then open **`http://localhost:3000`** in your browser.

When `GEMINI_API_KEY` is omitted, the navbar automatically displays a non-blocking **Demo mode** indicator, sample reports parse deterministically, and audio briefings play cleanly via browser speech synthesis.

To run with live Gemini narration, STT/TTS verification, and Resend critical alerts, export keys in your shell before starting Compose:

```bash
GEMINI_API_KEY=your-key docker compose up --build
```

---

## Local Development & Testing

### Prerequisites

- Node.js 22+ and `pnpm` (`packageManager: pnpm@12.16.1`)
- PostgreSQL 16 (or run `docker compose up db -d`)

### Setup

```bash
pnpm install
cp .env.example .env   # Optional: update database URL or API keys
pnpm db:push           # Push Drizzle schema to PostgreSQL
pnpm db:seed           # Seed default demo-user record
pnpm dev               # Start Next.js development server on http://localhost:3000
```

### Verification Suites

Run all automated clinical, adversarial, parser, sanitizer, and accuracy scorecard checks:

```bash
pnpm test
```

`pnpm test` executes the following suites sequentially:

| Script | Coverage |
| :--- | :--- |
| `tests/accuracy.test.ts` | Q&A resolution ladder accuracy across exact, lay-term, fuzzy, and missing queries |
| `tests/adversarial.test.ts` | 112 triage, advice/age-trap refusals, prompt-injection defense, and 6 validator rules |
| `tests/verifier-mutation.test.ts` | TTS-STT numeric/biomarker mutation detection, lexicon respellings, and audio LRU cache limits |
| `tests/indian-pdf-formats.test.ts` | Indian lab flags (Greek Eta, `H`, `L`), comparators, multi-band ranges, and method row filtering |
| `tests/sanitizer.test.ts` | Markdown/bullet stripping and unit formatting for clean narration |
| `scripts/run-accuracy-scorecard.ts` | End-to-end scorecard running against `data/sample-report.pdf` |

Additional developer build and lint commands:

```bash
pnpm build
pnpm lint
```

---

## Environment Variables

Every variable below is optional for local zero-key Demo Mode boot in Docker. See `.env.example` for template values.

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | No (Docker/Local) | `postgres://postgres:postgres@localhost:5432/reportvoice` | PostgreSQL or Neon connection string (`@db:5432/reportvoice` in Compose) |
| `POSTGRES_USER` | No | `postgres` | Postgres container superuser name |
| `POSTGRES_PASSWORD` | No | `postgres` | Postgres container password |
| `POSTGRES_DB` | No | `reportvoice` | Postgres database name |
| `BETTER_AUTH_SECRET` | Strict prod only | Fallback string in dev/Docker | Session signing secret (minimum 16 chars when `REQUIRE_STRICT_SECRETS=true` or `VERCEL_ENV=production`) |
| `BETTER_AUTH_URL` | No | `http://localhost:3000` | Server base URL for Better Auth |
| `NEXT_PUBLIC_APP_URL` | No | `http://localhost:3000` | Client-side base URL |
| `ENCRYPTION_KEY` | No | Falls back to `BETTER_AUTH_SECRET` | Optional dedicated key for AES-256-GCM field encryption |
| `REQUIRE_STRICT_SECRETS` | No | Unset (`false`) | Set `true` in production deployments to enforce custom `BETTER_AUTH_SECRET` |
| `GEMINI_API_KEY` | No | Empty (Demo Mode) | Google Gemini API key enabling LLM narration, STT Q&A, TTS synthesis, and audio audit |
| `GEMINI_LLM_MODEL` | No | `gemini-3.5-flash-lite` | Override Gemini model used for narration, Q&A mapping, and safety net |
| `GEMINI_STT_MODEL` | No | `gemini-3.5-flash-lite` | Override Gemini model used for voice transcription and TTS audio audit |
| `GEMINI_TTS_MODEL` | No | `gemini-3.8-flash-lite-tts` | Override Gemini model used for `v1beta` TTS speech generation |
| `GEMINI_TTS_VOICE` | No | `Aoede` | Voice preset (`Aoede`, `Leda`, `Sulafat`, or `Kore`) |
| `RESEND_API_KEY` | No | Empty (WA/SMS links only) | Resend API key for verified Close Associate critical alert emails |
| `RESEND_FROM_EMAIL` | No | `onboarding@resend.dev` | Verified sender address for Resend alerts |

---

## Project Structure & Tech Stack

```text
HearMyReport/
├── data/                        # Synthetic 22-page sample PDF, lay-term dictionary & test glossary
├── scripts/                     # Seed script, accuracy scorecard, PDF & audio diagnostic helpers
├── src/
│   ├── app/                     # Next.js App Router pages (/login, /onboarding, /report, /summary, /history, /settings) & API routes
│   ├── components/              # Calm clinical UI components, audio dock, sidebar, range bars & dialogs
│   ├── config/                  # Clinical deviation/critical rules and centralized Gemini model config
│   ├── db/                      # Drizzle schema (user, session, reportSessions, historyItems, associates) & demo-user seed
│   ├── lib/
│   │   ├── alerts/              # Consent/rate-limited Resend + WhatsApp/SMS urgent notifications
│   │   ├── engine/              # Briefing generator, 5-stage Q&A ladder, guardrails, 6 validators, sanitizer & templates
│   │   ├── pdf/                 # Coordinate-based pdfjs-dist extractor, Indian range parser & header/footer patterns
│   │   ├── providers/           # LLMProvider, STTProvider, TTSProvider, EmailProvider + Gemini/Resend adapters
│   │   └── voice/               # Web Audio controller, TTS->STT verifier, lexicon & number normalizers
│   ├── store/                   # Zustand client report & audio playback state
│   └── types/                   # Core clinical, range, briefing & session TypeScript domain types
├── tests/                       # Accuracy, adversarial, verifier-mutation, Indian PDF & sanitizer test suites
├── Dockerfile                   # Multi-stage Node 22 Alpine image running auto db:push, db:seed & next start
├── docker-compose.yml           # Single-command Postgres + HearMyReport Compose setup
└── HearMyReport-Pitch-Deck.pdf  # Submission overview and architecture pitch deck
```

### Core Stack

- **Framework:** Next.js `16.4.6` (App Router), React `19.3.0`, TypeScript 5, Tailwind CSS v4
- **AI & Speech:** Google Gemini via `@google/genai` (`^3.6.1`)
- **Database & Auth:** PostgreSQL 16 / Neon (`@neondatabase/serverless`), Drizzle ORM (`^0.45.4`), Better Auth (`^1.7.28`)
- **Parsing & Search:** `pdfjs-dist` (`^6.5.438`), `Fuse.js` (`^7.5.0`), `double-metaphone` (`^2.0.1`), `zod` (`^4.6.7`)
- **State & Notifications:** Zustand (`^5.1.0`), `lucide-react`, Resend (`^6.40.0`)

---

## Disclaimer

HearMyReport explains what your laboratory report states using extracted numbers, printed reference intervals, and general educational definitions. **It is not a doctor and does not diagnose, prescribe, or replace qualified medical consultation.** If you experience acute emergency symptoms, call **112** or seek immediate urgent medical care.
