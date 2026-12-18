# TRINETRA (formerly MockPanel): project guide for coding agents

> **Read this first, then do the task you were given.** This file is the single source of truth for what TRINETRA is,
> what the owner has decided, how the code fits together, and what is left to do.
> **Keep it current:** when you change behaviour, a decision, a file's role, an env var, or finish/add a task,
> update the matching section and add a line to the [Change log](#11-change-log) in the same piece of work.

Last updated: 2026-12-05

---

## 1. What we are building

**TRINETRA** (renamed from MockPanel on 2026-12-05) is a placement-prep platform for **graduates of every stream** in India (engineering, business, commerce, arts, science):
sign in, build a profile from a resume PDF (text or scanned), take a **two-stage adaptive diagnostic**
(stage 1 general aptitude + situational judgement for everyone; stage 2 a domain assessment routed by target role),
then talk to **Emma**, an AI interviewer, for about 15 minutes. The diagnostic and past interviews set the interview's difficulty
(Foundation / Standard / Stretch), and Emma's background follows the student's track.
Emma asks questions built from *that student's* projects, skills and scores, follows up on what they say, and at the end the
student gets a report: scores, what they said word for word (fillers, restarts), what was missing, and a model answer.

- Owner: a solo founder (budget ~₹1 lakh, ~3 months). Users: tier-2/3 college graduates of all streams; later the college placement officer (TPO).
- Status: local prototype with **Supabase** (auth, Postgres + RLS, private resume storage). Not deployed.
  Supabase is connected (project URL + keys in `web/.env.local`, migration 1 run). **Migration 2 (`20261205010000_multistream.sql`) must be run** before the app pages work.
- Full architecture (schema, RLS, PDF pipeline, aptitude engine, pages, API): **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## 2. Owner's decisions (do not change without asking)

| Area | Decision |
|---|---|
| Language | **Indian English only.** No Telugu/Hindi. Judge clarity and content, never accent; Indian phrasing ("I am having two projects") is not penalised. |
| Interview shape | **No fixed HR / technical / company rounds.** Every interview is generated from the student's profile, projects and scores. |
| Feel | Must **not sound or feel like AI**. Warm, human, soft-spoken. Must **remember** (within the interview and across past interviews) and ask **only relevant questions**: nothing out of context, never a technology the student did not mention. |
| Follow-ups | Before a follow-up, briefly recap what the student said ("Oh okay, so you handled the login part…"), then ask. |
| Answer length | **Never cap answer length or time.** Let students talk. |
| Turn taking | **No "I'm done" button.** End of answer is detected from silence. If the student was cut off, they just keep talking (or tap **"I wasn't finished"**): the reply is taken back and the answer continues. |
| Interviewer | Name **Emma** (a foreign name was requested; was "Ravi"). Voice: female, soft. **One voice system-wide: Sarvam `simran_en_therapist`, pace 1.1.** Students cannot pick a voice (the `/voices` picker was removed on request). |
| Streams | **All graduates**, not only engineers. Stage 2 tracks: software, core engineering, business, finance, people & communication. |
| Coding | **Code editor in the voice interview** (owner asked 2026-12-06: "add a coding compiler for the interview in case of any coding based questions", reversing the earlier "no coding"). Software track, or skills that name a language, gets one short coding question; the student writes, runs and submits code in the interview, and Emma reviews it. No separate coding test or leaderboard; stages 1-2 stay MCQ. Free runners only (see code map). |
| Diagnostic weights | **45% general + 35% domain + 20% game round** (owner, 2026-12-18). Students who have not played the game round keep 55% general + 45% domain. |
| Diagnostic timing | **Strict timer** (owner's brief, 2026-12-06): stage 1 = 25 min, stage 2 = 12 min, hard stop enforced by the server; the clock keeps running when the tab is closed; answers autosave and the stage can be resumed; questions not reached count as unanswered. (The voice interview is still never time-capped.) |
| Questions | **Zero-repeat**: a student is never shown a question they have already seen, until a section's bank is used up. |
| Admin | Hidden ops console at `ADMIN_CONSOLE_PATH` (default `/ops/console-x9`), admins only (JWT `app_metadata.user_role = 'admin'`). Brand positioning: `docs/BRAND.md`. |
| UI | **Light glass** (owner's call: "glass UI, not dark", premium look). Tokens in `app/globals.css`: mist `#EEF2F8` page with coloured light blooms, translucent white `.glass` / `.glass-strong` panels, ink `#161B4A`, lapis `#3340C4` primary, kumkum `#E8483B` for the third stage and live moments only, jade ok, saffron warn. Fonts: Unbounded (display, h1 and wordmark) + Hanken Grotesk (body, tabular numbers). **Logo**: the owner's mark (`Documents/Trinetra/Logo.png`, three hexagonal segments = three eyes) redrawn as SVG in `EyeMark` (`components/ui.tsx`), **in black** as the owner asked; same in `public/icon.svg` and the OG image. Pieces in `components/ui.tsx`. The interview room uses the same light design; orb is **lapis when Emma speaks**, **jade when listening**, violet when thinking. No all-caps eyebrow labels. |
| Accounts | Supabase Auth: email + password; Google button behind `NEXT_PUBLIC_GOOGLE_AUTH=1`. Hosted free Supabase project. |
| Data rules | Students read only their own rows and write only facts about themselves (profile, experiences). Scores, parsed resumes, readiness and interviews are written by the server (admin client after the user check). |
| Vendors | **APIs only for now.** Google (Gemini) wherever possible; Sarvam for the voice. No local/self-hosted models, no training yet (plan parked in `IN_HOUSE_TRAINING_PLAN.md`). |
| Skips | Skipping (or "I don't know") must leave that **whole topic**: no follow-up, and later planned questions on the same ground are dropped. |
| Cost | Target ₹0–500/month while building. **No new paid API or plan without the owner's OK.** Sarvam: Pay-As-You-Go with ~100 credits (TTS v4-flash ₹2 per 1,000 chars ≈ ₹3–5 per interview). |
| Pricing | **Only voice interviews are paid, as one-time payments with no auto-renewal** (owner 2026-12-06, extended 2026-12-18: "add all types, but we need to make atleast 25% profits, consider we spend 15-20% on marketing"). Packs (valid 180 days): Single 1 for ₹59, Starter 3 for ₹99, Placement 5 for ₹149, Season 10 for ₹279 (Single and Season raised 2026-12-18 to keep 25%). Passes (made smaller 2026-12-18 after the cost check): Monthly 10 in 30 days for ₹299, 3-month 20 in 90 days for ₹599. **one free 5-minute taster** per student (3 questions, at most one follow-up, a short report; used only after paid interviews; owner 2026-12-18, replacing 2 free full interviews that cost ≈ ₹24 per sign-up); tests, game round, dream job, plan, resume check and review stay free. Products and cost assumptions in `web/src/lib/pricing.ts`; **`npx tsx scripts/margins.mts` must pass (every product ≥25% profit after ₹12/interview (estimate; replace with the ops console's measured figure), Razorpay 2.36%, 20% marketing, fixed costs, assuming every interview is used)**. Gateway: **Razorpay**; seller: **the owner as an individual**. Metering is off until `PAYMENTS_ENABLED=1`. |
| Privacy | Gemini **free tier is for development only** (Google may use inputs). Switch to a paid/compliant setup before real student data. |

## 3. Rules for agents

- **Secrets:** keys live only in `web/.env.local` (git-ignored). Never print, read back, log, commit or copy them anywhere (including memory or docs). Use variable names only.
- **Next.js 16.5 is newer than your training data.** Before changing Next.js code, read the relevant guide in `web/node_modules/next/dist/docs/` (see `web/AGENTS.md`, which `next dev` regenerates: don't edit it).
- Check work with `npx tsc --noEmit` and `npx eslint src` (run in `web/`). Both must be clean.
- The dev server is launched from `C:\Users\chanu\Projects\.claude\launch.json`, config **`mockpanel`** (port **3107**). Don't start servers with plain shell commands.
- The in-app browser **blocks the microphone**: there the interview falls back to typed answers. Real voice (mic, silence detection, speech recognition) can only be tested by the owner in Chrome at http://localhost:3107.
- Don't install SDKs (e.g. Sarvam's) unless asked: we call REST APIs with `fetch`.
- Not a git repo yet. Don't commit/push unless asked.
- **Supabase:** never use the admin client (`createAdminClient`) without `requireUser()` first, never in client code. New tables need RLS + policies in a new migration file under `supabase/migrations/`. `aptitude_attempts` must be selected with explicit columns (students can't read `state`).
- Aptitude answers and the engine state must never reach the browser before the attempt is complete.
- Free-tier Gemini quotas are small: don't burn calls in loops when testing; Sarvam calls cost real credits (a few paise each).

## 4. How to run

```powershell
cd C:\Users\chanu\Projects\placement-interview-ai\web
npm install
npm run dev -- -p 3107
```

Pages: `/` (landing, static), `/placement-test` (public explainer, static), `/login`, `/dashboard`, `/profile`, `/aptitude`, `/interview`, `/reports`, `/reports/[id]`, `/review`.
SEO files: `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/opengraph-image`.

### Environment (`web/.env.local`, see `.env.local.example`)

| Variable | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Supabase project (anon key also accepted as `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Missing → setup notice. |
| `SUPABASE_SECRET_KEY` | yes | Server-only admin key (or `SUPABASE_SERVICE_ROLE_KEY`) for score/report writes. |
| `NEXT_PUBLIC_GOOGLE_AUTH` | optional | `1` shows "Continue with Google". |
| `NEXT_PUBLIC_SITE_URL` | for production | Real domain for canonical URLs, Open Graph, sitemap, robots. Default `http://localhost:3107`. |
| `GEMINI_API_KEY` | yes (else offline mode) | All AI text: planning, live turns, audio analysis, report, resume parsing. Also backup voice. |
| `SARVAM_API_KEY` | yes for good voice | Emma's voice (Bulbul TTS). Without it, Gemini TTS is used (tiny free quota). |
| `GEMINI_FAST_MODEL`, `GEMINI_PLAN_MODEL`, `GEMINI_MODEL` | optional | Put a model at the front of the fast / plan / smart chain. |
| `TTS_PROVIDER` | optional | `gemini` to prefer Gemini TTS over Sarvam. |
| `SARVAM_TTS_SPEAKER`, `SARVAM_TTS_MODEL`, `SARVAM_TTS_PACE`, `SARVAM_TTS_TEMPERATURE` | optional | Override the one interviewer voice for everyone (default in `lib/voices.ts`). Temperature default 0.2 keeps the voice consistent. |
| `ADMIN_CONSOLE_PATH` | optional | Secret path of the ops console (default `ops/console-x9`; `off` disables it). Change it in production. |
| `PAYMENTS_ENABLED` | optional | `1` = voice interviews need a credit (2 free, then packs/passes). Off by default: everything stays unlimited. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for payments | Razorpay API keys (test keys `rzp_test_…` until KYC is done). Without them, /billing says payments open soon. |
| `RAZORPAY_WEBHOOK_SECRET` | for payments | Secret typed when adding the webhook `https://<site>/api/pay/webhook` (events payment.captured, order.paid, payment.failed, refund.processed). |
| `NEXT_PUBLIC_SELLER_NAME`, `NEXT_PUBLIC_SELLER_ADDRESS`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_SELLER_GSTIN` | before payments | Seller details on the legal pages, contact page and receipts (Razorpay checks them). Placeholders until set. |
| `USD_INR`, `SARVAM_RATE_PER_1000` | optional | Cost meter rates: rupees per dollar (default 93); Sarvam ₹ per 1,000 characters before GST (default 2.00 pay as you go; 1.85 Pro, 1.70 Growth, 1.60 Business). |
| `GEMINI_HEDGE` | optional | `off` = no parallel second model for planning, resume check and review (set it when on a paid Gemini key: hedging can double the bill for slow calls); `none` = also off for live turns. Default on (free tier). |
| `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE`, `GEMINI_TTS_STYLE` | optional | Backup voice (default `gemini-3.8-flash-lite-tts`, voice `Achernar`, female). |

Note: `web/.env.local` still has `GEMINI_MODEL=gemini-2.5-flash`, a retired model. It's harmless (the chain falls back) but can be deleted.

## 5. Tech stack

- Next.js 16.5 (App Router, `src/`, `proxy.ts` instead of middleware), React 19, Tailwind 4, TypeScript.
- **Supabase**: `@supabase/ssr` (cookie sessions, `getClaims()`), `@supabase/supabase-js` (admin client). Postgres with RLS, private Storage bucket `resumes`. Cached reaction clips live in `localStorage`.
- **pdf-parse** 2.x (pdf.js) for the resume text layer; listed in `serverExternalPackages` in `next.config.ts` (must not be bundled).
- **Gemini REST** (`generativelanguage.googleapis.com/v1beta`, header `x-goog-api-key`, JSON output via `responseMimeType`; `responseJsonSchema` when a schema is passed, e.g. resume parsing). A reply that is not valid JSON counts as a failed model and the next model in the chain is tried.
  Models that work on this key (Dec 2026): `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`, `gemini-3.5-flash`, `gemini-3.8-flash` (sometimes 503).
  **`gemini-2.5-*` are retired (404).** Google Cloud TTS (Chirp) does *not* work with this key (needs OAuth).
- **Sarvam TTS**: `POST https://api.sarvam.ai/text-to-speech/stream`, header `api-subscription-key`, body
  `{text, language_code:"en-IN", model:"bulbul:v4-flash"|"bulbul:v3", speaker, pace, temperature, speech_sample_rate:24000, output_audio_codec:"linear16"}`
  → raw PCM s16le 24 kHz mono, first audio in ~0.3–0.5 s. An unknown speaker returns a 400 that lists all valid speakers (free way to get the list).
- Browser: Web Audio (orb levels, progressive PCM playback), MediaRecorder (webm/opus answer recording), Web Speech API `en-IN` (live captions).

## 6. Code map (`web/src`)

| File | Role |
|---|---|
| `app/page.tsx` | Public landing page (static; JSON-LD Organization, WebSite, WebApplication, FAQPage). |
| `app/placement-test/page.tsx` | Public explainer of the diagnostic (static; JSON-LD BreadcrumbList + one Quiz per stage/track). |
| `app/layout.tsx`, `lib/site.ts`, `components/JsonLd.tsx` | Root metadata (metadataBase, title template, OG, Twitter), SEO constants, safe JSON-LD script. |
| `app/sitemap.ts`, `app/robots.ts`, `app/manifest.ts`, `app/opengraph-image.tsx`, `public/icon.svg` | Generated SEO files and the share card. Private pages are noindex via `app/(app)/layout.tsx` metadata and disallowed in robots. |
| `app/login`, `components/LoginForm.tsx`, `app/auth/callback`, `app/auth/signout`, `app/reset-password` | Auth (email/password, Google, reset). |
| `proxy.ts` | Refreshes the Supabase session; redirects signed-out users from app pages to `/login`. |
| `app/(app)/layout.tsx`, `components/AppShell.tsx`, `components/SetupNotice.tsx` | Signed-in shell (sidebar / mobile tabs); setup notice when env is missing. |
| `app/(app)/dashboard` | Home: **Today's step** from the plan, tiles for plan progress, dream job (skill match) and resume score, then readiness ring, performance radar, interview level + trend, focus areas, recent interviews. |
| `app/(app)/profile`, `components/ProfileEditor.tsx` | Resume upload (one multipart POST) → parse → review → apply; profile form with stream, current / highest degree, branch/specialisation, an "Earlier degrees" list (e.g. B.Tech before an MBA) and per-stream suggestions; experiences. |
| `app/(app)/plan`, `components/PlanView.tsx`, `lib/plan.ts` | **My plan**: four stages (Set up → Find where you stand → Close the gaps → Practise interviews) built by rules from the student's data, no AI call. Most steps tick themselves from results; skill and weak-topic steps are ticked by hand (`plan_progress`, `/api/plan/tick`, only `skill:` / `topic:` ids). The first open step is **Today's step** (`TodayCard`, also on the home screen). "Add to calendar" downloads a `.ics` with a daily 30-minute slot for 4 weeks (`/api/plan/calendar?time=HH:MM`, India time, 10-minute alarm): free reminders without WhatsApp/SMS. |
| `app/(app)/plan/setup`, `components/PlanSetup.tsx`, `lib/weekly-plan.ts`, `lib/prep.ts`, `app/api/plan/weekly` | **Weekly plan** from four questions (one screen each): likely interview date (or "not sure" = 6 weeks, max 12 weeks / 180 days), hours per study day and days a week, a 4-level self-rating per concept (dream job must-haves or profile skills, coding for software roles, quant / logical / verbal, explaining projects, speaking), and the round that worries them (+30% priority). Pure rules, no AI: level now = self rating blended 40/60 with any measured score; gap to target × hours per 10 points (skill 2.5 h, coding 2, aptitude 1.5, interview 1) = time needed. Fixed tasks: missing tests and resume fix in week 1, a mock interview every week from week 2, an aptitude retake mid-plan, and a last week of mock interviews, revision and company research only. When time is short, concepts get a priority share (none over 35%, shares under an hour dropped) and the plan says how many hours a day would cover everything and what is not covered. Readiness = weighted average of level ÷ target (capped); forecast adds planned gains, the live figure adds ticked tasks and fresh test scores; pace compares ticked minutes with where they should be by today. Saved in `prep_plans` (one per student); ticks are `wk:<version>:<task>` in `plan_progress`, cleared when the plan is rebuilt. The current week's next task becomes Today's step once set-up is done. |
| `app/(app)/dream-job`, `components/DreamJobView.tsx`, `lib/dream-job.ts`, `app/api/dream-job` (+ `/activate`, `/remove`) | **Dream job**: paste a JD (200–8,000 characters) or upload it as a PDF. One Gemini call reads it (title, company, level, eligibility, must/nice skills, duties, selection rounds, a free way to learn each skill); the reading is about the job only, so the same JD (sha-256 of the normalised text) is reused for 60 days across students, which matters when a whole campus pastes one drive's JD. Rules fallback without AI. The **skill gap is matched by code** against the profile (repeatable, free). One active job per student (unique index), 10 kept, 8 new per day. The active job feeds the plan, the resume check (`dream=1`, JD read on the server) and the interview (`/interview?for=dream` → `planInterview(..., job)`). |
| `app/(app)/aptitude`, `components/AptitudeRunner.tsx` | Diagnostic funnel: stage cards (stage 2 unlocks after stage 1, shows the routed track, percentile), **Resume diagnostic banner** (live time left, locked answers), runner (floating countdown, autosave every 15 s / on change / on tab hide via sendBeacon, case/situation box, per-section progress), results (time-up notice, percentile) + correct answers with explanations, "Continue to stage 2". |
| `app/(app)/aptitude/games`, `components/GameRound.tsx`, `lib/games.ts`, `lib/game-round.ts` (server) | **Game round** of the diagnostic (card on `/aptitude`): two original puzzle games in the genres of game-based aptitude rounds (Capgemini/Cognizant/P&G use Aon's), 5 minutes each, played one after the other. **Digit Lock** (fill an equation's blanks with digits 1-9, each once; any valid answer counts) and **Rule Shift** (pick the wiring card that reorders four symbols; from level 4 a known card sits before or after the gap). Instructions are untimed; Start begins a strict server clock that keeps running if the tab closes. Adaptive levels 1-6. **The server generates every puzzle and checks every answer**; the browser gets one puzzle without its answer (`RoundView`). Net points = levels solved − ⅓ level per miss (random tapping scores 0), answers under 250 ms count as misses, max 120 puzzles per game; game score = `100·(1−0.5^(net/HALF))`, HALF provisional (Digit Lock 32, Rule Shift 100: calibrate from real rounds). Round score = average of the two; results show per-game solved, accuracy, top level and up to 5 missed puzzles with a right answer. Retakes allowed; latest counts. Do not use Aon/Pymetrics game names, layouts or timings. |
| `lib/attempt.ts` (server) | Attempt lifecycle: `isExpired`, `recordAnswer`, `expire` (scores the autosaved pick, fills not-reached), `finish` (scores, readiness, review, percentiles), `markSeen` / `seenQuestions` (zero-repeat). |
| `app/api/aptitude/sync` | Autosave `{attemptId, questionId, choice}` into the separate `draft` column; finishes the stage if the deadline passed. |
| `lib/admin-path.ts`, `lib/admin.ts`, `proxy.ts`, `app/ops-internal`, `components/admin/*`, `app/api/ops/analytics` | Hidden ops console: the proxy rewrites `ADMIN_CONSOLE_PATH` to `/ops-internal` for admins only (404 for everyone else, and for `/ops-internal` itself); layout re-checks; data from `admin_analytics()` (Postgres re-checks `is_admin()`); CSV export with formula-injection guard. |
| `app/(app)/interview`, `components/InterviewRoom.tsx` | Loads profile/past/readiness on the server, runs `Interview`, then opens `/reports/[id]`. |
| `app/(app)/reports`, `app/(app)/reports/[id]` | Interview history and one report. |
| `app/(app)/review`, `components/ReviewView.tsx`, `lib/review.ts`, `app/api/review` | "Your review": honest profile review (1–5 per area), strengths, what to work on with remedies, roles that suit you (fit 0–100), 4-week plan. `buildReview` asks Gemini (smart tier, 15 s hedge, 50 s deadline) and falls back to `ruleReview`. Saved one row per student in `reviews`; `reviewBasis` fingerprints the inputs so the page can say it is out of date. Works without the table (just not cached). |
| `lib/code.ts`, `lib/code-runner.ts`, `lib/code-server.ts`, `app/api/code/run`, `components/CodePanel.tsx` | **Interview code editor.** CodeMirror panel (Python, C++, Java, C, JavaScript) opened by `Interview.tsx` for a `coding` question or the "Write code" button. Python runs **in the browser** (Pyodide from jsDelivr, ~10 MB first time, module Web Worker); JavaScript in a Web Worker; both stopped after 8 s. C, C++, Java go to `/api/code/run` → **Wandbox** (free public service, no key; ~60% of single attempts succeed, 5-40 s, so 3 retries in 45 s, then "runner is busy, submit anyway"). 8 runs/min per student. Submitted code (+ last run result) is saved on the turn (`Turn.code`), sent to the follow-up and report prompts, and shown in the report. A dependable runner needs self-hosted Piston/Judge0 (a server: owner's call). |
| `app/(app)/resume-check`, `components/AtsView.tsx`, `lib/ats-rules.ts`, `lib/ats.ts`, `app/api/ats` | **Resume check (ATS)**: the student picks up to 3 target roles and can paste a job description; checks the saved resume or a PDF uploaded for the check (read in memory, **not stored**). `ats-rules.ts` (no AI, testable): what an ATS can read (scanned, garbled, pages, length), sections and contact, bullets / numbers / action verbs / weak phrases, Indian fresher checks (CGPA, class 10/12 marks, personal details, declaration, generic objective), keyword matching with synonyms and loose phrases. `ats.ts`: one Gemini call (plan tier) for role or JD keywords, bullet rewrites (checked to exist in the resume; no invented numbers), a summary line, **claims to back up** (resume claims that the student's TRINETRA scores and weak topics contradict) and likely interview questions; per-track keyword lists when the AI is down. Score = parse 25% + sections 15% + content 20% + keywords 40% (first target). Nothing is saved. |
| `components/ui.tsx` | Design system pieces (Button, Card, PageHeader, Field, Badge, ScoreRing, Meter, Notice, Logo, **RadarChart** + `readinessAxes`). |
| `components/Interview.tsx` | **The live interview loop** (see §7). Start card, full-screen room (orb, captions card, progress, level), text-mode fallback, Skip, End. |
| `components/Orb.tsx` | Canvas "Jarvis" orb; colour by mode, reacts to audio level. |
| `components/ReportView.tsx` | Report (props `data`, `level`): scores, delivery cards, weak areas, per-question verbatim + model answer, average response time. |
| `lib/llm.ts` (server) | Gemini calls (`generateJson`: tiered fallback chains, cool-downs, **hedged requests** for the fast tier) and TTS (`streamSpeech`: Sarvam first, Gemini backup). Logs `[gemini] tier models -> winner ms`. |
| `lib/engine.ts` (server) | Prompts and logic: `persona(p)` (background follows `p.track`), `planInterview` (with `Tuning` level/focus → `tuningText`), `nextTurn` (follow-up/next/repeat/clarify + drop_topic + notes), `warmupReply` (small talk), `analyzeAnswerAudio` (fillers/restarts), `buildReport`, offline fallbacks. |
| `lib/audio.ts` (client) | `AudioEngine` (output/mic analysers, streaming playback, recording, browser-voice fallback) and `Transcriber` (Web Speech wrapper). |
| `lib/voices.ts` | `DEFAULT_VOICE`: the one interviewer voice (server-side; the browser never sends a voice). |
| `lib/greeting.ts` | `INTERVIEWER = "Emma"`, opening line, `LETS_START`. |
| `lib/types.ts`, `lib/validate.ts`, `lib/metrics.ts` | Shared types, request validation, speaking metrics (wpm, fillers). |
| `lib/supabase/{env,client,server}.ts` | Env check, browser client, server client + `createAdminClient` + `getUser` + `requireUser`. |
| `lib/db.ts` | Table row types, `STREAMS`/`STREAM_LABEL`, `TRACKS`/`TRACK_LABEL`/`TRACK_NOTE`, `Stage`, `LEVEL_LABEL`, `SECTION_LABEL`. |
| `lib/data.ts` (server) | `loadStudent`, `recentInterviews`, `pastMemory`, `toEngineProfile`, `interviewContext`, `profileCompleteness`, `reviewInput`. |
| `lib/resume.ts` (server) | `checkPdf`, `extractPdfText` (pdf-parse), `parseResumePdf` (text → Gemini with a JSON schema; scanned → Gemini vision OCR), `normaliseParsed`. |
| `lib/aptitude.ts` (server) | Two-stage adaptive engine (IRT/EAP, item pick, stage results), `routeTrack` (target role → stream → branch), `diagnosticScore`, `interviewLevel`, `focusAreas`. |
| `data/aptitude.ts`, `data/domain.ts` (server) | **240 items.** Stage 1: quant 30, logical 30, verbal 30, SJT 26. Stage 2: software 26, core 26, business 24, finance 24, people 24. Difficulty 1–5 in every group. |
| `app/api/resume/parse` | Multipart upload (field `file`, ≤ 5 MB): check → store in private bucket with the student's session → parse (see ARCHITECTURE §4). |
| `app/api/aptitude/start`, `app/api/aptitude/answer` | Start/resume a stage (`{stage, restart}`; returns `deadline`, `serverNow`, `locked`, `draft`; past the deadline it finishes the stage); score an answer (late answers within 5 s grace count, then the stage ends), finish → readiness (stage scores, diagnostic, level, focus) + review + percentiles. |
| `app/api/games/start`, `/begin`, `/answer` | Game round: `start` resumes the open round or creates one; `begin {roundId}` starts the next game's clock; `answer {roundId, n, answer}` checks the puzzle on screen and deals the next (no `answer` = just report the screen, used at time-up). Closing the last game scores the round and updates `readiness.games`, `diagnostic` and `interview_level`. |
| `app/api/interview/start` | Plan the interview from the DB profile + readiness level (8 questions, each with a `source`). |
| `app/api/interview/warmup` | Emma's reply to small talk. |
| `app/api/interview/next` | Decide the next line for each answer. |
| `app/api/interview/analyze` | Gemini listens to the recorded answer (webm) → verbatim with fillers/restarts. |
| `app/api/interview/report` | Final scored report; saves to `interviews`, updates `readiness`. |
| `lib/pricing.ts`, `scripts/margins.mts` | Products, free interviews, cost assumptions; the margin check. |
| `lib/ai-cost.ts`, `lib/meter.ts` (server), `components/admin/CostCard.tsx` | Cost meter: every Gemini reply's token counts and every Sarvam request's characters are priced (list prices, GST included) and summed per day, student and feature into `ai_usage_daily` after the response. Each AI route calls `meter(feature, userId)`. The ops console shows total AI spend, **cost per completed interview** (against the price assumption) and free-feature cost per student. |
| `lib/razorpay.ts`, `lib/credits.ts` (server) | Razorpay orders and signature checks (HMAC, timing-safe); interview credits (`balance`, `spendInterview` before an interview, `completeInterview` after its report, idempotent `fulfil`). |
| `app/api/pay/order`, `/verify`, `/webhook` | Create a Razorpay order; confirm a Checkout payment (signature + payment read back from Razorpay) ; webhook on the raw body. Both paths grant once (`fulfil_payment` SQL). A refund revokes that purchase's interviews. |
| `app/pricing`, `app/(app)/billing`, `billing/receipt/[id]` | Public pricing; signed-in plans, balance, Checkout buttons (`components/BuyButton.tsx`) and payment history; printable receipt. |
| `app/about`, `contact`, `terms`, `privacy`, `refunds`, `lib/seller.ts`, `components/PublicShell.tsx` | Pages Razorpay requires, DPDP-aware privacy policy, shared public header/footer. |
| `app/api/account/export`, `/delete`, `components/AccountData.tsx` | Download my data (JSON) and delete my account (typed DELETE; removes resume files and the auth user; payments stay with user_id null). On the profile page. |
| `app/not-found.tsx`, `app/error.tsx` | Friendly 404 and error pages. |
| `app/api/tts` | Streams Emma's voice as PCM, always the one server-side voice. |
| `app/api/log` | Dev only: prints the browser's per-answer `[latency]` line in the server log. |
| `app/api/status` | Provider and models in use. |
| `data/questions.json` | Question bank (used for planning hints and offline mode). |

## 7. How an interview runs

1. **Start:** Emma greets ("Hi Priya, I'm Emma… How are you doing?"). Meanwhile `/start` plans the interview and the short reaction clips ("Hmm, okay", "I see", the nudge) load from cache or TTS.
2. **Small talk:** the student replies; `/warmup` returns a short human reaction plus a real project name from the profile (fixed text around it, so Emma never invents history).
3. **Loop for each answer:**
   - **Listening**: no button. Mic level + new recognition words count as speech; the noise floor is the quietest moment of the first 0.4 s (threshold 0.012-0.03). The turn ends after 1.4 s of silence; 0.9 s when speech recognition has closed the sentence (it heard them finish); 0.5 s after a sign-off ("that's it", "that's all", "I'm done", "thank you"); 2 s under 6 words; 2.6 s if the last word is "and/so/because/um…"; 3 s if recognition has no words yet. After 15 s of silence: "Take your time…". 45 s with no speech ends the turn.
   - **Not finished?** Speech while "thinking" (0.4 s above the threshold), speech in the first 2 s of the reply (0.6 s above a higher bar, 3x threshold or 0.045, against echo; stops her voice), or the "I wasn't finished" button undoes the reply (turn, counters, notes, plan) and keeps listening; the two parts are joined into one answer.
   - **Voice ready early**: when a reply prepared during a pause comes back, its audio is downloaded too (max 2 per answer), so a matching reply plays at once.
   - **Speculation**: when the student pauses (>0.7 s), `/next` is called early with the words so far. If the final text matches closely, that prepared reply is used.
   - **Reply**: `/next` returns `follow_up` (recap + question), `next` (bridge + next planned question), `repeat` or `clarify`, plus notepad updates and `drop_topic`.
   - **Speaking**: the bridge/recap and the question are sent as **one** TTS request (consistent voice). A filler clip plays only if the reply takes >0.7 s.
   - **Skip / "I don't know"**: answered instantly without the model; remaining planned questions on the same topic/source, or sharing 2+ key words, are dropped.
   - **Limits**: at most 1 follow-up per question (2 on the coding question), 4 per interview; a follow-up that is mostly an earlier question (60% of its key words) becomes "next". The model sees every question asked so far.
   - **Continuity**: the bridge picks up one thing the student said, and the next planned question may be reworded to follow on (`next_question`, accepted only if it keeps 40% of the planned question's key words). The planner allows at most 2 questions per project/internship and no two on the same ground.
4. **End:** after the last question (or "End interview"), wait for the audio analyses (max 12 s), then `/report` builds the report, saves it to `interviews`, updates `readiness` (interview average → level) and the browser opens `/reports/<id>`. Weak areas are revisited next time.
5. **Difficulty:** the level (1–3) from `readiness` shapes the plan prompt and how hard follow-ups probe (ARCHITECTURE §6).

## 8. Latency (main open concern)

- Owner reports lag after answering. Breakdown per answer is logged as `[latency] answer N: silence wait …, reply ready +… ms (prepared during pause | asked after answer), voice started +… ms` in the **server log** (via `/api/log`) and the browser console.
- Known costs: the silence wait (0.5-3 s, usually 0.9-1.4 s; the reply and its voice are prepared during it); free-tier Gemini 1–3.5 s (sometimes up to 7 s; hedging fires a second model after 2 s); Sarvam first audio 0.3–0.5 s.
- Ideas not done yet: paid Gemini tier (faster, steadier; needs owner OK); stream the model output and start TTS on the `say` field; move notepad updates to a background call; shorter silence wait if the answer is clearly complete.

## 9. Testing checklist

- `cd web; npx tsc --noEmit; npx eslint src` must be clean; `npx next build` before big changes ship.
- With Supabase connected: sign up → profile (stream, degree; upload a text PDF and a scanned PDF, apply) → stage 1 (20 questions incl. SJT, results, review) → "Continue to stage 2" (8 questions on the routed track) → dashboard radar + diagnostic + level → interview (Emma's background matches the track) → report saved under /reports.
- Test resumes: `C:\Users\chanu\AppData\Local\Temp\claude\s\757627602547\scratchpad\pdf\` held a text B.Com resume and an image-only BA resume (made with headless Edge); recreate them if the scratchpad was cleared.
- SEO: `/` and `/placement-test` must stay static (○ in `next build`); check `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, and validate JSON-LD at validator.schema.org.
- RLS check: in the SQL editor, `set role authenticated; select state from aptitude_attempts;` must fail.
- In the in-app browser (typed mode): Start → small talk → answer → see follow-up with recap → Skip → topic dropped (the counter shrinks) → End interview → report renders.
- API smoke tests with `curl` against `localhost:3107` (`/api/interview/next`, `/warmup`, `/api/tts`), using a sample profile. Don't hammer: free quotas.
- The owner tests real voice in Chrome; then read the `[latency]` lines in the server log.

## 10. Backlog (owner's priorities first)

1. **Cut perceived lag further** (see §8), using the owner's next voice test logs.
2. Verify voice consistency with `simran_en_therapist` (temperature 0.2, one TTS request per turn); tune pace if asked.
3. **Run migration 2** (`supabase/migrations/20261205010000_multistream.sql`) and test the full flow end-to-end (owner signs up; agents must not enter passwords).
4. TPO dashboard (class join code, readiness, weak topics, CSV export). See `SPEC.md` §2.
5. Deployment (Vercel; keep request bodies < 4.5 MB: webm answers are small).
6. Before real students: rotate the Gemini and Sarvam keys (both were pasted in chat), move off the Gemini free tier.
7. Calibrate item difficulty from real responses (the ops console flags items by pass rate and discrimination). Banks: 240 items, 24–30 per group: about 5 fresh stage 1 retakes before reuse. Correct options lean B/C (A 51, B 75, C 70, D 44): rebalance when editing.
7a. **Run migration 4** (`20261206000000_admin_timer_history.sql`) before deploying the strict timer, and grant the owner the admin role (snippet at the bottom of the file).
7b. **Run migration 5** (`20261218000000_game_round.sql`: `game_rounds` table with hidden `state`, `readiness.games`) before deploying the game round; until then its page says it is being set up and the MCQ stages work as before. Next games, in order (see `founder/GAMES.md` §5): Symbol Sudoku (deductive), Dot Memory (grid), Block Slide (motion), Odd Rule Out (inductive). Add game rounds to the ops console (`admin_analytics`) and calibrate HALF once there is data.
7c. Migrations 5 and 6 are run (2026-12-18). **Run migration 7** (`20261220000000_weekly_plan.sql`: `prep_plans`). Later: let an AI call polish each week's task wording if students find the rule text too generic; weekly nudges once reminders are decided. Next for the platform: a global rate limit (Upstash Redis free tier) once traffic spreads across many instances; measure wasted Emma voice prefetches; paid packs and Telegram reminders only after the owner decides (see `founder/PLATFORM.md` §8).
7d. **Payments go-live (owner):** run migration 8 (`20261221000000_payments.sql`) and migration 9 (`20261222000000_ai_usage.sql`, the cost meter); after about 20 real interviews, read the measured cost per interview on the ops console and set `COSTS.perInterview` in `lib/pricing.ts` to it; open a Razorpay account (KYC with PAN and bank, as an individual) and set the test keys and webhook; fill the `NEXT_PUBLIC_SELLER_*` details; move to **Vercel Pro** (Hobby is non-commercial only) and a paid Gemini key (privacy rule); ask a CA about GST (registration needed above ₹20 lakh a year of services; with GST the Single pack falls to 20%); then set `PAYMENTS_ENABLED=1`. Test with Razorpay test cards before switching to live keys. DPDP Rules: consent and rights duties apply from 13 May 2027 (privacy page, data download and account deletion are in place).
8. Interview question bank (`data/questions.json`) is still tech-heavy: offline-mode plans for non-tech tracks are generic. Add business/finance/people bank questions.
9. Later: Sarvam STT instead of browser recognition (₹0.49/min); in-house training (parked).

Docs: `docs/ARCHITECTURE.md` (platform architecture), `SPEC.md` (original MVP spec; its fixed "HR/technical/company rounds" are **superseded** by §2), `ARCHITECTURE_BENCHMARK.md` (vendor research), `IN_HOUSE_TRAINING_PLAN.md` (parked).

## 11. Change log

- 2026-12-18: **Free taster, cheaper free features, new prices** (owner: "add all these" after the cost breakdown; working capital ₹5-7K). With `PAYMENTS_ENABLED=1`, the free interview is a 5-minute taster (`tasterPlan`: opener, a project question, one skill or behavioural question; one follow-up; ≈ ₹3) instead of 2 full interviews; `use_interview_credit` uses paid grants first and returns the grant's source (migration 8 edited before anyone ran it). Honest review and scanned-resume reading moved from Gemini 3.5 Flash to Flash-Lite with low thinking (no feature uses the smart tier now). Single ₹49 → ₹59, Season ₹249 → ₹279: every product ≥25% at ₹12 an interview. Tests, game round, plan and dream job stay free.
- 2026-12-18: **Costs checked and cut, cost meter** (owner: "before pushing, let us see what are our costs", then "fix 1,3,4 and add 5"). Estimate on list prices: an interview cost ≈ ₹14 (Emma's voice ≈ ₹6.6, report on Gemini 3.5 Flash ≈ ₹4.8), not the ₹6 the prices assumed. The interview report now uses Flash-Lite with low thinking (≈ ₹0.8), so an interview is ≈ ₹12. Passes made smaller (Monthly 10, 3-month 20). Sarvam's Business rate (₹1.60) is in the margin check as a second column, not assumed: the plan is ₹1,99,999 a month prepaid. Cost meter added (`lib/meter.ts`, migration 9, ops console card). At ₹12 the Single (₹49) and Season (₹249) packs are at 23%, under the 25% rule: left for the owner to decide. The 2 free interviews (≈ ₹24 per sign-up) are unchanged.
- 2026-12-18: **Payments ready (off by default), legal pages, account rights** (owner: "we will also add paymetns and all so make it ready"; Razorpay, individual seller, ≥25% profit after 15-20% marketing). Products per the pricing decision; `scripts/margins.mts` check. Migration 8 `20261221000000_payments.sql` (`payments`, `credit_grants`, `interview_usage`, SQL `use_interview_credit` and `fulfil_payment`). Razorpay order, verify and webhook routes; interview start uses a credit when `PAYMENTS_ENABLED=1` (a restart within 20 minutes of an unfinished interview reuses it; database problems never block an interview) and answers 402 with a link to Plans; the interview page shows interviews left. New `/pricing`, `/billing` (Plans in the menu), receipts, `/about`, `/contact`, `/terms`, `/privacy`, `/refunds`, shared public header and footer with policy links, sitemap entries, 404 and error pages, Download my data and Delete my account on the profile. Landing copy: free to start (no longer "free while in beta").
- 2026-12-18: **Weekly preparation plan from a questionnaire** (owner: "they should be able to create weekly plans to ace their dream job interview; ask a few questions like the likely interview date and their level of the concepts, then plan their preparation and readiness"). `/plan/setup` asks four questions; `/plan` now shows the countdown, readiness now and forecast, pace, this week's tasks with ticks, readiness by concept and every week, above the milestones. Built by rules (`lib/weekly-plan.ts`), so it is instant and free for any number of students. Simulated: 6 weeks at 2 h/day covers every gap; 3 weeks at 30 min/day focuses on the top two skills and says 4.5 h/day would be needed. Migration `20261220000000_weekly_plan.sql` (`prep_plans`).
- 2026-12-18: **End-to-end platform: dream job, resume fix list, plan, new home and navigation, limits for 100+ students** (owner: "it should look like an end to end platform … upload their dream JD and get interviewed or prepared for that role … resume changes teller"; research in `founder/PLATFORM.md`). New `/dream-job` (JD paste or PDF → one AI reading, reused for the same JD → code-matched skill gap, free ways to learn each missing skill, where they stand for the job, mock interview and resume check for that job). Resume check: an ordered **"Your resume, fixed in order"** list built from the check itself (never invents experience), a "Check against my dream job" option, and the latest result is saved (`resume_checks`, without the resume's plain text) and shown on return. Interview planner takes the dream job (`/interview?for=dream`): questions on its must-have skills and duties. New `/plan` with Today's step, progress and a calendar reminder; home screen leads with Today's step, plan, dream job and resume tiles. Navigation grouped (Home, My plan, Dream job / Prepare / Your results); phones get 4 tabs + More. Scale: per-student limits on the paid routes (`lib/limit.ts`: resume check 6/10 min, interview start 8/h, turns 40/min, report 8/h, review 6/h, dream job 4/min; per server instance, not global), a clear message when an interview cannot start because of a limit, `GEMINI_HEDGE=off` for paid keys, and the new pages added to the proxy and robots lists (`/review` and `/resume-check` were missing too). Migration `20261219000000_dream_job_plan.sql` (run after migration 5); until it runs, the new pages say they are being set up and nothing else breaks.
- 2026-12-18: **Game round in the diagnostic** (owner: "they are not for practice, add them to the aptitude tests"; chose own scored round, 20% weight). Digit Lock + Rule Shift, 5 min each, on `/aptitude/games` with a card on `/aptitude`. Server-generated, server-checked puzzles (`lib/game-round.ts`, `/api/games/start|begin|answer`), strict per-game clock, anti-guessing scoring, results with missed puzzles. **Diagnostic = 45% general + 35% domain + 20% game round** (unchanged 55/45 until a round is played; the round alone sets no diagnostic). Readiness radar gains a Games axis; the AI review sees the game score. Migration `20261218000000_game_round.sql`. Simulated: random fast tapping scores 0, every puzzle solvable with exactly one right card, stale and too-fast answers rejected.
- 2026-12-18: **Option order shuffled per attempt** (`optionOrder`, `toBank`, `toShown` in `lib/aptitude.ts`). The bank's correct answer was B 75, C 70, A 52, D 44 times, so always guessing B beat chance. Each new attempt gets a seed (`state.shuffle`); options are shown in a seeded order, the answer and autosave routes turn the shown position back into the bank index, and resume turns the saved draft back into the shown position. Responses, drafts, item analysis and the review stay in bank order. Fixed-sequence options (Only I / Only II / Both / Neither, data sufficiency) keep their order. Attempts started before this have no seed and keep bank order. Simulated 2,000 attempts: correct answer at A/B/C/D 25.1 / 25.5 / 24.8 / 24.6%, 0 mapping errors.
- 2026-12-06: **Shorter wait after answers** (owner: it waited too long and felt like it wanted "I'm done"). Ends on a closed sentence (0.9 s), a sign-off phrase (0.5 s) or 1.4 s of silence; talking in the first 2 s of the reply also takes it back.
- 2026-12-06: **Tab icon**: replaced the default Next.js `app/favicon.ico` (the "N") with the TRINETRA mark (16/32/48 px, drawn from `public/icon.svg` with sharp); added `app/icon.svg` and `app/apple-icon.png` (180 px).
- 2026-12-06: **Interview flow fixes from tester feedback** ("long gap between questions", "skipped to the next question while I was still answering", "no continuity", "keeps circling the same topic"). Longer, smarter silence wait and a noise-floor fix (soft voices were read as silence); "I wasn't finished" (button or just keep talking) undoes the reply; reply audio prefetched during pauses; stoppable streamed speech (`AudioEngine.gen`); follow-ups 1 per question / 4 total with a repeat guard and the asked-questions list; bridge + reworded next question follow on from the answer; planner spreads questions. **Vercel Analytics** added (`@vercel/analytics`, `<Analytics />` in the root layout; enable it in the Vercel project, counts after the next deploy).

- 2026-12-06: **Code editor in the interview.** `coding` question kind (one per interview when `canCode`: software track or a language in skills/role; planner + offline bank), CodePanel with run + submit, voice stays open while coding (no silence cut-off), follow-ups probe bugs/edge cases/complexity, report scores the code and shows it. Python/JS run in the browser, C/C++/Java on Wandbox via `/api/code/run`. New deps: `@uiw/react-codemirror`, `@codemirror/lang-*`. No migration (code lives inside `turns` JSON).

- 2026-12-06: **Resume check (ATS)** at `/resume-check` (nav "Resume"): ATS readability, sections, content and Indian fresher checks, keyword match for up to 3 roles or a pasted JD, bullet rewrites, claims to back up (cross-checked with TRINETRA results), likely interview questions, and "what the ATS read". No new table or migration.
- 2026-12-06: Pricing decided: interviews only, as bundles (₹49 / ₹99 / ₹149 / ₹249). Break-even for this month (₹5,000 marketing + ₹800 domain) is about 90 paying buyers; see `founder/PRICING.md`. Founder-skill panel and load test: `founder/REPORT.md`.
Newest first. One line per change, written by whoever made it.

- 2026-12-06: **Faster page switching.** Vercel functions moved to Mumbai (`regions: ["bom1"]` in `web/vercel.json`; they ran in Washington `iad1`, ~200 ms per Supabase round trip to India). `(app)/loading.tsx` skeleton is prefetched, so a nav click shows the next page's frame at once. `getUser` wrapped in React `cache()` (layout + page share one check).
- 2026-12-06: **Assessment guardrails + ops console + brand.** Strict per-stage timer (25 / 12 min, server-enforced, keeps running when closed) with floating countdown, autosave (15 s, on change, on hide/close) into a separate `draft` column (avoids racing answers), Resume banner with exact time left and locked answers, time-up finishing (autosaved pick scored, not-reached = unanswered, b = 0 miss). Zero-repeat via `user_question_history` + `record_question_seen()`. Bank 125 → 240 items. Percentiles (`my_percentiles()`) on results and stage cards; correct answers + explanations for every question after the stage. Hidden ops console (`ADMIN_CONSOLE_PATH`, admin role in `app_metadata`, RLS admin-read policies, `admin_analytics()`): live test-takers, DAU/WAU/MAU, daily sign-ups/active/started/completed, completion funnel, weekly retention cohorts, streams, colleges, score heatmap with percentiles, bank coverage and item analysis (pass rate, upper-lower discrimination, point-biserial, flags), CSV export. `docs/BRAND.md` (CBBE, Kapferer prism, POP/POD). Coding sandbox declined by the owner. Migration `20261206000000_admin_timer_history.sql`.
- 2026-12-05: **Your review** (`/review`, nav item, links from the test result and dashboard): honest profile review, strengths, what to work on with remedies, suitable roles with fit and gaps, 4-week plan. New migration `20261205020000_reviews.sql` (owner must run it). `generateJson` gained `hedgeMs` and `deadlineMs` options (a test review took 141 s through the smart fallback chain; now ~8 s).
- 2026-12-05: Second Vercel 404: the project's Framework Preset was "Other" (set at import, when the root had no app), so only `web/public` was served. Added `web/vercel.json` with `"framework": "nextjs"`.

- 2026-12-05: **Vercel deployment ready.** First deploy 404'd because Vercel built the repo root (the app is in `web/`): Root Directory must be `web` (see `docs/DEPLOY.md` for env vars and Supabase redirect URLs). `next.config.ts` now traces the pdf.js worker + `@napi-rs/canvas` into `/api/resume/parse`; `SITE_URL` falls back to `VERCEL_PROJECT_PRODUCTION_URL`.

- 2026-12-05: **Renamed to TRINETRA + light glass redesign** (owner request: "$1000 website, glass UI not in dark"). New tokens/fonts (see Decisions → UI), floating glass sidebar and phone tab bar, rebuilt landing page (headline, readiness lens, three eyes = three stages, sample report moment, streams, FAQ, CTA), restyled sign-in, `/placement-test`, OG image, manifest, favicon; orb recoloured for light. Owner's logo redrawn as black SVG. Project put under git (one repo; the Create Next App scaffold repo in `web/.git` was moved out to a backup) and pushed to `github.com/trinetradecisions/Trinetra`.

- 2026-12-05: Migration 2 applied by the owner; signed-in flow tested live: resume parse (MBA + earlier B.Tech text PDF 3.5 s; scanned BA via OCR 3.9 s), stage 1 (20 unique, SJT included) → stage 2 (8 unique business cases) → readiness, diagnostic, level, dashboard radar. Fixed the dev `Date.now()` prerender error on every signed-in page: `await io()` in `lib/supabase/server.ts` `createClient` (the Supabase client reads the clock). Test rows were deleted afterwards.

- 2026-12-05: **Several degrees per student** (owner asked: masters students have more than one). `profiles.education` jsonb (≤ 6 earlier degrees, newest first) in migration 2; top-level degree/branch/college/year/CGPA = current or highest degree (degree limit 40 → 60). Resume parser extracts every degree; profile form has an "Earlier degrees" list; the interviewer prompt sees them.

- 2026-12-05: Migration `20261205010000_multistream.sql` now ends with `notify pgrst, 'reload schema'` so the REST API sees the new columns at once. Checked live: the columns were not there yet (migration not run).

- 2026-12-05: **Multi-stream funnel + SEO.** All graduate streams (profile `stream`, `degree`); stage 1 adds a Situational Judgement section (14 CAR/STAR items, 5 per section → 20 questions); stage 2 domain assessment routed by `routeTrack` to software / core / business / finance / people (68 new items; technical MCQs or case scenarios); diagnostic = 55% general + 45% domain → interview level; interviewer persona follows the track. Resume fix ("Could not read this PDF right now" was Gemini returning broken JSON): one multipart route, pdf-parse text first, Gemini vision OCR for scanned PDFs, JSON schema output, invalid JSON → next model. One fixed voice (removed `/voices` and the browser voice override). Radar charts (dashboard, diagnostic, landing). SEO: static landing, `/placement-test`, metadata/OG/Twitter, OG image, sitemap, robots, manifest, JSON-LD. Coding challenges were requested then dropped by the owner. New migration `20261205010000_multistream.sql`.

- 2026-12-05: **Supabase platform upgrade.** Supabase Auth (email/password, optional Google), `proxy.ts` session refresh, schema + RLS migration, private resume bucket; dark design system (`globals.css`, `ui.tsx`), app shell; landing, dashboard, profile (resume PDF → Gemini parse → review → apply), adaptive aptitude diagnostic (45-item bank, IRT/EAP), readiness → interview level 1–3 tuning plan + follow-ups; interviews saved to Postgres with `/reports`; voice interview restyled to the new design; all AI routes require sign-in. Removed `Setup.tsx`, `/api/resume` and the localStorage history. Architecture doc: `docs/ARCHITECTURE.md`.

- 2026-12-05: Added this guide.
- 2026-12-05: Lag + voice consistency: Sarvam temperature 0.2; recap/bridge + question spoken as one TTS request; filler clip only when the reply takes >0.7 s; silence measured from mic level (not late recognition events); 150 ms final-transcript wait; fuzzy match for replies prepared during pauses; speculation also during small talk; `[latency]` breakdown sent to `/api/log`.
- 2026-12-05: Voice trial page `/voices` (42 Sarvam female English voices, speed slider, choice saved per browser); default voice `simran_en_therapist` at pace 1.1.
- 2026-12-05: Interviewer renamed Ravi → Emma; female voice; softer persona; backup Gemini voice Achernar.
- 2026-12-05: Voice moved to Sarvam Bulbul (the Gemini TTS free quota ran out → robotic browser voice). Small talk at the start, a warmer persona, skips drop the whole topic, hedged Gemini requests, speculative `/next` during pauses.
- 2026-12-05: First full build: Jarvis orb UI, silence-based turn taking, profile-driven plan, follow-ups with recap, memory across interviews, audio analysis of fumbling, report.
