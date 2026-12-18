# TRINETRA platform architecture (Supabase)

How the placement-prep platform fits together: database schema, Row-Level Security, the resume PDF pipeline, the two-stage adaptive diagnostic, page layout, the API plan and technical SEO.
TRINETRA (formerly MockPanel) serves graduates of every stream (engineering, business, commerce, arts, science).
For the rules and current status, see [PROJECT_GUIDE.md](../PROJECT_GUIDE.md).

---

## 1. Overview

```
Browser (Next.js pages, glass UI)                    Next.js server (route handlers, server components)            Supabase
────────────────────────────────                     ─────────────────────────────────────────────────            ────────
/login  ── email+password / Google ─────────────────────────────────────────────────────────────────────────────▶ Auth
/profile ─ POST /api/resume/parse (multipart) ▶ requireUser → size + checkPdf → upload as the student (RLS) ──▶ Storage "resumes"
                                              → pdf-parse text ─┬─ enough text → Gemini (text, JSON schema)
                                                                └─ scanned PDF → Gemini vision OCR (JSON schema)
                                              → admin insert into resumes (parsed JSON) ───────────────────────▶ Postgres
         ─ student reviews + applies ──────────────────────────────────── profiles / experiences (RLS: own rows) ▶ Postgres
/aptitude ─ POST /api/aptitude/start|answer ▶ requireUser → stage 1 general | stage 2 domain (routeTrack)
                                              → adaptive engine (banks + state server-only)
                                              → admin writes attempts, responses, readiness ────────────────────▶ Postgres
/interview ─ POST /api/interview/start ─────▶ requireUser → profile + past interviews + readiness from DB
                                              → planInterview(level, focus) → Gemini
           ─ /next, /warmup, /analyze, /tts ▶ requireUser → Gemini / Sarvam
           ─ POST /api/interview/report ────▶ requireUser → buildReport → admin insert interviews,
                                              update readiness (interview_avg, interview_level) ─────────────────▶ Postgres
/, /placement-test ─ static, prerendered (SEO); /dashboard, /reports ─ server components read with the student's session (RLS) ◀───────────────────────────────── Postgres
```

Two Supabase clients on the server (`web/src/lib/supabase/server.ts`):

- **`createClient()`**: acts as the signed-in student (publishable key + session cookie). Every read and every student-owned write goes through it, so RLS applies.
- **`createAdminClient()`**: secret key, bypasses RLS. Used **only** in route handlers, **only after** `requireUser()`, and only for data students must not write themselves (scores, parsed resumes, readiness, interviews). Never imported by client code (`server-only`).

