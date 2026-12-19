/*
 * Prices and what each purchase gives. Safe to import in the browser.
 *
 * Owner's rule (2026-12-18): at least 25% profit on every sale after 15-20% of revenue goes to marketing.
 * Only voice interviews are metered: they are the one thing that costs real money per use (Gemini + voice).
 * Tests, the game round, dream job, plan and the resume check stay free (the resume check is rate-limited).
 *
 * No auto-renewal anywhere: the monthly and season passes are one-time payments for a fixed number of days, so there
 * are no e-mandates (RBI recurring-payment rules) and nothing to cancel. Run `npx tsx scripts/margins.mts` after any
 * change: it fails if a product drops under the profit rule.
 */

export type ProductId = "pack-1" | "pack-3" | "pack-5" | "pack-10" | "pass-30" | "pass-90";

export interface Product {
  id: ProductId;
  name: string;
  /** Price in whole rupees, as charged (inclusive of GST if the seller is ever GST-registered). */
  price: number;
  /** Voice interviews included. */
  interviews: number;
  /** Days the purchase stays valid. */
  days: number;
  kind: "pack" | "pass";
  blurb: string;
  highlight?: boolean;
}

/** The four packs are the owner's bundles (decided 2026-12-06; Single ₹49 → ₹59 and Season ₹249 → ₹279 on 2026-12-18 to keep 25% profit);
 *  the two passes were added 2026-12-18 ("add all types"). */
export const PRODUCTS: Product[] = [
  { id: "pack-1", name: "Single", price: 59, interviews: 1, days: 180, kind: "pack", blurb: "One voice mock interview, to try a full session." },
  { id: "pack-3", name: "Starter", price: 99, interviews: 3, days: 180, kind: "pack", blurb: "3 voice mock interviews. Use them within 6 months." },
  { id: "pack-5", name: "Placement", price: 149, interviews: 5, days: 180, kind: "pack", blurb: "5 voice mock interviews. Use them within 6 months.", highlight: true },
  { id: "pack-10", name: "Season", price: 279, interviews: 10, days: 180, kind: "pack", blurb: "10 voice mock interviews. Use them within 6 months." },
  { id: "pass-30", name: "Monthly pass", price: 299, interviews: 10, days: 30, kind: "pass", blurb: "Up to 10 voice interviews in 30 days, for the final push. No auto-renewal." },
  { id: "pass-90", name: "3-month pass", price: 599, interviews: 20, days: 90, kind: "pass", blurb: "Up to 20 voice interviews over 3 months of placement season. No auto-renewal." },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id) ?? null;

/** Every student gets one free 5-minute taster interview (3 questions, at most one follow-up, a short report), used
 *  only after any paid interviews. About ₹3 of AI cost, against about ₹12 for a full interview. */
export const FREE_INTERVIEWS = 1;
export const TASTER = { questions: 3, followUps: 1, minutes: 5 };

/**
 * Free-plan limits, for good (owner decision 2026-12-19): 1 resume check and 1 target job (a job description read
 * and turned into its own plan). A paid pack or pass removes them (lib/free-limits.ts, migration 11).
 */
export const FREE_LIMITS = { "resume-check": 1, "target-job": 1 } as const;
export type LimitedFeature = keyof typeof FREE_LIMITS;

/** Cost assumptions behind the prices (owner can change these). */
export const COSTS = {
  /**
   * One 15-minute voice interview, GST included (estimate of 2026-12-18; replace with the measured figure from the
   * ops console's cost card once real interviews have run):
   *   Emma's voice: about 2,800 characters at Sarvam's ₹2 per 1,000 (pay as you go)  ≈ ₹6.6
   *   Gemini Flash-Lite: interview plan and about 12 replies ≈ ₹2.1, listening to about 12 answers ≈ ₹1.5,
   *   the report ≈ ₹0.8, hedging and retries ≈ ₹0.6                                     ≈ ₹5.0
   * ₹12 leaves a little room. On Sarvam's Business rate (₹1.60) the voice is ≈ ₹5.3 and an interview ≈ ₹10.3.
   */
  perInterview: 12,
  /** The same with Sarvam's Business plan rate (₹1.60 per 1,000 characters; ₹1,99,999 a month prepaid). */
  perInterviewBusinessVoice: 10.5,
  /** Razorpay: 2% + 18% GST on the fee. */
  gateway: 0.0236,
  /** Marketing budget as a share of revenue (owner: 15-20%; the top of the range). */
  marketing: 0.2,
  /** Fixed costs (Vercel Pro, Supabase Pro, domain: about ₹4,000/month) charged to each sale: ₹15, plus ₹10 for each
   *  extra month a pass runs (a pass keeps a student active, and using the site, for longer). */
  fixedPerSale: 15,
  fixedPerExtraPassMonth: 10,
  /** GST on our own price if the seller registers (needed above ₹20 lakh a year of services, or by choice). */
  gst: 0.18,
  minProfit: 0.25,
};

/** Profit on one sale if the student uses every interview (the worst case for us). */
export function margin(p: Product, gstRegistered = false, per = COSTS.perInterview) {
  const net = gstRegistered ? p.price / (1 + COSTS.gst) : p.price;
  const cost = p.interviews * per + p.price * COSTS.gateway + p.price * COSTS.marketing + COSTS.fixedPerSale + (p.kind === "pass" ? COSTS.fixedPerExtraPassMonth * (Math.ceil(p.days / 30) - 1) : 0);
  const profit = net - cost;
  return { net: Math.round(net), cost: Math.round(cost), profit: Math.round(profit), share: profit / p.price };
}

export const perInterview = (p: Product) => Math.round((p.price / p.interviews) * 10) / 10;
