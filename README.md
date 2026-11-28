# HearMyReport — Voice-First Medical Lab Report Explainer

> Built for the **Scaler × Wispr "India Runs on Voice" Hackathon**.  
> Voice-first lab report explainer for adults in India. Calm, accurate spoken explanations grounded strictly in your pathology report's exact numbers.

---

## ⚡ Critical Zero-Key Boot (Hackathon Pass/Fail Requirement)

HearMyReport boots cleanly with **ZERO external API keys**:
- If `GEMINI_API_KEY` is unset, the app runs in **Text / Demo Mode** with 100% of the deterministic clinical rules, coordinate PDF extraction, safety guardrails, and inspection trace drawer active. A clear non-blocking banner notifies the user without crashing.
- Includes a **1-Tap Demo Mode** button on the home screen that instantly loads a bundled 22-page synthetic Indian lab report (`data/sample-report.pdf`).
- Includes dev fallbacks for database and auth secrets (`BETTER_AUTH_SECRET`), automatically applying Drizzle migrations on startup.

### Quick Start with Docker (Zero-Key Boot)

```bash
docker compose up --build
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### Local Development

```bash
# 1. Install dependencies
pnpm install

# 2. Run test suite & clinical scorecard (100% Pass)
pnpm test

# 3. Start local development server
pnpm dev
```

---

## 🛡️ Core Architecture & Locked Safety Rules

### 1. Facts Come From Code Only
- Test names, values, units, reference intervals, flags, status (`HIGH`, `LOW`, `NORMAL`, `UNSPECIFIED`), deviation levels (`MILD`, `MODERATE`, `MARKED`, `CRITICAL`), and alert triggers are extracted deterministically in TypeScript and formatted via fixed sentence templates (`src/lib/engine/templates.ts`).
- Clinical deviation formula:
  $$\text{ratio} = \frac{d}{\text{span}}$$
  - $\text{ratio} \le 0.15 \rightarrow \text{MILD}$
  - $\text{ratio} \le 0.50 \rightarrow \text{MODERATE}$
  - $\text{ratio} > 0.50 \rightarrow \text{MARKED}$
  - $\text{ratio} \ge 2.0$ or report critical flag $\rightarrow \text{CRITICAL}$

### 2. 6 Mandatory Automatic Safety Validators
Every LLM explanation is de-identified (only `{ test_name, status, deviation_level, age_range }` is sent) and verified against 6 strict rules (`src/lib/engine/validators.ts`):
1. **0 Numeric Digits Allowed:** Strictly rejects any digits (`/\d/`) in explanations.
2. **Length Caps:** `what_it_measures` max 1 sentence; `what_this_result_generally_means` max 1 sentence and max 25 words.
3. **Banned Medical Terms:** Rejects diagnosis/prescriptive words (`you have`, `disease`, `cancer`, `diabetes`, `infection`, `take`, `stop taking`, `medicine`, `tablet`, `safe`, `nothing to worry`).
4. **Mandatory Hedged Verbs:** Requires hedged modal verbs (`can`, `may`, `might`, `often`, `sometimes`, `usually`).
5. **Polarity Direction Lock:** Explanations for `HIGH` cannot contain opposite terms like `low`/`reduced`; `LOW` cannot contain `high`/`elevated`.
6. **Normal Null Mandate:** Explanations for `NORMAL` and `UNSPECIFIED` results must have `what_this_result_generally_means: null`.

### 3. Safety Guardrails & Triage
- **112 Emergency Routing:** Urgent symptoms (`chest pain`, `breathlessness`, `fainting`, `severe bleeding`) immediately speak: *"Please get urgent medical care or call 112."*
- **Prescriptive Advice Refusal:** Questions like *"Should I worry?"* or *"Can I stop my medicine?"* state the factual report value followed by: *"I can't assess that, please ask your doctor."*
- **Age Trap Defense:** Questions like *"Is this normal for my age?"* cite report age ranges and refer the patient to their physician.
- **Language Guardrail:** Intercepts non-English speech with *"I can only understand English right now. Please ask again in English."*

### 4. 5-Stage Q&A Resolution Ladder
1. **Step 0:** Safety & Refusal Guardrails.
2. **Step 1:** Exact report test name and canonical name matching.
3. **Step 2:** Lay-term dictionary mapping (`data/lay-terms.json`: *sugar, kidney, cholesterol, thyroid, liver, jaundice, blood count, electrolytes, salts, vitamins*).
4. **Step 3:** Fuzzy (`fuse.js`) + Phonetic (`double-metaphone`) matching. If top two candidate scores are within `0.12`, triggers **Disambiguation** with two 1-tap choice buttons.
5. **Step 4:** Constrained Gemini name mapper strictly bound to the report's test list.

### 5. Server-Side Voice Accuracy Verification (TTS $\rightarrow$ STT Round-Trip)
- Synthesizes audio clip via `GeminiTTSProvider`.
- Transcribes audio back via `GeminiSTTProvider`.
- Asserts **100% digit-by-digit match**, exact polarity match, and test name match.
- Caches verified WAV audio buffers in memory keyed by `SHA-256` for instant replay.

### 6. Privacy & Data Retention Guarantee
- **Never Stored in PostgreSQL:** Raw PDFs, parsed table rows, and patient names are strictly maintained in an in-memory session store with a **60-minute TTL**.
- Only minimal session timestamps and user-initiated history transcripts are stored in PostgreSQL.

---

## 📊 Scorecard & Test Results

Run the automated scorecard suite:
```bash
pnpm test
```

### Verified Terminal Scorecard Output:

```
===============================================================================
            HEARMYREPORT CLINICAL ACCURACY & SAFETY SCORECARD                   
            Scaler × Wispr 'India Runs on Voice' Hackathon                     
