import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage, Section } from "@/components/PublicShell";
import { SELLER } from "@/lib/seller";

export const metadata: Metadata = { title: "About us", description: "Who makes TRINETRA and why.", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <PublicPage title="About TRINETRA" intro="Placement preparation that tells you the truth about where you stand, then helps you close the gap.">
      <Section title="Why we built it">
        <p>
          Only about one in three job seekers in India feels ready for interviews, and freshers feel it most. Most students prepare alone, with no one to
          tell them what they are getting wrong until the real interview. TRINETRA gives every graduate, from engineering, business, commerce, arts or
          science, an honest diagnostic, a plan for the job they want, and as many practice interviews as they need.
        </p>
      </Section>
      <Section title="What it does">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>An adaptive aptitude test, a domain test for your target role and a puzzle game round, like the ones companies use.</li>
          <li>Your dream job, read from its job description, with the skills you still need and a free way to learn each.</li>
          <li>A week-by-week plan up to your interview date, with a readiness forecast.</li>
          <li>A resume check that shows what applicant tracking software sees, and what to fix first.</li>
          <li>Voice mock interviews with Emma, an AI interviewer, built from your own profile, with a scored report.</li>
        </ul>
      </Section>
      <Section title="Who runs it">
        <p>
          TRINETRA is run by {SELLER.name}, {SELLER.address}. You can reach us at <a className="text-brand hover:underline" href={`mailto:${SELLER.email}`}>{SELLER.email}</a> or through
          the <Link className="text-brand hover:underline" href="/contact">contact page</Link>.
        </p>
      </Section>
    </PublicPage>
  );
}