`src/proxy.ts` (Next 16's renamed middleware) refreshes the session cookie on every request and redirects signed-out visitors away from `/dashboard`, `/profile`, `/aptitude`, `/interview`, `/reports`. Server components and route handlers verify again with `auth.getClaims()` (the proxy is not the security boundary).

## 2. Database schema

Migrations (run in order in the Supabase SQL editor, or `supabase db push`):
1. [`20261205000000_init.sql`](../supabase/migrations/20261205000000_init.sql): tables, RLS, storage. Run once (it is not re-runnable: policies and triggers already exist the second time).
2. [`20261205010000_multistream.sql`](../supabase/migrations/20261205010000_multistream.sql): streams, stages, tracks, SJT and domain scores. Safe to re-run.
3. [`20261205020000_reviews.sql`](../supabase/migrations/20261205020000_reviews.sql): `reviews` table (saved "Your review"). Safe to re-run.

| Table | Key columns | Written by |
|---|---|---|
| `profiles` | `id` (= auth user), full_name, college, **stream** (`engineering`/`business`/`commerce`/`arts`/`science`/`other`/''), **degree** (current / highest, ≤ 60), branch (specialisation, ≤ 60), **education** (jsonb array ≤ 6 of earlier degrees `{degree, branch, college, year, score}`, newest first), grad_year, target_role, company_type (`service`/`product`/`any`), experience_level (`fresher`/`intern`/`experienced`), skills[], domains[], cgpa, coding_score, summary, notes, onboarded | Trigger on sign-up creates the row; the student updates it |
| `experiences` | user_id, kind (project/internship/job/hackathon/certification/other), title, org, summary, role (own part), tech[], domain, period, source (`manual`/`resume`), sort | Student (CRUD own) |
| `resumes` | user_id, storage_path, file_name, size_bytes, status (`uploaded`/`parsed`/`failed`), parsed (jsonb), error | Server (admin) after parsing |
| `aptitude_attempts` | user_id, target_role, company_type, level, status (`in_progress`/`completed`/`abandoned`), **stage** (`general`/`domain`), **track** (`software`/`core`/`business`/`finance`/`people`, domain only), **state (jsonb, hidden)**, quant, logical, verbal, **sjt**, **domain**, overall, weak_topics[] | Server (admin) |
| `aptitude_responses` | attempt_id, user_id, question_id, section (`quant`/`logical`/`verbal`/`sjt`/`domain`), topic, difficulty, chosen, correct, time_ms, ability_after; unique (attempt_id, question_id) | Server (admin) |
| `readiness` | user_id (PK), quant, logical, verbal, **sjt**, aptitude (stage 1 overall), **domain**, **track**, **diagnostic** (stage 1 + 2), interview_avg, **interview_level (1–3)**, focus_areas[] | Server (admin) |
| `interviews` | user_id, level, profile (snapshot), plan, turns, metrics, report (jsonb), overall, weak_areas[] | Server (admin) |
| `reviews` | user_id (PK), data (jsonb `ReviewData`), basis (input fingerprint), provider (`gemini`/`rules`), created_at | Server (admin); student reads own |

All tables have `updated_at`/`created_at` timestamps and `on delete cascade` from `auth.users`, so deleting an account deletes everything.

## 3. Row-Level Security

RLS is **enabled on every table**. Principle: *a student can read only their own rows, and can write only facts about themselves, never judgements about themselves.*

| Table | select | insert | update | delete |
|---|---|---|---|---|
| profiles | own | (trigger) | own | – |
| experiences | own | own | own | own |
| resumes | own | server | – | own |
| aptitude_attempts | own, **all columns except `state`** | server | server | – |
| aptitude_responses | own | server | – | – |
| readiness | own | server | server | – |
| interviews | own | server | – | own |
| reviews | own | server | server | – |
| user_question_history | own | server (`record_question_seen`) | server | – |

**Admins** (JWT `app_metadata.user_role = 'admin'`, checked by `public.is_admin()`) get an extra *read-only* policy on profiles, aptitude_attempts, aptitude_responses, readiness, interviews, reviews and user_question_history. `app_metadata` can only be set with the service key, so a student cannot make themselves admin (unlike `user_metadata` or a `profiles` column, which students can update). `admin_analytics()` and `my_percentiles()` are `security definer` functions that check the caller first (`42501` otherwise); `anon` cannot execute them.

- Policies use `(select auth.uid()) = user_id` (the sub-select is evaluated once per query: faster).
- `aptitude_attempts.state` holds the current question id and timing. A column-level revoke alone does nothing while a table-level grant exists, so the migration **revokes select on the table and grants it back column by column**, leaving out `state`. Consequence: client code must list columns explicitly (`select("*")` fails for students).
- `handle_new_user()` is `security definer` with `search_path = ''` (no search-path hijacking).
- **Storage**: bucket `resumes` is private, 5 MB, `application/pdf` only. Policies allow insert/select/delete only where the first folder of the path equals the user id: `resumes/<user_id>/<uuid>.pdf`.

## 4. Resume PDF pipeline

Files: `app/api/resume/parse/route.ts`, `lib/resume.ts`, `lib/llm.ts` (`generateJson` with `schema`).

1. **Upload** (browser, `ProfileEditor`): one `multipart/form-data` POST with field `file`. The browser pre-checks type and size; the server checks again.
2. **Route** (`POST /api/resume/parse`):
   - `requireUser()`; `formData()`; reject if no file or > 5 MB (413). The proxy buffers up to 10 MB by default (`proxyClientMaxBodySize`), so 5 MB plus multipart overhead fits.
   - `checkPdf`: real `%PDF-` header, size, refuses encrypted PDFs. Nothing reaches the AI before this.
   - Store at `<user_id>/<uuid>.pdf` in the private `resumes` bucket **with the student's own session**, so the Storage RLS policies still decide (nobody can write into another folder).
3. **Extract** (`parseResumePdf`):
   - `pdf-parse` (pdf.js, Node only, kept out of the bundle via `serverExternalPackages`) pulls the text layer.
   - **≥ 250 letters** → text mode: only the text goes to Gemini (plan tier). Fast (≈ 3 s) and cheap.
   - **< 250 letters** (scanned/photographed resume, or pdf-parse failed) → OCR mode: the PDF goes to Gemini as `inlineData` (smart tier) and the model reads the page images (≈ 4 s).
   - Both use **structured output** (`responseJsonSchema` = `RESUME_SCHEMA`: name, college, degree, stream, branch, grad year, CGPA (all for the current / highest degree), education[] (every other degree, e.g. the B.Tech before an MBA), skills, domains, experience level, summary, experiences[]). The model can no longer return broken JSON; if a reply still fails to parse, `generateJson` treats it as a failed model and tries the next one in the chain.
   - The prompt covers every stream (B.Tech to BA) and treats the resume as **data** (prompt-injection guard).
   - `normaliseParsed` whitelists keys, trims strings, bounds list sizes and enum values.
4. **Save**: the admin client inserts into `resumes` (`parsed`, or `failed` with an error; the file stays stored either way).
5. **Review** (browser): the student sees name, degree/branch, college, skills, domains, level and each experience, ticks what to keep and applies. Stream and degree fill the profile. Nothing changes without the student confirming.

The old error "Could not read this PDF right now" came from step 3: the cheapest model returned invalid JSON for a long resume (`Expected double-quoted property name …`). The schema plus model fallback fix that.

## 4a. Resume check (ATS)

Files: `lib/ats-rules.ts` (rules, no AI), `lib/ats.ts` (one AI call), `app/api/ats/route.ts`, `components/AtsView.tsx`.

1. The text the ATS would get is the `pdf-parse` text layer (same extractor as §4). Under 250 letters = a scanned resume: the
   check stops with "an ATS cannot read this" (no OCR here on purpose: a real ATS would not OCR it either).
2. Rules score four parts: **parse** (garbled symbols / `(cid:)` tokens, pages, word count), **sections** (standard headings,
   email, Indian phone formats, LinkedIn / GitHub), **content** (bullets, share with a result number, action verbs, weak
   phrases, pronouns) plus **Indian fresher checks** (CGPA or %, class 10 and 12 marks, personal details, declaration,
   generic objective).
3. Gemini (plan tier, 12 s hedge, 45 s deadline) returns keyword sets per target (JD first, then roles), rewrites of the
   weakest bullets, a summary line, claims to back up (using the student's readiness, weak topics and interview weak areas)
   and likely interview questions. **Matching is done in code** (synonyms such as Excel = MS Excel, plurals, up to two
   words inside a phrase), so the score is repeatable; rewrites whose original is not in the resume are dropped.
4. Overall = parse 25% + sections 15% + content 20% + keywords 40% of the first target. Strong ≥ 75, Fair ≥ 55.
   Nothing is stored.

## 4b. Interview code editor

Files: `lib/code.ts` (languages, limits, starters, prompt formatting), `lib/code-runner.ts` (browser), `lib/code-server.ts` + `app/api/code/run/route.ts` (server), `components/CodePanel.tsx`.

- Python: Pyodide (`cdn.jsdelivr.net/pyodide/v314.0.8`) in a **module** Web Worker (Pyodide 314 refuses classic workers). `input()` reads the student's input box line by line; tracebacks are cut to the student's own lines.
- JavaScript: Web Worker; `console.log` captured; `input()` / `readline()` / `prompt()` read the input box.
- Both are terminated after 8 s of running (Python gets 90 s to load the first time).
- C, C++, Java: `/api/code/run` → Wandbox `compile.json` (`save: false`), compilers picked from `list.json` (cached 6 h); Java's `public class` is made package-private because Wandbox compiles `prog.java`. Retries on "OCI runtime error" (busy) up to 3 times in 45 s.
- The submitted code and its last run go into `Turn.code` (inside the interview's `turns` JSON), the follow-up prompt and the report prompt.

## 5. Two-stage adaptive diagnostic

Files: `data/aptitude.ts` (stage 1 bank), `data/domain.ts` (stage 2 banks), `lib/aptitude.ts` (engine + routing), `lib/attempt.ts` (timer, finishing, zero-repeat), `app/api/aptitude/{start,answer,sync}`.

| Stage | Who | Sections | Length |
|---|---|---|---|
| 1 General | everyone | quantitative, logical, verbal, **situational judgement (SJT)** | 5 each = 20 questions, **25 min hard limit** |
| 2 Domain | routed (below), unlocks after stage 1 | one track | 8 questions, **12 min hard limit** |
| 3 Voice interview | everyone | – | ~15 min |

- **Banks**: 240 items. Stage 1 has 116 (30 quant, 30 logical, 30 verbal, 26 SJT). SJT items are workplace situations with a `case` text and four actions; the best one reflects ownership, honest communication and integrity (the CAR/STAR behaviours recruiters look for). Stage 2 has 124: software 26 and core engineering 26 (concept MCQs), business 24, finance 24 and people 24 (short case scenarios). Each group spans difficulty 1–5. The banks stay in server code (versioned with the app, never sent to the browser); the database stores only question ids.
- **Routing** (`routeTrack(target_role, stream, branch)`): the **target role wins** (software/IT words → software; mechanical/civil/electrical/GET… → core; finance/audit/bank/tax → finance; HR/content/media/PR/teaching/customer → people; sales/marketing/consulting/operations/analyst → business, except a data analyst with a CS background → software). Without a role: engineering → software for CS-type branches, else core; commerce → finance; arts → people; science → software for CS/maths/statistics, else business.
- **Model**: 3-parameter logistic IRT. Discrimination a = 1.2, guessing c = 0.25, item difficulty b = (d − 3) × 0.9.
- **Prior**: θ₀ = level (fresher 0, intern 0.3, experienced 0.6) + company (selective +0.5, mass recruiter −0.2).
- **Ability**: EAP over a θ grid from −3 to 3, prior N(θ₀, 1), per section.
- **Item selection**: sections run in order. The next item is the unasked one whose b is closest to the current θ, avoiding the previous topic, with slight randomness between the two best so retakes differ.
- **Zero-repeat**: when a stage starts, the server loads the student's `user_question_history` (oldest first) into `state.seen`, and `pickNext` only considers unseen items. This is the code form of `WHERE id NOT IN (SELECT question_id FROM user_question_history WHERE user_id = :uid)`. Only when a section's bank is exhausted does it reuse the 6 seen longest ago. Every question shown is recorded with `record_question_seen()` (service role only). With 5 per section, stage 1 gives about 5 fully fresh retakes.
- **Strict timer**: `DURATION_S` = 25 min (stage 1) / 12 min (stage 2). `state.deadline` (and the `deadline_at` column) is fixed at the start; the clock keeps running while the tab is closed. Every route checks it: after `deadline + 5 s` an answer is not scored. Instead `expire()` scores the question on screen with the last autosaved pick (only if saved before the deadline), and every question not reached is a miss on a medium item (b = 0), so running out the clock never helps. An answer arriving inside the 5 s grace counts, then the stage ends (`ended_by = 'timeout'`). The browser shows a floating countdown corrected for clock skew (`serverNow`), and submits the pick at zero.
- **Autosave and resume**: `/api/aptitude/sync` stores `{q, c, at}` in a separate `draft` column every 15 s, 400 ms after a pick changes, and on `visibilitychange`/`pagehide` (sendBeacon). It never writes `state`, so it cannot race an answer. Reopening `/aptitude` shows a **Resume diagnostic** banner with the live time left and the number of locked answers. Resuming returns the same question and the saved pick; answered questions cannot be changed. Resuming after the deadline shows the result.
- **Scores**: section score = 100 / (1 + e^(−1.2θ)), θ = 0 → 50 (about a campus pass). Stage 1 overall is weighted by target: finance/analyst 0.4/0.3/0.15/0.15 (Q/L/V/SJT); people roles 0.15/0.2/0.35/0.3; business 0.25 each; selective companies 0.35/0.35/0.15/0.15; otherwise 0.3/0.3/0.2/0.2. Stage 2 overall = the domain score.
- **Diagnostic** = 0.45 × stage 1 + 0.35 × stage 2 + 0.20 × game round, re-weighted over the parts taken (0.55 × stage 1 + 0.45 × stage 2 until a game round is played; the game round alone sets no diagnostic).
- **Weak topics**: topics of missed items, easiest misses first; merged with older focus areas (newest first, max 6).
- **After the stage**: every question shown is listed with the student's answer, the correct answer and an explanation (time-outs included), plus the percentile against other TRINETRA students (`my_percentiles()`: latest completed attempt per student; domain within the same track; ties count half).
- **Security**: banks, answers and engine state never reach the browser. `/answer` accepts only the question the server asked last, measures time on the server, and the unique key stops double scoring. The review with answers is sent only after the attempt is complete. In-progress attempts from before the two-stage engine (no `state.stage`) are abandoned and restarted.

## 6. How the diagnostic tunes the voice interview

`readiness.interview_level` (1 Foundation, 2 Standard, 3 Stretch) is recomputed after every diagnostic stage and every interview:

```
diagnostic = 0.45 × stage 1 + 0.35 × stage 2 + 0.20 × game round   (55/45 without a game round)
score = diagnostic only                         (no interviews yet)
      = 0.4 × diagnostic + 0.6 × interview_avg  (both; interview_avg = mean of the last 5 interviews)
level = 1 if score < 45, 3 if score > 70, else 2      (2 by default)
```

- `planInterview(profile, past, { level, focus })` adds a difficulty block to the planning prompt: Foundation means concrete, one-idea questions; Stretch means trade-offs, edge cases, scale and deeper fundamentals. All of it stays within the student's own profile.
- `focus_areas` (weak sections and topics) change *how* Emma asks, not *what*: weak reasoning adds one think-aloud problem; weak verbal makes her wording simpler.
- `/next` receives the level, so follow-ups probe harder at Stretch and stay simple at Foundation.
- **Track**: Emma's background in the persona follows `readiness.track` (or `routeTrack` before stage 2): software engineer, core engineer, sales/marketing manager, finance manager, or HR/communications manager. Planning asks concept and judgement questions in the student's own field for non-technical tracks.
- **Voice**: one server-side voice for everyone (`lib/voices.ts` `DEFAULT_VOICE`, Sarvam `simran_en_therapist`); `/api/tts` ignores any voice the browser sends.
- The level is shown on the dashboard, the interview start screen and each report.

## 7. Pages and layout

| Route | Type | Content |
|---|---|---|
| `/` | public, **static** | Landing: hero with example readiness radar, three-stage funnel, streams and tracks, FAQ, CTA. JSON-LD Organization, WebSite, WebApplication, FAQPage. |
| `/placement-test` | public, **static** | Explainer of the diagnostic (stages, sections, track table, scoring). JSON-LD BreadcrumbList + Quiz per stage/track. |
| `/login` | public | Sign in / sign up / reset; Google if `NEXT_PUBLIC_GOOGLE_AUTH=1` |
| `/auth/callback`, `/auth/signout`, `/reset-password` | public | Code/OTP exchange, sign-out (POST), new password |
| `(app)/dashboard` | protected | Diagnostic portal: 4-step funnel, readiness ring, **performance radar** (quant, logical, verbal, judgement, domain, interview), interview level + trend, focus areas, recent interviews |
| `(app)/profile` | protected | Resume upload → review → apply; profile form (stream, current / highest degree, specialisation, earlier degrees list, role suggestions per stream); experiences editor |
| `(app)/aptitude` | protected | Funnel: three stage cards (stage 2 shows the routed track, unlocks after stage 1) + radar + how scoring works + history → runner (case/situation box) → results + review, "Continue to stage 2" (`?review=<id>` for past attempts) |
| `(app)/interview` | protected | Start card (level, focus, past) → full-screen voice room in the same design language (orb, captions card, progress) → redirect to the report |
| `(app)/reports`, `(app)/reports/[id]` | protected | Interview history; one report (RLS makes other students' ids 404) |
| `(app)/review` | protected | Your review: verdict, what you're good at, what to work on (priority, remedies, time), roles that suit you (fit bar, gap), honest profile review (1–5 dots), 4-week plan. Built on first visit, "Refresh review" after; warns when profile or scores changed since |

The `(app)` group layout checks the session, shows `SetupNotice` when Supabase env is missing, and wraps pages in `AppShell`. On desktop that is a sidebar; on mobile, a top bar plus bottom tabs.
Design tokens live in `app/globals.css` (light glass): mist page `#eef2f8` with fixed colour blooms, glass `rgba(255,255,255,.62)` + 22px blur + white rim (`.glass`, `.glass-strong`), ink `#161b4a`, lapis `#3340c4`, kumkum `#e8483b`, jade ok, saffron warn, crimson bad; fonts Unbounded (display) + Hanken Grotesk (body). Shared pieces are in `components/ui.tsx`: Button, Card, PageHeader, Field, Badge, ScoreRing, Meter, Notice, EyeMark/Logo (owner's three-segment mark, black), RadarChart (pure SVG, no chart library; red dashed ring = 50).

## 7a. Hidden ops console

- **URL**: `ADMIN_CONSOLE_PATH` (default `/ops/console-x9`). The proxy (`proxy.ts`) rewrites it to the internal route `/ops-internal` **only when the verified JWT carries the admin role**. Everyone else, signed out included, gets the ordinary 404 page, and so does `/ops-internal` requested directly. No link to it exists anywhere in the app, sitemap or robots file. It is sent with `X-Robots-Tag: noindex` and `Cache-Control: private, no-store`.
- **Defence in depth**: the path only hides the console. Four layers enforce it: the proxy check, the layout check (`getAdmin()` → `notFound()`), the API check (`/api/ops/analytics` → 404), and Postgres itself (`admin_analytics()` raises unless `is_admin()`; admin read policies use `is_admin()`). The console uses the admin's own session; no service key is involved.
- **Dashboard**:
  - students taking a test now (synced in the last 15 minutes);
  - students, sign-ups today and this week, DAU / WAU / MAU and stickiness;
  - daily sign-ups, active students, tests started and completed (7 / 30 / 90 days, CSV);
  - completion funnel per stage (completed, timed out, abandoned);
  - weekly retention cohorts, weeks 1–4 (CSV);
  - streams and top colleges with average diagnostic;
  - a score heatmap by section in 10-point bands, with median and 90th percentile;
  - question bank coverage by difficulty;
  - item analysis for all 240 items: shown, answered, pass rate, average time, upper–lower discrimination (top 27 % − bottom 27 %) and point-biserial. Flags are too few answers, too easy (> 90 %), too hard (< 15 %), weak discrimination (< 0.2) and check answer key (D < 0). It has a CSV export with a guard against spreadsheet-formula injection.
- **Live**: the page refreshes its data every 30 s while visible (pause button).

## 8. API reference

All routes are `POST` and need a signed-in session (`401` otherwise, `503` if Supabase is not configured), except `/api/status` and `/api/log`.

| Route | Body | Returns | Writes |
|---|---|---|---|
| `/api/resume/parse` | multipart, field `file` (PDF ≤ 5 MB) | `{ id, parsed, mode: "text"\|"ocr" }` | Storage `resumes`, `resumes` |
| `/api/aptitude/start` | `{ stage?: "general"\|"domain", restart? }` | `{ attemptId, question, resumed }`; question has `stage, section, sectionLabel, sections, perSection, case, q, options, number, total` | `aptitude_attempts` |
| `/api/aptitude/answer` | `{ attemptId, questionId, choice }` (−1 = skip) | `{ done:false, question }` or `{ done:true, result (stage scores, diagnostic, interview_level, focus_areas), review }` | `aptitude_responses`, `aptitude_attempts`, `readiness` |
| `/api/interview/start` | `{}` (profile read from DB) | `{ plan, provider, level }` | – |
| `/api/interview/warmup` | `{ profile, past, answer }` | `{ say }` | – |
| `/api/interview/next` | `{ profile, notes, turn, recent, nextQuestion, followUpsThisQ, followUpsTotal, skipped, level }` | `{ action, say, question, notes, drop_topic }` | – |
| `/api/interview/analyze` | `{ audio (b64), mime, question }` | `{ delivery }` | – |
| `/api/interview/report` | `{ turns, plan }` (profile read from DB) | `{ id, report, metrics }` | `interviews`, `readiness` |
| `/api/ats` | multipart: `roles` (JSON array, ≤ 3), `jd` (≤ 8,000 chars, optional), `file` (PDF, optional; otherwise the latest saved resume, downloaded with the student's session) | `{ result }`: score, band, parts, issues, keywords per target, rewrites, summaryLine, defend, probes, read | – (nothing saved; an uploaded file is not stored) |
| `/api/code/run` | `{ language: c \| cpp \| java, source (≤ 20,000), stdin (≤ 5,000) }` | `{ result: RunResult }` (stdout, stderr, compileError, exitCode, ms, unavailable?) ; 429 over 8 runs/min | – |
| `/api/review` | `{}` (everything read from DB) | `{ review, saved }`; reuses a review under 60 s old with the same inputs | `reviews` |
| `/api/aptitude/sync` | `{ attemptId, questionId, choice \| null }` | `{ ok, remaining }`, or the finished stage after the deadline | `aptitude_attempts.draft`, `last_sync_at` |
| `GET /api/ops/analytics` | `?days=7\|30\|90[&format=csv&table=items\|daily\|cohorts]` | analytics JSON or CSV; **404 unless admin** | – |
| `/api/tts` | `{ text }` | PCM stream (always the one server voice) | – |

## 9. Supabase setup (one time)

1. Create a free project at supabase.com (region: Mumbai `ap-south-1`).
2. **SQL editor** → paste and run `supabase/migrations/20261205000000_init.sql`, then `20261205010000_multistream.sql`, then `20261205020000_reviews.sql`, then `20261206000000_admin_timer_history.sql` (each in a new query). To make someone an admin, run the `update auth.users …` snippet at the bottom of the last file with their email; they sign out and in again.
3. **Project settings → API keys**: copy the URL, the publishable key and the secret key into `web/.env.local` (see `.env.local.example`). The secret key stays server-side only.
4. **Authentication → URL configuration**: Site URL `http://localhost:3107`; add redirect URL `http://localhost:3107/auth/callback` (and the production URL later).
5. Optional Google sign-in: enable the Google provider with an OAuth client, then set `NEXT_PUBLIC_GOOGLE_AUTH=1`.
6. Restart the dev server.

## 10. Technical SEO

- **Rendering**: public pages (`/`, `/placement-test`) are static, prerendered at build time (no cookie reads), so they are served from the CDN: fast TTFB and LCP. Signed-in visitors are sent from `/login` to `/dashboard` by the proxy, so the landing page does not need to know who is signed in.
- **Metadata** (`app/layout.tsx`, `lib/site.ts`): `metadataBase` from `NEXT_PUBLIC_SITE_URL`, title template `%s · TRINETRA`, description, keywords, canonical per page, Open Graph (`en_IN`, website), Twitter `summary_large_image`, `formatDetection` off.
- **Share card**: `app/opengraph-image.tsx` (`next/og` `ImageResponse`, 1200×630, built once).
- **Crawling**: `app/robots.ts` allows `/` and `/placement-test` and disallows the app, `/api/`, `/auth/` and `/reset-password`; `app/sitemap.ts` lists the public pages; signed-in pages carry `robots: noindex, nofollow` from the `(app)` layout; `/login` is `noindex, follow`.
- **Structured data** (`components/JsonLd.tsx`, `<` escaped as `<` per the Next.js JSON-LD guide): Organization, WebSite, WebApplication (EducationalApplication, free offer), FAQPage on `/`; BreadcrumbList and one schema.org `Quiz` per stage/track (`assesses`, `educationalLevel`, `timeRequired`, `numberOfQuestions`, `isAccessibleForFree`) on `/placement-test`. Validate at validator.schema.org / Google Rich Results Test after deploying.
- **Semantics and Core Web Vitals**: one `h1` per page, `section` + `aria-labelledby`, labelled `nav`s, breadcrumb with `aria-current`, a table with `caption` and `scope`; fonts via `next/font` with `display: swap` (mono font not preloaded); no client JS on the public pages except Next's runtime; charts are inline SVG (no chart library).
- **PWA manifest**: `app/manifest.ts` + `public/icon.svg`.

## 11. Next steps

- TPO view: a college placement-officer role, using a `colleges` table and `memberships`, with RLS by membership.
- Grow the banks (≥ 40 per section / track) and calibrate item difficulty from `aptitude_responses` (estimate b from response data).
- Non-technical entries in `data/questions.json` for the interview's offline mode and planning hints.
- Move off the Gemini free tier before real student data (privacy).
