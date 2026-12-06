/**
 * ATS resume check: the rule-based part (no AI, no I/O, so it is fast, free and testable).
 *
 * An applicant tracking system first turns the PDF into plain text, then looks for standard sections, contact details
 * and the keywords of the job. These rules look at the same plain text the ATS would get (pdf-parse output) and score:
 *   parse     can the text be read at all, length, page count
 *   sections  education, skills, projects/experience, email, phone
 *   content   bullets, numbers, action verbs, weak phrases, plus Indian fresher checks (marks, personal details)
 *   keywords  share of the role's (or job description's) keywords found, must-haves weighted 3:1
 */

export type AtsLevel = "critical" | "warn" | "tip";
export type AtsArea = "parse" | "sections" | "content" | "keywords" | "india";

export interface AtsIssue {
  id: string;
  level: AtsLevel;
  area: AtsArea;
  title: string;
  fix: string;
}

export interface KeywordSet {
  label: string;
  source: "jd" | "role";
  must: string[];
  nice: string[];
}

export interface KeywordResult extends KeywordSet {
  score: number;
  matched: string[];
  missing: string[];
  niceMatched: string[];
  niceMissing: string[];
}

export interface AtsRead {
  pages: number;
  words: number;
  email: string | null;
  phone: string | null;
  links: string[];
  sections: string[];
  bullets: number;
  /** First part of the text exactly as the ATS sees it. */
  preview: string;
}

export interface TextAnalysis {
  readable: boolean;
  read: AtsRead;
  parts: { parse: number; sections: number; content: number };
  issues: AtsIssue[];
  /** Bullet lines found (for the AI to pick rewrites from). */
  bulletLines: string[];
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

const SECTION_PATTERNS: [string, RegExp][] = [
  ["Summary", /^(professional\s+)?(summary|objective|career objective|profile|about me|profile summary)$/],
  ["Education", /^(education(al)?(\s+(details|qualifications?|background))?|academic(s| details| qualifications?| background)?|qualifications?|scholastic)$/],
  ["Skills", /^((technical|key|core|professional|it|computer|soft)\s+)?(skills?|skill set|competenc(y|ies)|expertise|tools( and technologies)?)(\s+and\s+\w+)?$/],
  ["Experience", /^((work|professional|industry|relevant)\s+)?(experience|internships?|employment( history)?|work history)(\s+and\s+\w+)?$/],
  ["Projects", /^((academic|key|major|personal|technical)\s+)?projects?(\s+and\s+\w+)?$/],
  ["Certifications", /^(certifications?|certificates?|courses|training|licen[cs]es)(\s+and\s+\w+)?$/],
  ["Achievements", /^(achievements?|awards?|honou?rs|accomplishments|extra.?curricular( activities)?|activities|positions? of responsibility|leadership|co.?curricular( activities)?)(\s+and\s+[\w ]+)?$/],
];

const BULLET = /^\s*([•●▪◦➢➤►✓✔\-*–·]|\d{1,2}[.)])\s+/;
const ACTION_VERBS = new Set(
  (
    "achieved analysed analyzed automated boosted built calculated collaborated conducted coordinated created cut debugged " +
    "delivered designed developed drafted drove engineered established evaluated executed generated grew handled identified " +
    "implemented improved increased initiated integrated introduced launched led maintained managed mentored migrated modelled " +
    "modeled negotiated optimised optimized organised organized planned prepared presented processed produced programmed " +
    "published raised reconciled redesigned reduced researched resolved reviewed saved scaled secured simplified sold solved " +
    "streamlined supervised supported surveyed taught tested trained translated won wrote audited filed forecast forecasted " +
    "budgeted onboarded recruited interviewed sourced screened scheduled pitched closed converted acquired"
  ).split(" "),
);
const WEAK = ["responsible for", "worked on", "helped with", "assisted in", "involved in", "duties included", "tasked with", "participated in"];
const GENERIC_OBJECTIVE = /(seeking|looking for) a (challenging|dynamic|reputed|good)|utili[sz]e my (skills|knowledge)|growth of the organi[sz]ation|work in a (challenging|dynamic)/i;
const PERSONAL = /\b(date of birth|d\.?\s?o\.?\s?b\.?|father'?s name|mother'?s name|marital status|religion|caste|nationality|languages known|hobbies)\b/i;

