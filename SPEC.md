# AI Placement Interview Platform: MVP Spec (v1)

*Goal: within 3 weeks, a working web app that a tier-2/3 engineering student can open on a phone, take a voice mock interview, and get a scored report with clear feedback in simple Indian English. A college placement officer (TPO) can see their students' readiness.*

---

## 1. Who uses it
| User | What they need in v1 |
|---|---|
| **Student** (final or pre-final year, AP/Telangana) | Practise interviews by voice, get honest scores and fixes, explained in simple Indian English |
| **College placement officer (TPO)** | Invite a batch, see who practised, average scores, weak areas, a "ready" list |
| **Us (admin)** | Manage question banks, scoring rubrics, colleges, usage and cost |

---

## 2. v1 features

### Student
1. **Sign in** with Google or phone OTP. Profile: college, branch, year, target companies.
2. **Resume upload** (PDF). The AI extracts skills and projects, which feed the project questions.
3. **Interview types:**
   - **HR round:** "tell me about yourself", strengths, relocation, career goals, salary, behavioural questions
   - **Technical round (CSE/IT first):** OOP, DBMS, OS, networks, DSA concepts, SQL, plus deep questions on their projects
   - **Company pattern:** TCS NQT, Infosys, Accenture, Cognizant, Wipro and Capgemini-style interviews, built from public patterns
   - **Resume grill:** follow-up questions on their own projects and internships
4. **Voice interview loop:** the AI interviewer speaks a question; the student answers by voice and sees a live transcript. The AI asks 1–2 adaptive follow-ups ("why did you choose MySQL over MongoDB?"). An interview runs 6–10 questions in about 15 minutes, with a text fallback.
5. **Report:**
   - **Overall score out of 100,** plus a score per question for **content, structure and communication**.
   - **Speaking metrics:** speaking pace (words per minute), filler words ("um", "basically", "actually"), answer length, and long pauses.
   - **For each question:** what was good, what was missing, and a **model answer at their level**.
   - **Feedback in simple Indian English:** short sentences, no jargon, written for a tier-2/3 student. Indian English pronunciation and phrasing ("I am having 2 projects", "do the needful") is not marked down unless it hurts clarity.
   - **Top 3 fixes** before their next interview, and a **readiness score per target company**.
6. **Progress page:** past interviews, a score trend, and recurring weak areas.

### TPO (end of week 3)
1. College account with a **class join code** (students join with the code; no CSV needed).
2. Dashboard: how many students practised, average scores by branch, weakest topics, top and bottom students.
3. Export the "ready for company X" list as CSV.

### Admin
Question bank and rubric editor (a JSON or simple admin page), a college list, and a daily usage and AI cost meter.

### Not in v1
Video or camera analysis, proctoring, coding rounds with a live editor, group discussions, payments, a mobile app.

---

## 3. Architecture (aim: ₹0 fixed monthly cost at pilot scale)

```
Phone/laptop browser (Next.js app, PWA)
  ├─ Speech-to-text: browser Web Speech API (en-IN)   [free]  → fallback: upload audio → cloud Whisper
  ├─ Text-to-speech: browser speechSynthesis, Indian English voice (en-IN) [free] → later: pre-generated audio for fixed questions
  └─ Interview UI, live transcript, report pages
        │  HTTPS
Next.js API routes on Vercel (free tier)
  ├─ /interview/next   → LLM "interviewer": picks the next question or a follow-up
  ├─ /interview/score  → LLM "evaluator": rubric → structured JSON scores and feedback
  ├─ /resume/parse     → LLM extracts skills and projects
        │
Supabase (free tier): Postgres + Auth + Storage (resumes)
LLM provider: behind one interface, so we can switch (Gemini / Claude / Groq)
```

### Data model (Postgres)
- `colleges` (id, name, city, join_code)
- `profiles` (user_id, name, college_id, branch, year, target_companies[], resume_json, role: student|tpo|admin)
- `question_bank` (id, track, company, topic, difficulty, question, rubric_json, model_answer)
- `interviews` (id, user_id, track, company, started_at, ended_at, overall_score, report_json)
- `turns` (id, interview_id, idx, question, answer_transcript, duration_s, wpm, filler_count, score_json)

### Scoring (deterministic where possible)
- **Computed without the LLM:** speaking pace, filler-word count, answer length and long pauses. These come from the transcript and timestamps, so they're cheap and consistent.
- **Scored by the LLM against a fixed rubric per question:** content, structure and correctness. Output is strict JSON with scores 0–10 and short reasons.
- **Calibration:** we hand-score 30 sample answers and check the LLM scores within ±1 before pilots.

---

## 4. Build sequence
| Week | Deliverable |
|---|---|
| **1** | Next.js + Supabase setup, auth, profile. **Core loop in text mode** (ask → answer → follow-up → score), the question bank v0 (HR + CSE technical, about 150 questions), the evaluator prompt and rubric. |
| **2** | **Voice mode** (Web Speech STT + TTS, live transcript), the report page, speaking metrics, the Indian English feedback style, resume parsing → project questions, the progress page. |
| **3** | Company-pattern tracks, TPO join codes and dashboard, CSV export, cost meter, mobile polish, and a **free "Placement Readiness Test"** landing page for college pitches. |

---

## 5. Decisions needed
1. **LLM provider:** this is the only real running cost.
2. **First tracks:** CSE/IT (most students, most job demand) or core branches too.
3. **Voice quality:** free browser speech, or paid cloud speech (better for Indian accents).
4. **Project name and folder.**

---

## 6. Risks
- **Browser speech recognition on Indian accents:** it works in Chrome and Android. On iPhone Safari it's patchy, so keep the text fallback and test with 10 real students in Week 2.
- **LLM scoring inconsistency:** the fixed rubric, strict JSON and the calibration set handle this.
- **Accent fairness:** the AI must judge clarity, not accent. Test the scoring on recordings from 10 students across regions before pilots.
- **Student data privacy:** resumes and voice transcripts are personal data. Don't use free API tiers that allow training on inputs for real student data, and add a consent line at sign-up.
