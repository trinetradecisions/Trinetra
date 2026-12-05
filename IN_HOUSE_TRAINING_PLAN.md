# MockPanel: cheapest plan to build our own interview model

Date: 5 Dec 2026. This plan replaces the "HR round / technical round / company round" setup. The interview is now generated from **each student's profile, projects and scores**. We use APIs only at the start. Training happens locally, and each in-house piece replaces an API only once it **beats that API on our own test set**.

## 0. What "the interview model" actually is

It is four parts, not one. Each part is trained separately:

| Part | What it does | API to start with | What we train in-house |
|---|---|---|---|
| **A. Ears** (speech recognition, ASR) | Indian English speech to text, keeping um/uh and restarts | Sarvam / AssemblyAI (₹1,000 free Sarvam credit) | Fine-tuned Whisper-small |
| **B. Pronunciation and delivery** | Pace, pauses, fillers, clarity of words | None needed: rules and signal processing | Pronunciation scorer using phoneme alignment |
| **C. Brain** (LLM interviewer) | Plans questions from the profile, asks follow-ups, scores answers | Gemini free (dev only), then a cheap paid model for real students | LoRA fine-tune of a small open model (Qwen3 1.7B or 4B) |
| **D. Voice** (text-to-speech) | Speaks the questions | Browser voice (free) | Later: an Indian English voice (Chatterbox clone from a consenting cofounder) |

Being realistic: with ₹1L we **fine-tune existing open models**. Training a model from scratch costs crores, not lakhs. Fine-tuning is how almost every startup gets an "in-house model".

## 1. Total cost for the first 3 months: about ₹2–5k

| Item | Cost |
|---|---|
| Laptop RTX 3050 6GB: small fine-tunes, data preparation | ₹0 |
| Kaggle / Colab free GPUs for anything that doesn't fit in 6GB (Kaggle gives a free weekly GPU quota; check the current hours) | ₹0 |
| Hosting on Vercel free tier + Supabase free tier | ₹0 |
| APIs during building: Gemini free tier + Sarvam's ₹1,000 free credit | ₹0 |
| APIs for the pilot with real students (about 100–300 interviews/month, about ₹4–15 each) | ₹500–1,500/month |
| Domain name | about ₹800/year |
| Extra disk for datasets if needed (external 1 TB) | about ₹4k one-time, optional |

## 2. Phases