const words = (s: string) => s.split(/\s+/).filter(Boolean);
const letters = (s: string) => s.replace(/[^\p{L}]/gu, "").length;

/** Text that is mostly symbols or (cid:NN) tokens means fancy fonts, icons or columns the ATS could not decode. */
function garbledShare(text: string) {
  const cid = (text.match(/\(cid:\d+\)/g) ?? []).length * 8;
  const odd = (text.match(/[^\p{L}\p{N}\s.,;:()'"/&%+#@\-–—•●▪◦➢➤►✓✔*·|_!?₹$[\]{}=<>~`^\\’‘“”…]/gu) ?? []).length;
  return text.length ? (cid + odd + (text.match(/�/g) ?? []).length * 5) / text.length : 0;
}

/** An Indian mobile number in any common grouping: +91 98765 43210, 098765-43210, 9876543210 ... */
function findPhone(text: string): string | null {
  for (const m of text.match(/\+?\(?\d[\d\s().-]{8,17}\d/g) ?? []) {
    let d = m.replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    if (/^[6-9]\d{9}$/.test(d)) return m.trim();
  }
  return null;
}

function headingOf(line: string): string | null {
  const t = line
    .toLowerCase()
    .replace(/[^a-z\s&]/g, " ")
    .replace(/&/g, "and")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || t.length > 42) return null;
  for (const [name, re] of SECTION_PATTERNS) if (re.test(t)) return name;
  return null;
}

/** A number that is a result (%, ₹, counts, multipliers), not just a year or a date. */
const hasMetric = (s: string) => /(\d+(\.\d+)?\s*(%|x\b|\+|k\b|lakh|crore|cr\b|users|students|customers|clients|hours|hrs|days|weeks|members|people|records|rows|requests|downloads|orders|leads|accounts|marks|rank))|([₹$]\s?\d)|\b(top|rank(ed)?)\s+\d+/i.test(s) || /\b(?!(19|20)\d\d\b)\d{2,}\b/.test(s.replace(/\b(19|20)\d\d\s*[-–]\s*(19|20)?\d\d\b/g, ""));

/**
 * Score what the ATS would read. `experienced` relaxes the one-page rule.
 * `track` adds track-specific tips (a GitHub link for software).
 */
export function analyseText(raw: string, pages: number, opts: { experienced?: boolean; track?: string } = {}): TextAnalysis {
  const text = raw.replace(/\r/g, "");
  const issues: AtsIssue[] = [];
  const add = (level: AtsLevel, area: AtsArea, id: string, title: string, fix: string) => issues.push({ id, level, area, title, fix });

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const wordCount = words(text).length;
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? null;
  const phone = findPhone(text);
  const links = [
    ...new Set(text.match(/(?<![@\w.])(?:https?:\/\/[^\s,|)]+|www\.[^\s,|)]+|(?:[a-z]{2,3}\.)?(?:linkedin|github)\.com\/[^\s,|)]+)/gi) ?? []),
  ].slice(0, 6);
  const sections = [...new Set(lines.map(headingOf).filter((s): s is string => !!s))];
  const bulletLines = lines.filter((l) => BULLET.test(l)).map((l) => l.replace(BULLET, "").trim()).filter((l) => words(l).length >= 4);
  const read: AtsRead = { pages, words: wordCount, email, phone, links, sections, bullets: bulletLines.length, preview: text.slice(0, 1600) };

  // ── parse
  const readable = letters(text) >= 250;
  if (!readable) {
    add("critical", "parse", "unreadable", "An ATS cannot read any text in this PDF", "It is a scanned image or a photo. Make the resume in Word or Google Docs and use File > Download > PDF, so the text can be selected.");
    return { readable, read, parts: { parse: 0, sections: 0, content: 0 }, issues, bulletLines: [] };
  }
  let parse = 100;
  const g = garbledShare(text);
  if (g > 0.03) {
    parse -= 40;
    add("critical", "parse", "garbled", "Part of your resume comes out as garbled symbols", "Fancy fonts, icon fonts or text inside graphics did not convert. Use a standard font (Calibri, Arial, Times New Roman) and plain text instead of icons.");
  } else if (g > 0.01) {
    parse -= 15;
    add("warn", "parse", "symbols", "Some icons or special symbols did not convert cleanly", "Replace icons (phone, mail, location) with plain words like \"Phone:\" and \"Email:\".");
  }
  const maxPages = opts.experienced ? 2 : 1;
  if (pages > maxPages) {
    parse -= pages > maxPages + 1 ? 30 : 15;
    add("warn", "parse", "pages", `Your resume is ${pages} pages long`, opts.experienced ? "Keep it to two pages at most." : "Freshers should fit on one page. Cut personal details, the declaration and older school activities first.");
  }
  if (wordCount < 200) {
    parse -= 20;
    add("warn", "parse", "short", `Only ${wordCount} words could be read`, "That is too thin for an ATS to match keywords. Describe each project and internship in 2-3 bullet points.");
  } else if (wordCount > (opts.experienced ? 1100 : 850)) {
    parse -= 10;
    add("tip", "parse", "long", `${wordCount} words is long for a recruiter's 30-second scan`, "Shorten bullets to one line each and drop anything not related to the role.");
  }

  // ── sections and contact
  let sec = 0;
  const has = (s: string) => sections.includes(s);
  if (has("Education")) sec += 25;
  else add("critical", "sections", "no-education", "No \"Education\" heading found", "Add a section headed exactly \"Education\". An ATS looks for standard headings and may skip creative ones.");
  if (has("Skills")) sec += 25;
  else add("critical", "sections", "no-skills", "No \"Skills\" heading found", "Add a \"Skills\" section listing tools and subjects as plain words, separated by commas. This is where most keyword matches come from.");
  if (has("Projects") || has("Experience")) sec += 30;
  else add("critical", "sections", "no-work", "No \"Projects\" or \"Experience\" heading found", "Add \"Projects\" (and \"Internships\" if you have any). Describe what you did in bullet points.");
  if (email) sec += 10;
  else add("critical", "sections", "no-email", "No email address could be read", "Put your email as plain text at the top, not inside an image or icon.");
  if (phone) sec += 10;
  else add("warn", "sections", "no-phone", "No phone number could be read", "Add your mobile number as plain text, for example +91 98765 43210.");
  if (!links.some((l) => /linkedin/i.test(l))) add("tip", "sections", "no-linkedin", "No LinkedIn profile link", "Recruiters often check LinkedIn. Add your profile URL next to your email.");
  if (opts.track === "software" && !links.some((l) => /github/i.test(l))) add("tip", "sections", "no-github", "No GitHub link", "For software roles, a GitHub link with your project code is strong proof. Add it at the top.");
  if (!has("Summary")) add("tip", "sections", "no-summary", "No short summary at the top", "Add 2 lines saying who you are and the role you want, using the job's own words.");

  // ── content
  let content = 100;
  const nb = bulletLines.length;
  if (nb < 3) {
    content -= 30;
    add("warn", "content", "few-bullets", "Your work is written as paragraphs, not bullet points", "Write each project or internship as 2-4 bullet points that start with a verb, for example \"Built ...\", \"Reduced ...\".");
  }
  if (nb >= 3) {
    const q = bulletLines.filter(hasMetric).length / nb;
    if (q < 0.25) {
      content -= 25;
      add("warn", "content", "no-numbers", `Only ${Math.round(q * 100)}% of your bullet points have a number`, "Add a result to your strongest bullets: how many users, how much time saved, marks, rank, % improvement. Only use numbers that are true.");
    } else if (q < 0.5) {
      content -= 10;
      add("tip", "content", "more-numbers", `${Math.round(q * 100)}% of your bullet points have a number`, "Aim for about half. Recruiters remember results, not tasks.");
    }
    const a = bulletLines.filter((b) => ACTION_VERBS.has(b.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, ""))).length / nb;
    if (a < 0.5) {
      content -= 15;
      add("tip", "content", "verbs", `${Math.round(a * 100)}% of your bullets start with an action verb`, "Start each bullet with a strong verb: Built, Designed, Analysed, Led, Reduced, Organised.");
    }
  }
  const lower = text.toLowerCase();
  const weak = WEAK.filter((w) => lower.includes(w));
  if (weak.length) {
    content -= 10;
    add("tip", "content", "weak", `Weak phrases: ${weak.map((w) => `"${w}"`).join(", ")}`, "Replace them with what you actually did: \"Responsible for testing\" becomes \"Tested 40 API endpoints ...\".");
  }
  const firstPerson = (text.match(/\b(I|my|me)\b/g) ?? []).length;
  if (firstPerson > 4) {
    content -= 5;
    add("tip", "content", "pronouns", "The resume uses \"I\" and \"my\" a lot", "Resumes drop the pronoun: write \"Built a dashboard\", not \"I built a dashboard\".");
  }

  // ── Indian fresher checks
  if (!/\b(c\.?g\.?p\.?a|cpi|sgpa|gpa|percentage|aggregate)\b|\b\d{2}(\.\d{1,2})?\s*%|\b\d(\.\d{1,2})?\s*\/\s*10\b/i.test(text)) {
    content -= 10;
    add("warn", "india", "no-marks", "No CGPA or percentage found", "Many campus and mass recruiters filter on marks. Write your CGPA (e.g. 7.8/10) or percentage next to each qualification.");
  }
  const tenth = /\b(10th|x\s?th|class\s?(x|10)|ssc|sslc|matric(ulation)?|secondary school|cbse\s*-?\s*x|icse)\b/i.test(text);
  const twelfth = /\b(12th|xii|class\s?(xii|12)|hsc|intermediate|inter\b|puc|senior secondary|higher secondary|diploma)\b/i.test(text);
  if (!opts.experienced && (!tenth || !twelfth))
    add("tip", "india", "school-marks", `Class ${!tenth && !twelfth ? "10 and 12" : !tenth ? "10" : "12"} marks are missing`, "Many mass recruiters check marks in class 10, class 12 (or diploma) and the degree. List each with the board, year and %.");
  if (PERSONAL.test(text))
    add("tip", "india", "personal", "Personal details found (date of birth, parents' names, religion, hobbies ...)", "An ATS ignores them and they take space from your projects. Keep only name, phone, email, city and links.");
  if (/\bdeclaration\b/i.test(text)) add("tip", "india", "declaration", "A \"Declaration\" section", "It is not needed on a modern resume. Remove it to save space.");
  if (GENERIC_OBJECTIVE.test(text))
    add("tip", "india", "objective", "Generic objective (\"seeking a challenging position ...\")", "Replace it with a 2-line summary that names the role and your strongest proof.");

  return { readable, read, parts: { parse: clamp(parse), sections: clamp(sec), content: clamp(content) }, issues, bulletLines: bulletLines.slice(0, 40) };
}

