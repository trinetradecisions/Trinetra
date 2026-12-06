# TRINETRA brand positioning

How TRINETRA should be understood by students, colleges and recruiters, using Keller's Customer-Based Brand Equity (CBBE)
pyramid and Kapferer's Brand Identity Prism. Product decisions that follow from it are marked **→ product**.

## 1. Positioning statement

> For graduates of every stream in India who are preparing for campus and off-campus hiring, **TRINETRA is the placement
> readiness benchmark** that shows exactly where you stand (aptitude, your domain, and how you speak in an interview) and what
> to fix next. Unlike test-series sites that only hand back a score, TRINETRA reads three ways at once (the "three eyes"):
> a diagnostic, a live voice interview built from your own resume, and an honest review with a plan.

- **Frame of reference:** campus employability assessments and placement-prep platforms.
- **Category name we own:** *placement readiness* (a measurement), not *test practice* (a commodity).
- **Name and mark:** Trinetra, the third eye that sees what others miss. The three hexagonal segments of the mark are the three
  readings: aptitude, domain and interview.

## 2. Points of parity and points of difference

**Points of parity** are what students and placement officers expect from any credible campus assessment, the kind they have met
in AMCAT, eLitmus or CoCubes style drives. Without these TRINETRA is not considered at all.

| Parity expectation | How TRINETRA meets it |
|---|---|
| Standard sections: quantitative, logical, verbal | Stage 1 covers all three plus situational judgement |
| Role or domain module | Stage 2 routes to one of five tracks (software, core engineering, business, finance, people) |
| Timed, proctored-feeling conditions | Hard countdown per stage, enforced by the server; refresh-safe resume; no going back |
| A score employers understand | 0–100 scale where 50 is a typical campus pass level, plus **percentile** against other TRINETRA students |
| Fair, comparable results | Adaptive IRT scoring, so a hard paper and an easy paper land on the same scale |

**Points of difference** are what TRINETRA alone can claim, and they must be strong, favourable and unique:

| Point of difference | Proof the product gives |
|---|---|
| **Integrated voice diagnostic.** A 15-minute spoken mock interview with Emma, built from the student's own resume, projects and scores. | Report with word-for-word answers, filler count, response time and a model answer for each question |
| **One readiness score that joins all three readings** | `readiness.diagnostic` + interview average set the interview level (Foundation, Standard, Stretch) |
| **Zero-repeat question engine** | `user_question_history`: a retake never shows a question the student has already seen until the bank is used up |
| **Every stream, not only engineers** | Commerce, arts, science and management students get their own track instead of a CS-only test |
| **Honest review with remedies** | "Your review": what you are good at, what to fix with concrete resources, roles that suit you, a 4-week plan |

> Coding: the voice interview has a code editor (2026-12-06) for one short coding question, which Emma reviews out loud.
> Claim "explain your code to an interviewer", not a coding test platform; stages 1-2 stay MCQ-only.

## 3. Keller's CBBE pyramid

| Level | Question the student asks | Objective | **→ product** |
|---|---|---|---|
| **Salience** (identity) | "Who are you?" | Be the first name that comes to mind for *placement readiness* across engineering, commerce, management and arts. Breadth: used before every drive. Depth: easy to recall when a drive is announced. | Public `/placement-test` explainer and landing page rank for "placement test", "aptitude test for freshers" by stream. A free first diagnostic needs no payment. College-level sharing (TPO dashboard, backlog). |
| **Performance** (meaning) | "What do you do?" | Reliable, accurate, fair measurement. | Server-side scoring, hard timer, resume after refresh, IRT scores, zero-repeat, correct answers and explanations after the test. Admin item statistics (pass rate, discrimination) keep the bank honest. |
| **Imagery** (meaning) | "Who uses you?" | Serious, calm, premium; the student who prepares properly. Not a coaching-centre poster. | Light glass UI, Unbounded + Hanken Grotesk, black three-eye mark, plain sentence-case copy, no hype words. |
| **Judgements** (response) | "What do I think of you?" | Quality, credibility, consideration and superiority. | Percentile against peers, "based on" footnote on every review, guidance-not-hiring-decision disclaimer, no inflated scores. |
| **Feelings** (response) | "How do you make me feel?" | Security and self-respect: *I know where I stand and what to do*. Not fear. | Every weak area is paired with a remedy and a time estimate; the verdict names strengths first. |
| **Resonance** (relationships) | "How much of a connection do we have?" | Loyalty (retake after a week of practice), attachment (*my* readiness), community (college cohorts) and active engagement (sharing a readiness card). | Score history and trend, readiness rising over retakes, the 4-week plan, and later TPO cohorts and shareable readiness cards. |

### Building self-efficacy (resonance)

Bandura's four sources of self-efficacy map onto features:

1. **Mastery experiences:** adaptive difficulty keeps the student near 50–70 % correct; retakes show measurable gains.
2. **Vicarious experience:** percentile and (later) anonymised cohort benchmarks ("students from your stream who reached 70…").
3. **Verbal persuasion:** Emma's warm, specific feedback; the review's evidence-backed strengths.
4. **Physiological state:** calm visual design, a visible but quiet timer, a resume banner that removes the fear of a dropped connection.

## 4. Kapferer's Brand Identity Prism

| Facet | | TRINETRA |
|---|---|---|
| **Physique** | sender, external | The three-segment eye mark in black; light glass panels; lapis, jade and kumkum accents; the radar chart; Emma's orb. |
| **Personality** | sender, internal | A calm, exacting mentor: honest, warm and precise, never loud. Speaks plainly, in Indian English. |
| **Culture** | bridge, internal | Merit through evidence. "Measure, then improve." Indian roots (*trinetra*, kumkum), global standard. |
| **Relationship** | bridge, external | Coach and benchmark: it tells you the truth, then stays with you for four weeks. |
| **Reflection** | recipient, external | The image of the user: a prepared graduate from any college, tier-2 or tier-3 included, who can stand next to anyone. |
| **Self-image** | recipient, internal | How users see themselves: "I know exactly where I stand, and I am getting better every week." |

## 5. Voice and guardrails

- Say *readiness*, *diagnostic*, *where you stand*. Avoid *crack*, *guaranteed*, *100 % placement*, *hack*.
- Never claim affiliation with, or equivalence of scores to, AMCAT, eLitmus, CoCubes or any employer. Say "campus drive pattern"
  or "the sections campus tests use", not "AMCAT score".
- Percentiles are against TRINETRA students only, and must say so.
- Every recommendation is framed as guidance, not a hiring decision.
- Data trust is part of the brand: no student data is shown to anyone but the student and authorised admins.

## 6. Measuring brand equity

| CBBE level | Metric (admin console) |
|---|---|
| Salience | Daily sign-ups, sign-ups by stream and college |
| Performance | Completion rate per stage, item discrimination, share of attempts ended by the timer |
| Judgements | Retake rate, review refreshes |
| Resonance | Weekly cohort retention (week 1–4), students with three or more sessions |
