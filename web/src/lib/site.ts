/**
 * Site-wide SEO constants and the JSON-LD helper.
 * Set NEXT_PUBLIC_SITE_URL to the real domain in production: canonical URLs, Open Graph, the sitemap and robots.txt use it.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  // On Vercel, fall back to the project's production domain (e.g. trinetra-ochre.vercel.app) so canonical and OG URLs are right.
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3107")
).replace(/\/$/, "");
export const SITE_NAME = "TRINETRA";
export { TAGLINE as SITE_TAGLINE } from "./brand";
export const SITE_DESCRIPTION =
  "See where you stand for placements, then walk in ready. For engineering, business, commerce, arts and science graduates: a free adaptive aptitude and situational judgement test, a domain test for your target role, and spoken mock interviews with Emma, built from your own resume, with honest feedback.";

/** Public, indexable pages (everything else is behind sign-in and marked noindex). */
export const PUBLIC_PATHS = ["/", "/placement-test"] as const;

/** Schema.org nodes shared by every public page. */
export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#org`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/icon.svg`,
};

/** Serialise JSON-LD safely: "<" is escaped so a string can never close the script tag (Next.js JSON-LD guide). */
export function jsonLdHtml(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\u003c") };
}
