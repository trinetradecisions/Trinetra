# MockPanel: AI placement interview practice (v0)

> Coding agents: read [../PROJECT_GUIDE.md](../PROJECT_GUIDE.md) first.

A voice mock-interview app for engineering students. An AI interviewer asks campus questions and follow-ups, and the student answers by voice (Indian English) or by typing. The student gets a scored report with fixes and model answers.

## Run locally
```powershell
npm install
copy .env.local.example .env.local   # then paste your Gemini key into .env.local
npm run dev -- -p 3107
```
Open http://localhost:3107 in **Chrome** (voice input needs Chrome or Edge with a microphone).

Without `GEMINI_API_KEY` the app runs in **offline mode**. Questions and follow-ups still work, but scoring is a rough keyword estimate and there are no model answers.

## How it works
- `src/data/questions.json`: question bank (HR, CS fundamentals, project), with key points per question
- `src/data/companies.json`: commonly reported interview patterns (TCS, Infosys, Accenture, Cognizant, Wipro, product companies)
- `src/lib/engine.ts`: interview planning, follow-up decisions, report scoring (Gemini, or the offline fallback)
- `src/lib/llm.ts`: Gemini REST client; switches to a current Flash model if the configured one is retired
- `src/hooks/useSpeech.ts`: browser speech recognition (`en-IN`) and an Indian English text-to-speech voice
- History is saved in the browser (localStorage). There are no accounts yet.

## Not built yet (see ../SPEC.md)
Login and database (Supabase), resume PDF upload, TPO dashboard with college join codes, deployment.

**Privacy note:** Gemini's free tier may use inputs to improve Google's products. Use it for testing only, not for real students' data.
