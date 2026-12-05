# MockPanel: how to build it properly (benchmark and architecture decision)

Date: 5 Dec 2026. Prices change often. Every figure below is a list price found today. Verify it before spending. ₹ figures assume about ₹88 per US$.

## 1. The short answer

1. **Don't run our own GPU yet.** A cloud GPU kept on 24/7 costs more than our whole monthly budget. The laptop RTX 3050 can't serve many students at once. APIs are cheaper until we reach thousands of interviews a day.
2. **Antigravity is a coding tool, not a hosting option.** We can use it, or Claude Code, to *write* the app. Neither one *runs* the interviews.
3. **The real upgrade is speech, not the LLM.** Browser speech recognition throws away "um/uh", keeps no audio and only works in Chrome. That means we can't measure fumbling or confidence properly. Fix: record each answer, then send it to a server speech-to-text (STT) service that keeps fillers and word timings.
4. **Use two LLM roles.** A cheap, fast model asks the follow-ups during the interview. A stronger model (or the same one, if tests show it's good enough) writes the final report. Keep the provider swappable, as it is today.
5. **Show "delivery signals", not a "confidence score".** We can measure pace, pauses, fillers, restarts, how long the student takes to start, monotone pitch and hedging words. Research supports these as signs of *perceived* confidence. It does not support them as a reliable measure of the person. Accent bias is a documented risk.
6. **Pick vendors by testing on our own recordings,** not on vendor claims (section 6). The test costs under ₹500 and most vendors give free credits.

## 2. Options compared

### 2a. Where the AI runs

| Option | Cost per interview (est.) | Quality | Fixed cost | Verdict |
|---|---|---|---|---|
| Local models on the laptop (qwen 3B/4B) | ₹0 | Weak at rubric scoring, and the laptop can't serve users | Laptop must stay on | Use only for offline development |
| Our own cloud GPU (RunPod L4, about $1.10/hr as a pod) | Low per use | Open models only (Whisper, Llama/Qwen) | **About ₹70k/month if always on.** Serverless mode avoids this but adds cold-start delays | Not until 1,000+ interviews a day |
| APIs (Gemini, Claude, OpenAI, Sarvam) | ₹1–15 (section 4) | Best | ₹0 | **Use this** |
| Antigravity / Claude Code | n/a | n/a | n/a | Tools for *building* the app, not running it |

### 2b. Speech-to-text (the deciding piece)

| Option | Indian English | Keeps um/uh, restarts? | Word timings | Price (10 min of student speech) | Notes |
|---|---|---|---|---|---|
| Browser Web Speech (current) | Unmeasured | **No** | No | ₹0 | Chrome/Edge only, no audio kept. Fine for live captions |
| **Sarvam Saaras v3 / Saarika** | Sarvam reports the best WER on Svarah, an Indian-accent English benchmark (vendor's own claim) | Not documented, needs testing | Yes | about ₹5 (₹30/hr) | Indian company and data. ₹1,000 free credit |
| **AssemblyAI STT-3.7** | Not published | **Yes**: fillers, repeats, stutters and false starts by default | Yes | Check price | Strongest documented disfluency output |
| Deepgram Nova-3 (`filler_words=true`) | Not published | um/uh only | Yes | Check price | Fast streaming |
| OpenAI gpt-4o-mini-transcribe | Not published | Not reliably | Limited | about ₹2.6 ($0.003/min) | Cheapest paid option |
| Self-hosted Whisper / CrisperWhisper | Whisper did best among open models in the Svarah paper | CrisperWhisper: **yes** | Yes | GPU cost | **CrisperWhisper v1 weights are CC-BY-NC, so no commercial use.** Check the 2.0 licence |

### 2c. LLM (25k input + 5k output tokens per interview)

| Model | List price per 1M tokens (in / out) | Per interview |
|---|---|---|
| Claude Haiku 5.5 | $0.10 / $0.50 | **about ₹0.45** |
| Claude Sonnet 5.5 | $2 / $10 | about ₹9 |
| Claude Opus 5.5 | $4 / $20 | about ₹18 |
| Gemini 2.5 Flash, now routed to 3.5 Flash-Lite (third-party report) | $0.30 / $2.50 | about ₹1.8. **The free tier may train on inputs** |
| OpenAI realtime-mini (text tokens) | $0.60 / $2.40 | about ₹2.4 |
| Sarvam 105B (introductory price) | ₹10 / ₹25 | about ₹0.4. Older Sarvam-M is deprecated |

All of these are cheap enough. **Choose on scoring quality and consistency** (test in section 6), not on price. One action for us: our code defaults to `gemini-2.5-flash`. A third-party report says Google has deprecated it and routes calls to 3.5 Flash-Lite since 1 Dec 2026. Our fallback that finds a working model on 404 covers this, but we should set the model explicitly.

### 2d. Interviewer voice (text-to-speech)

| Option | Per interview (about 2,500 characters) | Notes |
|---|---|---|
| Browser speechSynthesis with an en-IN voice (current) | ₹0 | Voice quality depends on the device |
| Sarvam Bulbul v4 Flash / v3 | about ₹5 / ₹7.5 | Natural Indian English voice. It would be the largest cost item |
| Kokoro (local or server CPU) | ₹0 + hosting | No Indian accent |

**Keep the browser voice for v1.** Make Bulbul a paid-tier upgrade later.

## 3. Confidence and fumbling: what we can honestly measure

Speech research links pitch, loudness, speaking rate, pauses and fillers to *perceived* confidence (MIT interview study by Naim et al.; EDM 2024 bias-mitigation work). The same research warns that these models can be **biased by accent, gender and race**. Our users all speak Indian English, which lowers the risk, but regional accents still vary a lot. Rules:

- Report concrete, coachable signals, never "confidence: 62%".
- Compare a student with **their own earlier interviews**. Don't use absolute pitch or loudness.
- No video or face analysis in v1. The evidence is weak, it raises privacy issues (student data under the DPDP Act) and it uses a lot of bandwidth. Possible later: eye contact only, processed on the device.

| Signal | How | Where computed |
|---|---|---|
| Speaking rate (words per minute) and its change over the answer | STT word timings | Server |
| Long pauses (over 2 s), pause share | Word-timing gaps, plus a loudness (RMS) check in the browser | Both |
| Time to first word after "Start" | Audio loudness rises above the noise floor | Browser (Web Audio API) |
| Filler rate: um/uh **plus Indian English fillers** (basically, actually, like, so, means, what to say, you know, na) | Verbatim STT plus a word list | Server |
| Repeats and restarts ("the the", "I did, I mean we did") | Verbatim STT (AssemblyAI) or text patterns | Server |
| Monotone voice (spread of pitch) | Pitch tracking in the browser. Flag it only against the student's own baseline | Browser |
| Hedging language ("I think maybe", "not sure but") | LLM, as part of the communication score | Server |
| Trailing off / answer too short | Answer length against the question type | Server |

"Fubling" is taken to mean **fumbling** (fillers, restarts, stammering). If you meant funding, say so.

## 4. Recommended v1 architecture

```
Browser (Chrome/Edge/Android)
  ├─ live captions: Web Speech (free, display only)
  ├─ MediaRecorder: record each answer (Opus, about 1 MB per 10 min)
  ├─ Web Audio: loudness/pause track, time to first word, pitch spread
  └─ upload the answer audio when the student submits
Next.js API (Vercel)
  ├─ STT provider interface ─→ bake-off winner (Sarvam / AssemblyAI / Deepgram)
  ├─ fluency metrics from word timings and the verbatim transcript
  ├─ LLM provider interface
  │    ├─ follow-up turn: fast, cheap model (Haiku 5.5 or Flash-Lite)
  │    └─ report: rubric scorer (cheap model if the test shows parity, else Sonnet 5.5)
  └─ Supabase: users, colleges, interviews, metrics (audio deleted after 30 days)
```

Estimated cost per 10-minute interview: STT ₹3–5, LLM ₹0.5–9, TTS ₹0, so **about ₹4–15**. A ₹500/month cap covers roughly 35–120 interviews. Charging a college even ₹50–100 per student per month covers this many times over.

## 5. Competitors

| Product | What it does well | Price | Gap we can fill |
|---|---|---|---|
| Final Round AI | Broad tool, live interview "copilot", reports on fillers, pace and structure | About $25–150/month | US-priced, not built for Indian campus formats (TCS NQT etc.) |
| Yoodli | Best delivery analytics (pace, fillers, eye contact) | Free tier; about $17–30/month | Generic, no Indian placement question bank |
| Huru | AI video interviewer, clarity/pace/filler/confidence feedback | Unclear | Generic |
| Google Interview Warmup | Free, keyword themes | Free | No delivery feedback; status unclear |
| InterviewPhodo and student or academic projects | Indian B.Tech focus | Varies | Mostly prototypes, no placement-officer (TPO) dashboard |

Our edge: Indian English fluency signals tuned for local fillers, company-pattern question sets, and **a TPO dashboard across the college**. Paid competitors also cost far more than what an Indian college pays per student.

## 6. Test plan before we commit (about 1 week, under ₹500)

**Test set:** cofounders and friends from at least 5 states record 40 answers (HR, technical, project) of 60–90 s each through the app. Hand-transcribe each one **word for word, keeping every um, repeat and restart**.

| Test | Metric | Pass bar |
|---|---|---|
| STT accuracy | WER on clean words | Under 10% |
| Filler and restart detection | Recall and precision against the hand labels | Recall above 70% |
| STT speed | Seconds from submit to transcript | Under 4 s for a 90 s answer |
| LLM scoring agreement | 2 humans (one ideally a TPO or trainer) score 40 answers; compare with the model | Within ±1 point on most answers |
| LLM consistency | Score every answer 3 times | Spread of 1 point or less |
| Follow-up quality | Blind human rating of follow-ups | At least 80% "sensible" |
| Cost | Actual bill per interview | Under ₹15 |

Candidates: STT = Sarvam, AssemblyAI, Deepgram, gpt-4o-mini-transcribe, plus local Whisper as a free baseline. LLM = Haiku 5.5, Sonnet 5.5, Gemini Flash-Lite, Sarvam 105B. Accounts and paid calls need your approval.

## Sources
- Sarvam pricing: https://docs.sarvam.ai/api-reference-docs/getting-started/pricing · Saaras v3: https://sarvam.ai/blogs/asr · Business Standard: https://business-standard.com/technology/tech-news/saaras-v3-beats-gemini-gpt-4o-on-indian-speech-benchmarks-says-sarvam-ai-126021200384_1.html
- Svarah benchmark: https://arxiv.org/pdf/2305.15760
- AssemblyAI filler words: https://www.assemblyai.com/docs/pre-recorded-audio/filler-words · Deepgram: https://developers.deepgram.com/docs/filler-words
- CrisperWhisper: https://arxiv.org/pdf/2408.16589 · https://huggingface.co/nyrahealth/CrisperWhisper
- Gemini pricing: https://ai.google.dev/gemini-api/docs/pricing · deprecation report: https://www.morphllm.com/gemini-api-pricing
- OpenAI pricing: https://developers.openai.com/api/docs/pricing
- RunPod: https://docs.runpod.io/serverless/pricing · https://www.runpod.io/gpu-instance/pricing
- Confidence research: https://arxiv.org/pdf/1504.03425 · https://educationaldatamining.org/EDM2024/proceedings/2024.EDM-industry.63/2024.EDM-industry.63.pdf
- Competitors: https://dev.to/fourleaf/best-ai-interview-prep-tools-in-2026-10-compared-1h1e · https://www.g2.com/products/final-round-ai/reviews · https://www.finalroundai.com/blog/yoodli-alternatives
- Claude prices: Anthropic model table (cached 3 Nov 2026)
