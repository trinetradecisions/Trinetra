import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/PublicShell";
import JsonLd from "@/components/JsonLd";
import { Badge, ButtonLink, RadarChart } from "@/components/ui";
import { STREAM_LABEL, TRACK_LABEL, TRACKS } from "@/lib/db";
import { STORY, TAGLINE, VALUES } from "@/lib/brand";
import { ORGANIZATION, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/*
 * Public landing page. Fully static (no cookies, no per-user data) so it is prerendered and served from the CDN:
 * best TTFB/LCP for SEO. Signed-in visitors who click "Sign in" are sent to /dashboard by the proxy.
 */

const EYES = [
  {
    n: "1",
    title: "Aptitude",
    line: "How you think",
    body: "Quantitative, logical, verbal and situational judgement. Twenty adaptive questions find your level in about 15 minutes.",
  },
  {
    n: "2",
    title: "Domain",
    line: "What you know",
    body: "Routed by the role you want: technical questions for software and core engineering, short business, finance or people cases for everyone else.",
  },
  {
    n: "3",
    title: "Interview",
    line: "How you come across",
    body: "Emma interviews you out loud on your own resume. Your diagnostic sets how hard she pushes, and the report shows exactly what to fix.",
  },
];

const FAQ = [
  {
    q: "Is TRINETRA only for engineering students?",
    a: "No. It works for engineering, business, commerce, arts and science graduates. After the common aptitude stage, the domain test and the interviewer follow your target role.",
  },
  {
    q: "What is a situational judgement test?",
    a: "Short workplace scenarios where you choose the most effective response. Recruiters use them to judge ownership, teamwork, integrity and communication, the same things a CAR or STAR interview answer should show.",
  },
  {
    q: "How does the test adapt?",
    a: "Each answer updates an estimate of your ability, and the next question is picked to match it. A short test still measures your level accurately, with no negative marking.",
  },
  {
    q: "Does my score change the mock interview?",
    a: "Yes. Your diagnostic score sets the interview level (Foundation, Standard or Stretch). After a few interviews, your interview scores count more.",
  },
  {
    q: "Is it free?",
    a: "The diagnostic, game round, weekly plan, one target job with its skill gap, one resume check and a 5-minute voice interview taster are free. Full 15-minute voice interviews come in one-time packs from ₹59, with no subscription or auto-debit.",
  },
  {
    q: "Is my resume safe?",
    a: "Your PDF is stored in a private bucket that only your account can read. Every table is protected by row-level security, and scores are written only by the server.",
  },
];

const EXAMPLE_RADAR = [
  { label: "Quant", value: 62 },
  { label: "Logical", value: 71 },
  { label: "Verbal", value: 58 },
  { label: "Judgement", value: 77 },
  { label: "Domain", value: 54 },
  { label: "Interview", value: 66 },
];

export default function Landing() {
  return (
    <div className="min-h-dvh">
      <JsonLd
        data={{
          "@graph": [
            ORGANIZATION,
            { "@type": "WebSite", "@id": `${SITE_URL}/#site`, url: SITE_URL, name: SITE_NAME, inLanguage: "en-IN", publisher: { "@id": `${SITE_URL}/#org` } },
            {
              "@type": "WebApplication",
              name: SITE_NAME,
              url: SITE_URL,
              applicationCategory: "EducationalApplication",
              operatingSystem: "Any (web browser)",
              description: SITE_DESCRIPTION,
              offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
              audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: "Final-year students and recent graduates in India" },
              publisher: { "@id": `${SITE_URL}/#org` },
            },
            {
              "@type": "FAQPage",
              mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            },
          ],
        }}
      />

      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5">
        {/* Hero: the lens is the one bold moment on the page. */}
        <section aria-labelledby="hero-title" className="grid items-center gap-12 pt-16 pb-20 sm:pt-24 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div>
            <h1 id="hero-title" className="text-[2.6rem] leading-[1.04] font-medium text-ink sm:text-[4.1rem]">
              {TAGLINE}
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted">
              A placement diagnostic and voice mock interviewer for every graduate. Find your level in aptitude and your target role, then
              practise the interview you are actually going to face.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/login?mode=signup" className="px-7 py-3.5 text-[15px]">
                Take the free diagnostic
              </ButtonLink>
              <ButtonLink href="/placement-test" variant="secondary" className="px-7 py-3.5 text-[15px]">
                See what&apos;s in the test
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm text-muted">Free to start: the full diagnostic, your plan and a voice interview taster. Engineering, business, commerce, arts and science.</p>
          </div>

          <div className="lens-open stage relative mx-auto w-full max-w-[480px]" data-stage>
            {/* A 3D stage: coloured light at the back, the glass lens, the chart lifted off the glass, score chips nearest. */}
            <div className="stage-rig">
              <div
                className="stage-layer absolute inset-6 rounded-full bg-[conic-gradient(from_200deg,rgba(51,64,196,0.7),rgba(232,72,59,0.55),rgba(227,154,31,0.5),rgba(15,154,133,0.45),rgba(51,64,196,0.7))] opacity-80 blur-[60px]"
                style={{ ["--z" as string]: "-90px" }}
                aria-hidden
              />
              <div className="stage-layer glass aspect-square rounded-full p-4 sm:p-5">
              <div className="flex h-full flex-col items-center justify-center rounded-full border border-white/90 bg-white/55 px-2">
                <RadarChart axes={EXAMPLE_RADAR} size={420} className="h-auto w-[92%]" />
                <div className="-mt-1 flex items-center gap-6 text-center">
                  <div>
                    <p className="font-display text-2xl font-medium">64</p>
                    <p className="text-xs text-muted">diagnostic</p>
                  </div>
                  <div className="h-8 w-px bg-ink/10" aria-hidden />
                  <div>
                    <p className="font-display text-2xl font-medium">Standard</p>
                    <p className="text-xs text-muted">interview level</p>
                  </div>
                </div>
              </div>
              </div>
              {/* Floating chips at different depths: they part from the lens as it turns. */}
              <span className="stage-chip glass-strong top-[9%] -left-2 rounded-2xl px-3.5 py-2 text-xs sm:-left-6" style={{ ["--z" as string]: "70px" }} aria-hidden>
                <span className="block text-muted">Quant</span>
                <span className="font-display text-base font-medium text-ink">72</span>
                <span className="ml-1 text-[11px] font-semibold text-ok">+9</span>
              </span>
              <span className="stage-chip glass-strong top-[44%] -right-2 rounded-2xl px-3.5 py-2 text-xs sm:-right-8" style={{ ["--z" as string]: "120px" }} aria-hidden>
                <span className="block text-muted">Resume check</span>
                <span className="font-display text-base font-medium text-ink">81</span>
                <span className="text-muted"> / 100</span>
              </span>
              <span className="stage-chip glass-strong bottom-[6%] left-[8%] flex items-center gap-2 rounded-full px-3.5 py-2 text-xs" style={{ ["--z" as string]: "95px" }} aria-hidden>
                <span className="h-2 w-2 rounded-full bg-kumkum shadow-[0_0_0_4px_rgba(232,72,59,0.15)]" />
                <span className="font-medium text-ink">Emma is listening</span>
              </span>
            </div>
            <p className="mt-4 text-center text-xs text-muted">An example readiness profile</p>
          </div>
        </section>

        {/* The brand story in short (full version on /about). */}
        <section aria-labelledby="story-title" className="grid gap-6 border-t border-ink/10 py-14 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
          <h2 id="story-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.6rem]">
            Why TRINETRA exists
          </h2>
          <div className="space-y-5 text-lg leading-relaxed text-ink/85">
            <p>{STORY.problem}</p>
            <p className="font-medium text-ink">{STORY.promiseShort}</p>
            <Link href="/about" className="inline-block text-base font-semibold text-brand hover:underline">
              Read our story
            </Link>
          </div>
        </section>

        {/* The three eyes = the three stages. */}
        <section aria-labelledby="eyes-title" className="py-14">
          <div className="max-w-2xl">
            <h2 id="eyes-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.6rem]">
              Three eyes on your readiness
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">
              Trinetra is the third eye: the one that sees what the other two miss. Two tests show what you know. The interview shows how it comes
              across.
            </p>
          </div>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {EYES.map((e) => (
              <li key={e.n} data-tilt className="glass relative overflow-hidden rounded-[28px] p-7">
                <span
                  data-depth="3"
                  className={`grid h-10 w-10 place-items-center rounded-full font-display text-sm font-medium text-white ${
                    e.n === "3" ? "bg-kumkum shadow-[0_8px_20px_-8px_rgba(232,72,59,0.8)]" : "bg-brand shadow-[0_8px_20px_-8px_rgba(51,64,196,0.8)]"
                  }`}
                  aria-hidden
                >
                  {e.n}
                </span>
                <h3 data-depth="1" className="mt-6 font-display text-xl font-medium">{e.title}</h3>
                <p className="mt-1 text-sm font-medium text-brand">{e.line}</p>
                <p className="mt-4 text-[15px] leading-relaxed text-muted">{e.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* A real moment from a report: the product, not a promise. */}
        <section aria-labelledby="report-title" className="grid items-center gap-10 py-14 lg:grid-cols-[1fr_1.15fr]">
          <div>
            <h2 id="report-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.6rem]">
              Feedback you can act on tomorrow
            </h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted">
              Every interview ends with a report: what you said, how it sounded, and what a strong answer would have covered. Your weak spots carry
              into the next interview, so you practise what matters.
            </p>
          </div>
          <figure data-tilt className="glass-strong space-y-4 rounded-[28px] p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft font-display text-xs font-semibold text-brand" aria-hidden>
                E
              </span>
              <p className="text-[15px] leading-snug">
                You said you cut late deliveries by 9%. How did you know the scorecard caused that, and not the festive season ending?
              </p>
            </div>
            <blockquote className="rounded-2xl bg-white/70 p-4 text-[15px] leading-relaxed text-ink/80">
              Umm, we saw the numbers go down after we started using it, so yeah, it worked.
            </blockquote>
            <div className="rounded-2xl border border-brand/15 bg-brand-soft p-4">
              <p className="text-sm font-semibold text-brand">A strong answer could sound like</p>
              <p className="mt-1.5 text-[15px] leading-relaxed">
                &ldquo;I compared the same months last year and the vendors we did not score. Late deliveries fell 9% only for scored vendors, so
                the scorecard explains most of it.&rdquo;
              </p>
            </div>
            <figcaption className="flex flex-wrap gap-2 pt-1">
              <Badge tone="warn">Back claims with evidence</Badge>
              <Badge tone="ok">Clear structure</Badge>
              <Badge>Filler words: 2</Badge>
            </figcaption>
          </figure>
        </section>

        {/* Streams and tracks */}
        <section aria-labelledby="streams-title" className="glass my-14 grid gap-10 rounded-[32px] p-7 sm:p-10 lg:grid-cols-2">
          <div>
            <h2 id="streams-title" className="font-display text-3xl leading-tight font-medium">
              Built for every stream
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-muted">
              Upload your resume, text or scanned, and TRINETRA fills in your profile, every degree included. Your target role decides which domain
              test you get and who interviews you.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Streams">
              {Object.entries(STREAM_LABEL)
                .filter(([k]) => k !== "other")
                .map(([k, v]) => (
                  <li key={k} className="rounded-full border border-white bg-white/70 px-3.5 py-1.5 text-sm">
                    {v}
                  </li>
                ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-muted">Domain tracks</h3>
            <ul className="mt-3 divide-y divide-ink/[0.07]">
              {TRACKS.map((t) => (
                <li key={t} className="flex items-center justify-between gap-4 py-3.5">
                  <span className="font-medium">{TRACK_LABEL[t]}</span>
                  <span className="text-sm text-muted">{t === "software" || t === "core" ? "Technical questions" : "Case scenarios"}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Brand values as promises a student can hold us to. */}
        <section aria-labelledby="values-title" className="py-14">
          <h2 id="values-title" className="max-w-2xl font-display text-3xl leading-tight font-medium sm:text-[2.6rem]">
            What you can hold us to
          </h2>
          <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v) => (
              <li key={v.title} className="border-t border-ink/10 pt-5">
                <h3 className="font-display text-lg font-medium">{v.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{v.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-title" className="grid gap-8 py-14 lg:grid-cols-[1fr_1.6fr]">
          <h2 id="faq-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.6rem]">
            Questions
          </h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="glass group rounded-3xl px-6 py-5 open:bg-white/80">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span className="text-xl leading-none text-muted transition group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="cta-title"
          className="relative my-16 overflow-hidden rounded-[36px] bg-[linear-gradient(135deg,#2c37b3,#3f4be0_55%,#5a3fd0)] px-6 py-16 text-center text-white shadow-[0_30px_60px_-30px_rgba(51,64,196,0.7)]"
        >
          <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-kumkum/40 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-white/20 blur-3xl" aria-hidden />
          <h2 id="cta-title" className="relative font-display text-3xl font-medium sm:text-[2.6rem]">
            Find your level in 25 minutes
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/80">Take the diagnostic, then practise the interview you are going to face.</p>
          <Link
            href="/login?mode=signup"
            className="relative mt-8 inline-flex items-center rounded-full bg-white px-7 py-3.5 text-[15px] font-semibold text-brand shadow-[0_10px_30px_-10px_rgba(0,0,0,0.4)] transition hover:bg-white/90"
          >
            Take the free diagnostic
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
