import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/PublicShell";
import ThreeEyes from "@/components/ThreeEyes";
import { ButtonLink } from "@/components/ui";
import { MISSION, PILLARS, PURPOSE, SIGN_OFF, STORY, VALUES, VISION } from "@/lib/brand";
import { SELLER } from "@/lib/seller";

export const metadata: Metadata = {
  title: "Our story",
  description: "Why TRINETRA exists: a third eye for your placement preparation. Our purpose, our values and the people behind it.",
  alternates: { canonical: "/about" },
};

export default function OurStory() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5">
        {/* Opening: the idea, with the mark as the picture. */}
        <section aria-labelledby="story-title" className="grid items-center gap-10 pt-16 pb-14 sm:pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <h1 id="story-title" className="text-[2.4rem] leading-[1.05] font-medium sm:text-[3.6rem]">
              A third eye for your preparation
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted">{PURPOSE}</p>
          </div>
          <div className="glass mx-auto w-full max-w-[460px] rounded-[36px] p-6 sm:p-9">
            <ThreeEyes />
          </div>
        </section>

        {/* The story itself: problem, idea, promise. */}
        <section aria-labelledby="why-title" className="grid gap-8 py-12 lg:grid-cols-[1fr_1.6fr]">
          <h2 id="why-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.4rem]">
            Why we built it
          </h2>
          <div className="space-y-6 text-lg leading-relaxed text-ink/85">
            <p>{STORY.problem}</p>
            <p>{STORY.idea}</p>
            <p className="font-medium text-ink">{STORY.promise}</p>
          </div>
        </section>

        {/* Purpose, mission and vision in one panel. */}
        <section aria-label="Mission and vision" className="glass my-10 grid gap-px overflow-hidden rounded-[32px] sm:grid-cols-2">
          {[
            ["Our mission", MISSION],
            ["Where we are going", VISION],
          ].map(([t, b]) => (
            <div key={t} className="p-7 sm:p-10">
              <h2 className="text-sm font-semibold text-muted">{t}</h2>
              <p className="mt-3 font-display text-xl leading-snug font-medium sm:text-2xl">{b}</p>
            </div>
          ))}
        </section>

        {/* Values: what a student can hold us to. */}
        <section aria-labelledby="values-title" className="py-12">
          <h2 id="values-title" className="max-w-2xl font-display text-3xl leading-tight font-medium sm:text-[2.4rem]">
            What you can hold us to
          </h2>
          <ul className="mt-10 grid gap-x-12 gap-y-9 md:grid-cols-2">
            {VALUES.map((v) => (
              <li key={v.title} className="border-t border-ink/10 pt-6">
                <h3 className="font-display text-xl font-medium">{v.title}</h3>
                <p className="mt-2 max-w-md leading-relaxed text-muted">{v.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Emma. */}
        <section aria-labelledby="emma-title" className="glass-strong my-10 grid items-center gap-8 rounded-[32px] p-7 sm:p-10 md:grid-cols-[auto_1fr]">
          <div
            className="mx-auto h-36 w-36 rounded-full bg-[radial-gradient(circle_at_38%_32%,#ffffff,#8f98ee_28%,#3340c4_62%,#1d2580)] shadow-[0_24px_60px_-20px_rgba(51,64,196,0.7)]"
            aria-hidden
          />
          <div>
            <h2 id="emma-title" className="font-display text-2xl font-medium sm:text-3xl">
              Meet Emma
            </h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">
              Emma is TRINETRA&apos;s interviewer. She is soft-spoken and unhurried, and she reads your resume before she asks anything. She listens
              to the whole answer, never cuts you short, and repeats back what you said before she asks a follow-up, the way a good interviewer
              does. She is firm enough to probe and kind enough that you will want to try again.
            </p>
          </div>
        </section>

        {/* How it works, as the three message pillars. */}
        <section aria-labelledby="how-title" className="py-12">
          <h2 id="how-title" className="font-display text-3xl leading-tight font-medium sm:text-[2.4rem]">
            How TRINETRA helps
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {PILLARS.map((p, i) => (
              <li key={p.title}>
                <span className="font-display text-sm font-medium text-brand">Step {i + 1}</span>
                <h3 className="mt-2 font-display text-xl font-medium">{p.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{p.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="who-title" className="max-w-3xl py-10">
          <h2 id="who-title" className="text-xl font-semibold">
            Who runs it
          </h2>
          <p className="mt-3 leading-relaxed text-ink/85">
            TRINETRA is run by {SELLER.name}, {SELLER.address}. You can reach us at{" "}
            <a className="text-brand hover:underline" href={`mailto:${SELLER.email}`}>
              {SELLER.email}
            </a>{" "}
            or through the{" "}
            <Link className="text-brand hover:underline" href="/contact">
              contact page
            </Link>
            .
          </p>
        </section>

        <section
          aria-labelledby="cta-title"
          className="relative my-14 overflow-hidden rounded-[36px] bg-[linear-gradient(135deg,#2c37b3,#3f4be0_55%,#5a3fd0)] px-6 py-16 text-center text-white"
        >
          <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-kumkum/40 blur-3xl" aria-hidden />
          <h2 id="cta-title" className="relative font-display text-3xl font-medium sm:text-[2.6rem]">
            {SIGN_OFF}
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/80">Start with the free diagnostic. It takes about 25 minutes.</p>
          <ButtonLink href="/login?mode=signup" variant="secondary" className="relative mt-8 px-7 py-3.5 text-[15px]">
            Take the free diagnostic
          </ButtonLink>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