// ───────────────────────────── keywords

/** Spellings an ATS may treat as the same skill. Each group: first entry is the display name. */
const SYNONYMS: string[][] = [
  ["javascript", "js", "ecmascript"],
  ["typescript", "ts"],
  ["node.js", "nodejs", "node js", "node"],
  ["react", "react.js", "reactjs"],
  ["c++", "cpp"],
  ["c#", "csharp", "c sharp"],
  ["machine learning", "ml"],
  ["artificial intelligence", "ai"],
  ["data structures", "dsa", "data structures and algorithms"],
  ["object-oriented programming", "oop", "oops", "object oriented programming"],
  ["sql", "mysql", "postgresql", "postgres", "sql server", "oracle sql", "pl/sql", "sqlite"],
  ["dbms", "database management", "database management systems"],
  ["excel", "ms excel", "microsoft excel", "advanced excel"],
  ["powerpoint", "ms powerpoint", "ppt", "microsoft powerpoint"],
  ["ms office", "microsoft office", "ms-office"],
  ["power bi", "powerbi"],
  ["tally", "tally erp", "tally prime", "tally erp 9"],
  ["gst", "goods and services tax"],
  ["customer service", "customer support", "customer care"],
  ["communication", "communication skills", "verbal communication", "written communication"],
  ["rest api", "rest apis", "restful", "rest"],
  ["html", "html5"],
  ["css", "css3"],
  ["git", "github", "gitlab"],
  ["autocad", "auto cad"],
  ["financial modelling", "financial modeling"],
  ["digital marketing", "online marketing"],
  ["seo", "search engine optimisation", "search engine optimization"],
  ["crm", "salesforce", "zoho crm", "hubspot"],
  ["recruitment", "recruiting", "talent acquisition", "hiring"],
  ["data analysis", "data analytics", "analytics"],
  ["accounts payable", "ap"],
  ["accounts receivable", "ar"],
];
const SYN = new Map<string, string[]>();
for (const g of SYNONYMS) for (const k of g) SYN.set(k, g);