### Phase 0, weeks 1–2: personalised interview and a data pipeline (₹0)
- New inputs: resume (PDF/text), projects, skills, CGPA, aptitude/coding test scores, target role and company type.
- Interview planner: the LLM reads the profile and writes a plan of 8–10 questions:
  - a deep dive into the main project (why this stack, your own part, a hard bug, what you'd change)
  - fundamentals tied to the skills the student claims
  - more probing where scores are weak
  - 1–2 behavioural questions taken from the student's own experiences
- Follow-ups depend on the answer (vague → "give an example", wrong → probing question, strong → go deeper).
- **Record everything, with consent:** audio, transcripts, questions, scores. This is our training data and our moat. Add a consent screen (under the DPDP Act, students must agree and be able to delete their data).
- **Human correction tool:** a simple admin page where we fix transcripts and adjust scores. Each correction becomes a training label.

### Phase 1, weeks 2–6: the Ears (ASR) (₹0)
- **Data:**
  - **NPTEL2020** (AI4Bharat): about 15,700 hours of Indian-accented English lecture audio, CC-BY-4.0, so commercial use is allowed. The transcripts are noisy, so **take only a clean subset of 50–100 hours**. Don't download it all.
  - **Our own recordings** from Phase 0, hand-corrected. These matter most: real students in interview conditions.
  - **Svarah** (AI4Bharat): 9.6 hours from 117 speakers in 19 states. Use it **only for testing**, never for training.
  - SPIRE-SIES: 170 hours of spontaneous Indian English, 23 hours transcribed. Access by request form.
- **Model:** Whisper-small (244M) fine-tuned with LoRA and 8-bit weights. It should fit in 6GB with a small batch size and gradient checkpointing, but that's not verified. If it doesn't fit, use a Kaggle GPU. Then add our filler and restart labels so it writes um/uh down instead of dropping them.
- **Switch rule:** our Whisper replaces the API only when its word error rate on Svarah *and* on our own test recordings is ≤ the API's, and it catches fillers at least as well.

### Phase 2, weeks 4–8: pronunciation and delivery (₹0)
- **Delivery signals** (no training needed): pace, long pauses, time to first word, filler rate, restarts, pitch spread. These come from word timings and browser audio.
- **Pronunciation:**
  - Line the audio up against the expected words with a forced aligner (Montreal Forced Aligner or a wav2vec2 model), then compute a "goodness of pronunciation" score for each word.
  - Data from IISc SPIRE Lab: **voisTUTOR**, 14 hours of Indian learner English rated for pronunciation and intelligibility, and **Indic TIMIT**, 80 Indian speakers, which comes with an **Indian English pronunciation dictionary**. Also **L2-ARCTIC** (includes Hindi speakers) and **IndicTTS English** (English read by native speakers of 22 Indian languages). All of these are by request or licence form, so we must check commercial-use terms before training on them.
  - **Important rule:** Indian English is a valid accent. Mark a word down only if it would be *hard to understand*, never because it isn't American or British. The Indic English dictionary is what makes this possible.

### Phase 3, weeks 6–12: the Brain (LLM)
- **Most "context training" is not training.** We put the student's profile, resume, the question bank and the company patterns into the prompt (retrieval). That costs ₹0 and works from day 1.
- **Fine-tuning** teaches the *style*: probing like a real campus interviewer, short follow-ups, scoring that matches a strict rubric.
  - Model: Qwen3-1.7B (fits comfortably) or Qwen3-4B with QLoRA via Unsloth. 4B on 6GB is tight and unverified; use Kaggle if it doesn't fit. Both are Apache-2.0, so commercial use is allowed.
  - Training data: our corrected real interviews from Phase 0, plus interview scripts written by the cofounders, plus question and answer sets reviewed by TPOs or trainers.
  - ⚠️ **Don't train on API outputs without checking the terms.** Most commercial LLM APIs (Gemini, OpenAI, Claude) restrict using their outputs to build competing models. Synthetic data should come from open-weight models (Apache/MIT licence) or from people.
- **Serving cost warning:** running our own model for real users needs a GPU server, about ₹70k/month if always on. Keep the API in production until monthly volume makes our own server cheaper. Until then, the in-house model is our test and research track.

### Phase 4, after month 3: Voice
- Keep the browser voice. Later, use Chatterbox (already installed on A:) to clone an Indian English voice from a cofounder who records consent. Only do this when there's a server to run it.

## 3. Test set: built once, used to judge every switch
- 40–100 real answers from at least 5 states, transcribed word for word (keeping um, repeats and restarts) and scored by 2 people.
- Measured for every candidate (API or ours): word error rate, filler recall, agreement with human scores, score consistency across repeat runs, speed, ₹ per interview.

## 4. First 14 days, concretely
1. Rework the app: profile, resume, scores → personalised plan → adaptive follow-ups (Phase 0).
2. Add answer audio recording, a consent screen and Supabase storage.
3. Cofounders and friends do 20+ mock interviews. This starts the test set.
4. Request access to voisTUTOR, Indic TIMIT, L2-ARCTIC and IndicTTS, and read each licence.
5. Download a 20-hour NPTEL2020 sample and run a first trial fine-tune of Whisper-small on the laptop. This needs your OK before downloading.

## Sources
- NPTEL2020: https://github.com/AI4Bharat/NPTEL2020-Indian-English-Speech-Dataset · https://zenodo.org/records/4596748
- Svarah: https://github.com/AI4Bharat/Svarah · https://arxiv.org/pdf/2305.15760
- SPIRE-SIES: https://arxiv.org/pdf/2312.00698
- voisTUTOR / Indic TIMIT (IISc SPIRE Lab): https://spire.ee.iisc.ac.in/assets/PDFs/papers_pdf/Chiranjeevi_COCOSDA_2019.pdf · https://spire.ee.iisc.ac.in/assets/PDFs/papers_pdf/Priyanshi_Chiranjeevi_O-COCOSDA_2022.pdf
- L2-ARCTIC: https://psi.engr.tamu.edu/l2-arctic-corpus/ · IndicTTS: https://www.iitm.ac.in/donlab/indictts/database
- Unsloth + Qwen: https://qwen.readthedocs.io/en/latest/training/unsloth.html · 8 GB QLoRA report: https://techwithsergiu.github.io/qwen-qlora-train
- Costs and vendors: see ARCHITECTURE_BENCHMARK.md
