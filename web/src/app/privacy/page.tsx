import type { Metadata } from "next";
import { PublicPage, Section } from "@/components/PublicShell";
import { POLICIES_UPDATED, SELLER } from "@/lib/seller";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

const SHARED: [string, string][] = [
  ["Supabase", "Stores your account, profile, results and resume PDF (private storage only your account can read)."],
  ["Vercel", "Hosts the website."],
  ["Google (Gemini API)", "Reads your profile, resume text, answers, job descriptions and short audio clips of your answers to plan interviews, reply and score. Clips are analysed, not stored by us."],
  ["Sarvam AI", "Turns the interviewer's words into speech. Your own words are not sent."],
  ["Your browser's speech recognition", "In Chrome and Edge, your spoken answers are turned into text by the browser maker's service (Google or Microsoft)."],
  ["Wandbox", "Runs C, C++ or Java code you choose to run in the interview code editor."],
  ["Razorpay", "Processes payments. We receive the payment result, method and amount, never your card or bank details."],
];

export default function PrivacyPage() {
  return (
    <PublicPage title="Privacy policy" intro={`Last updated ${POLICIES_UPDATED}. This explains what ${SITE_NAME} collects, why, who else processes it, and your rights under India's Digital Personal Data Protection Act, 2023.`}>
      <Section title="Who is responsible">
        <p>
          {SELLER.name}, {SELLER.address}, is the data fiduciary for {SITE_NAME}. Contact and grievance officer: {SELLER.email}.
        </p>
      </Section>
      <Section title="What we collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Account: your email and name, and Google sign-in details if you use it.</li>
          <li>Profile: degree, college, skills, projects, target role, and the resume PDF you upload.</li>
          <li>Your work here: test answers and scores, game rounds, dream-job descriptions, plans, resume checks, interview transcripts and reports.</li>
          <li>Payments: what you bought, the amount, the payment method type and Razorpay&apos;s payment reference.</li>
          <li>Technical: basic logs (time, page, errors) to keep the site working. No advertising trackers.</li>
        </ul>
      </Section>
      <Section title="Why">
        <p>
          Only to run {SITE_NAME} for you: to score your tests, build your plan and interviews, check your resume, process payments, prevent abuse, and
          improve our questions using results without your name attached. We do not sell your data or show you ads, and we do not share your results
          with employers or your college unless you ask us to.
        </p>
      </Section>
      <Section title="Who else processes it">
        <dl className="space-y-3">
          {SHARED.map(([who, what]) => (
            <div key={who}>
              <dt className="font-medium">{who}</dt>
              <dd className="text-ink/80">{what}</dd>
            </div>
          ))}
        </dl>
        <p>
          Under Google&apos;s terms, data sent through the paid Gemini API is not used to train Google&apos;s models; on its free tier Google may use it to
          improve its products. We use the paid tier for all students once payments open. Some providers process data outside India, with protections in
          their terms.
        </p>
      </Section>
      <Section title="How long we keep it">
        <p>
          As long as your account exists. When you delete your account, your profile, resume, results, plans and interviews are deleted. Payment records
          are kept, without your profile, for as long as tax law requires (up to 8 years).
        </p>
      </Section>
      <Section title="Your rights">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>See and download your data: Profile → Download my data.</li>
          <li>Correct it: edit your profile at any time.</li>
          <li>Erase it: Profile → Delete my account (immediate and permanent).</li>
          <li>Withdraw consent: delete your account, or write to us.</li>
          <li>Complain: write to our grievance officer at {SELLER.email}; if unresolved, to the Data Protection Board of India.</li>
        </ul>
      </Section>
      <Section title="Security and age">
        <p>
          Data is encrypted in transit, every table is locked to its owner by row-level security, and scores are written only by our server.{" "}
          {SITE_NAME} is for people aged 18 and over.
        </p>
      </Section>
    </PublicPage>
  );
}
