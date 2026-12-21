/**
 * Brand copy in one place (the brand book is docs/BRAND.md: change both together).
 * Used by the landing page, the "Our story" page, the footer and metadata.
 */

export const TAGLINE = "See where you stand. Walk in ready.";
export const SIGN_OFF = "Walk in ready.";

export const PURPOSE = "Every graduate deserves to know where they stand before the interview that decides their first job, not after it.";
export const MISSION = "Give every graduate in India, from any college and any stream, an honest reading of their placement readiness and a clear way to close the gap.";
export const VISION = "A first job that depends on preparation, not on which college you went to or who you know.";

/** The brand story (StoryBrand): problem, the third-eye idea, the promise. */
export const STORY = {
  problem:
    "Every placement season, lakhs of graduates walk into interviews without knowing where they stand. They find out when the result comes, and the result never says why. Students at a few colleges get mock panels, alumni and seniors to guide them. Most get a question bank and hope.",
  idea: "In Indian tradition, the third eye, trinetra, sees what ordinary sight misses. That is what we set out to build: a third eye for your preparation. Two eyes see what you know: your aptitude and your domain. The third sees how you come across, out loud, in an interview built from your own resume.",
  promise: "TRINETRA reads all three, tells you honestly where you stand, and gives you a plan to close the gap before the day that counts.",
  /** The promise for pages where the three readings have not been introduced yet. */
  promiseShort:
    "TRINETRA reads what recruiters read: how you think, what you know and how you come across. It tells you honestly where you stand, and gives you a plan to close the gap before the day that counts.",
};

/** The three readings, matching the three segments of the mark. */
export const EYES = [
  { id: "aptitude", title: "Aptitude", line: "How you think" },
  { id: "domain", title: "Domain", line: "What you know" },
  { id: "interview", title: "Interview", line: "How you come across" },
] as const;

/** Brand values, each with the promise a student can hold us to. */
export const VALUES = [
  {
    title: "Honest, never harsh",
    body: "We tell you the truth about a score, and we always say what to do next. Strengths come first, and every weak spot has a fix beside it.",
  },
  {
    title: "Personal, not generic",
    body: "Nothing is a template. Emma's questions come from your own resume and your scores, and your plan aims at the job you want.",
  },
  {
    title: "Open to every graduate",
    body: "Engineering, business, commerce, arts and science, from any college. Indian English is welcome, and your accent is never judged.",
  },
  {
    title: "Fair with your money and data",
    body: "Pay once for what you use, with no subscription or auto-debit. Your resume and scores are yours: only you can see them, and you can download or delete them.",
  },
] as const;

/** The three message pillars (messaging house). */
export const PILLARS = [
  { title: "See clearly", body: "An adaptive diagnostic, a domain test for your role, a resume check and an honest review, on one 0-100 scale." },
  { title: "Practise for real", body: "Spoken interviews with Emma, built from your resume, with a word-for-word report and a strong answer for every question." },
  { title: "Improve every week", body: "A plan up to your interview date. Your recent scores count most, so you can see yourself getting better." },
] as const;