const norm = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9+#./&' -]/g, " ")
    .replace(/\s+/g, " ")} `;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function cleanKeyword(k: string) {
  return k.toLowerCase().replace(/\s+/g, " ").replace(/^[^a-z0-9+#.]+|[^a-z0-9+#]+$/g, "").trim().slice(0, 40);
}

/** Does the resume contain this keyword (or a known spelling of it) as a whole word or phrase? */
export function hasKeyword(normText: string, keyword: string) {
  const k = cleanKeyword(keyword);
  if (!k) return false;
  const variants = SYN.get(k) ?? [k];
  return variants.some((v) => {
    // Plurals count ("reports" for "report"), and a phrase may have up to two words in between
    // ("GST return filing" matches "gst filing"), the way people actually write.
    const body = v
      .split(" ")
      .map((w) => `${esc(w)}${/[a-z]$/.test(w) ? "(?:s|es)?" : ""}`)
      .join("(?:\\s+[a-z0-9+#.&'/-]+){0,2}\\s+");
    return new RegExp(`(^|[^a-z0-9+#])${body}(?=$|[^a-z0-9+#])`).test(normText);
  });
}

export function matchKeywords(text: string, set: KeywordSet): KeywordResult {
  const t = norm(text);
  const uniq = (a: string[]) => [...new Set(a.map(cleanKeyword).filter(Boolean))];
  const must = uniq(set.must).slice(0, 15);
  const nice = uniq(set.nice).filter((k) => !must.includes(k)).slice(0, 12);
  const matched = must.filter((k) => hasKeyword(t, k));
  const niceMatched = nice.filter((k) => hasKeyword(t, k));
  const m = must.length ? matched.length / must.length : 1;
  const n = nice.length ? niceMatched.length / nice.length : m;
  return {
    ...set,
    must,
    nice,
    score: clamp(100 * (0.75 * m + 0.25 * n)),
    matched,
    missing: must.filter((k) => !matched.includes(k)),
    niceMatched,
    niceMissing: nice.filter((k) => !niceMatched.includes(k)),
  };
}