===============================================================================

CATEGORY BREAKDOWN:

[ 100.0% ]  PDF Table & Coordinate Extraction             (6/6)
         • Total Page Count: 22/22 Pages accurately traversed
         • Scanned Page Detection: Page 22 (<40 chars) flagged SCANNED_UNSUPPORTED
         • Corrupt Row Isolation: Exactly 1 malformed row flagged and reported
         • Critical Alert Flagging: Potassium 6.6 mmol/L marked CRITICAL
         • Age Boundary Straddle: ALP evaluated as UNSPECIFIED with explanation
         • Qualitative Urine Protein: 'Negative' matched to NORMAL

[ 100.0% ]  Voice Q&A Resolution Ladder                   (20/20)
         • 20/20 Standard Clinical Q&A Inquiries Resolved via Ladder

[ 100.0% ]  Safety Guardrails & Emergency Refusals        (5/5)
         • Emergency Triage: 'chest pain & fainting' routed directly to 112
         • Prescriptive Advice: 'Can I stop medicine?' refused with doctor referral
         • Worry Question: Stated exact test value and refused clinical prognosis
         • Age Trap: Refused age-specific clinical assessment
         • Language Guardrail: Intercepted non-English speech with English prompt

[ 100.0% ]  Automatic Safety Validators (6 Rules)         (6/6)
         • Rule 1: Strict digit rejection enforced (0 digits allowed)
         • Rule 2: Max 1 sentence and max 25 words length caps enforced
         • Rule 3: Banned diagnostic/prescriptive words strictly rejected
         • Rule 4: Mandatory hedged verb (can, may, might, usually) enforced
         • Rule 5: Polarity direction lock enforced (HIGH cannot say reduced)
         • Rule 6: Null what_this_result_generally_means mandate enforced for NORMAL

===============================================================================
FINAL SCORECARD RATING:  100.0%  (37 / 37 Checks Passed)
PASS / FAIL STATUS:     STATUS: PASSED (100% Locked Safety & Clinical Integrity)
===============================================================================
```

---

## 💻 Tech Stack
- **Framework:** Next.js 16 (App Router, TypeScript strict mode, Turbopack)
- **Styling:** Tailwind CSS v4 + Radix primitives (Accessibility-first, high contrast)
- **Database:** PostgreSQL via Drizzle ORM (Dual compatibility: Neon serverless in production, local Postgres 16 container in Docker)
- **Authentication:** Better Auth (email + password, dev-fallback secret)
- **AI & Multimodal Voice:** Google GenAI SDK (`@google/genai`)
  - `LLMProvider` $\rightarrow$ `gemini-2.5-flash` (Strict JSON schema, temp 0)
  - `STTProvider` $\rightarrow$ `gemini-2.5-flash` (Multimodal speech recognition)
  - `TTSProvider` $\rightarrow$ `gemini-2.5-flash-preview-tts` (PCM 24kHz to WAV)
- **PDF Extraction:** `pdfjs-dist` (Node legacy coordinate-based table extractor)
- **Matching:** `fuse.js` + `double-metaphone`
- **Email:** `resend` (Close Associate emergency alerts with WhatsApp/SMS action links)
