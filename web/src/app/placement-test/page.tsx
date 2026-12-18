import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { ButtonLink, Card, Logo } from "@/components/ui";
import { TRACK_LABEL, TRACK_NOTE, TRACKS } from "@/lib/db";
import { ORGANIZATION, SITE_NAME, SITE_URL } from "@/lib/site";

/* Public, static explainer of the diagnostic: the SEO page for "placement aptitude test" searches. */

const TITLE = "Free adaptive placement aptitude test for all streams";
const DESCRIPTION =
  "A two-stage placement diagnostic: quantitative, logical, verbal and situational judgement, then a domain assessment routed to your target role (software, core engineering, business, finance or people). Free, adaptive, with explanations.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/placement-test" },
  openGraph: { title: `${TITLE} · ${SITE_NAME}`, description: DESCRIPTION, url: "/placement-test", type: "article" },
};

const GENERAL = [
  { name: "Quantitative aptitude", topics: "percentages, ratio, profit and loss, time and work, interest, probability" },
  { name: "Logical reasoning", topics: "number and letter series, coding-decoding, blood relations, syllogisms, seating, directions" },
  { name: "Verbal ability", topics: "grammar, vocabulary, error spotting, reading comprehension, para jumbles" },
  { name: "Situational judgement", topics: "ownership, teamwork, integrity, prioritising, customers, owning mistakes (CAR / STAR thinking)" },
];

export default function PlacementTestPage() {
  const quiz = (name: string, about: string, n: number, minutes: number, assesses: string[]) => ({
    "@type": "Quiz",
    name,
    about,
    educationalLevel: "Undergraduate final year / recent graduate",
    learningResourceType: "Assessment",
    assesses,
    timeRequired: `PT${minutes}M`,
    numberOfQuestions: n,
    isAccessibleForFree: true,
    inLanguage: "en-IN",
    provider: { "@id": `${SITE_URL}/#org` },
    audience: { "@type": "EducationalAudience", educationalRole: "student" },
  });

  return (
    <div className="min-h-dvh">
      <JsonLd
        data={{
          "@graph": [
            ORGANIZATION,
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
                { "@type": "ListItem", position: 2, name: "Placement test", item: `${SITE_URL}/placement-test` },
              ],
            },
            quiz(
              "Stage 1: General aptitude and situational judgement",
              "Campus placement aptitude",
              20,
              15,
              GENERAL.map((g) => g.name),
            ),
            ...TRACKS.map((t) => quiz(`Stage 2: ${TRACK_LABEL[t]} domain assessment`, TRACK_LABEL[t], 8, 8, [TRACK_NOTE[t]])),
          ],
        }}
      />

      <header className="glass-strong sticky top-3 z-30 mx-auto mt-3 flex max-w-5xl items-center justify-between rounded-full py-2 pr-2 pl-5">
        <Link href="/" aria-label={`${SITE_NAME} home`}>
          <Logo />
        </Link>
        <ButtonLink href="/login?mode=signup" className="px-3.5 py-2">
          Take the test
        </ButtonLink>
      </header>

      <main className="mx-auto max-w-5xl space-y-14 px-5 pb-16">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <ol className="flex gap-2">
            <li>
              <Link href="/" className="hover:text-ink">
                {SITE_NAME}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              Placement test
            </li>
          </ol>
        </nav>

        <section aria-labelledby="title">
                    <h1 id="title" className="max-w-3xl text-3xl leading-tight font-medium sm:text-5xl">
            {TITLE}
          </h1>
          <p className="mt-4 max-w-2xl text-muted sm:text-lg">{DESCRIPTION}</p>
        </section>

        <section aria-labelledby="s1" className="space-y-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="s1" className="font-display text-2xl font-medium">
              Stage 1 · General aptitude
            </h2>
            <span className="font-mono text-sm text-muted">20 questions · ~15 min</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {GENERAL.map((g) => (
              <Card key={g.name}>
                <h3 className="font-semibold">{g.name}</h3>
                <p className="mt-1 text-sm text-muted">{g.topics}</p>
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="s2" className="space-y-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="s2" className="font-display text-2xl font-medium">
              Stage 2 · Domain assessment
            </h2>
            <span className="font-mono text-sm text-muted">8 questions · ~8 min</span>
          </div>
          <p className="max-w-2xl text-muted">
            Your target role picks the track. A commerce graduate aiming for software gets the software track; an engineer aiming for sales gets
            the business track.
          </p>
          <div className="glass overflow-x-auto rounded-[26px]">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Domain assessment tracks</caption>
              <thead className="bg-white/60 text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Track
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Format
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    What it covers
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/[0.07]">
                {TRACKS.map((t) => (
                  <tr key={t}>
                    <th scope="row" className="px-4 py-3 font-medium whitespace-nowrap">
                      {TRACK_LABEL[t]}
                    </th>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{t === "software" || t === "core" ? "Technical questions" : "Case scenarios"}</td>
                    <td className="px-4 py-3 text-muted">{TRACK_NOTE[t]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="s3" className="space-y-3">
          <h2 id="s3" className="font-display text-2xl font-medium">
            Stage 3 · Voice mock interview
          </h2>
          <p className="max-w-2xl text-muted">
            Your diagnostic score (45% general, 35% domain, 20% game round of two short puzzle games) sets the interview level: Foundation below 45, Stretch above 70, Standard in between.
            The interviewer asks only about your profile, projects and role, and remembers your weak areas next time.
          </p>
        </section>

        <section aria-labelledby="scoring" className="space-y-3">
          <h2 id="scoring" className="font-display text-2xl font-medium">
            How scoring works
          </h2>
          <ul className="max-w-2xl list-disc space-y-2 pl-5 text-muted">
            <li>Each answer updates an estimate of your ability, and the next question is chosen to match it (computerised adaptive testing).</li>
            <li>Scores run from 0 to 100; about 50 is a typical campus-test pass level for your target.</li>
            <li>No negative marking. Every question is explained once you finish.</li>
            <li>Answers stay on the server until the end, so the test cannot be gamed from the browser.</li>
          </ul>
        </section>

        <div className="rounded-[32px] bg-[linear-gradient(135deg,#2c37b3,#3f4be0_55%,#5a3fd0)] px-6 py-12 text-center text-white">
          <h2 className="font-display text-2xl font-medium sm:text-3xl">Ready to find your level?</h2>
          <Link href="/login?mode=signup" className="mt-6 inline-flex rounded-full bg-white px-7 py-3.5 text-[15px] font-semibold text-brand hover:bg-white/90">
            Take the free diagnostic
          </Link>
        </div>
      </main>
    </div>
  );
}