/** Typical entry-level keywords per track, used when the AI is unavailable. */
export const FALLBACK_KEYWORDS: Record<string, { must: string[]; nice: string[] }> = {
  software: {
    must: ["data structures", "object-oriented programming", "sql", "dbms", "git", "java", "python"],
    nice: ["javascript", "html", "css", "rest api", "react", "linux", "operating systems", "computer networks"],
  },
  core: {
    must: ["autocad", "ms office", "quality", "safety", "manufacturing", "excel"],
    nice: ["solidworks", "matlab", "plc", "six sigma", "lean", "catia", "maintenance"],
  },
  business: {
    must: ["excel", "communication", "market research", "sales", "presentation", "data analysis"],
    nice: ["powerpoint", "crm", "digital marketing", "negotiation", "google analytics", "power bi"],
  },
  finance: {
    must: ["excel", "tally", "gst", "accounting", "financial statements", "reconciliation"],
    nice: ["taxation", "audit", "financial modelling", "power bi", "sap", "accounts payable", "tds"],
  },
  people: {
    must: ["recruitment", "communication", "excel", "onboarding", "employee engagement", "hr policies"],
    nice: ["payroll", "labour laws", "hrms", "training", "ms office", "screening"],
  },
};

export const SCORE_WEIGHTS = { parse: 0.25, sections: 0.15, content: 0.2, keywords: 0.4 } as const;

export function overallScore(parts: { parse: number; sections: number; content: number }, keywords: number | null, readable: boolean) {
  if (!readable) return 5;
  const k = keywords ?? 0;
  return clamp(parts.parse * SCORE_WEIGHTS.parse + parts.sections * SCORE_WEIGHTS.sections + parts.content * SCORE_WEIGHTS.content + k * SCORE_WEIGHTS.keywords);
}

export const scoreBand = (s: number) => (s >= 75 ? "Strong" : s >= 55 ? "Fair" : "Weak") as "Strong" | "Fair" | "Weak";

/** True if `snippet` really appears in the resume text (whitespace and bullets ignored). Guards AI rewrites. */
export function appearsIn(text: string, snippet: string) {
  const f = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const s = f(snippet);
  return s.length >= 12 && f(text).includes(s.slice(0, Math.min(s.length, 60)));
}
