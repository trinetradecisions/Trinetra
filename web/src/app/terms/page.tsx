import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage, Section } from "@/components/PublicShell";
import { POLICIES_UPDATED, SELLER } from "@/lib/seller";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <PublicPage title="Terms of use" intro={`Last updated ${POLICIES_UPDATED}. By creating an account or paying, you agree to these terms.`}>
      <Section title="1. Who we are">
        <p>
          {SITE_NAME} is provided by {SELLER.name}, {SELLER.address} (&ldquo;we&rdquo;). Contact: {SELLER.email}.
        </p>
      </Section>
      <Section title="2. The service">
        <p>
          {SITE_NAME} is a practice tool for placement preparation: tests, a game round, a dream-job skill gap, a preparation plan, a resume check and AI
          voice mock interviews. Scores, feedback and plans are produced by software, including AI models, and are guidance only. They can be wrong, and
          they do not promise a job, an interview call or any result with any employer.
        </p>
      </Section>
      <Section title="3. Your account">
        <p>
          You must be 18 or older and give true details. Keep your password private; you are responsible for what happens in your account. One account
          per person.
        </p>
      </Section>
      <Section title="4. Fair use">
        <p>
          Do not misuse the service: no automated access, scraping, sharing accounts, reselling, attacking the site, or using it to create harmful,
          unlawful or misleading content. Do not upload content you have no right to share. We may limit or close accounts that break these rules.
        </p>
      </Section>
      <Section title="5. Payments">
        <p>
          Prices are in Indian rupees and shown before you pay. Payments are one-time, processed by Razorpay; we do not store card or bank details.
          Purchases give a number of voice interviews that are valid for the period shown, and are not transferable. Refunds follow our{" "}
          <Link className="text-brand hover:underline" href="/refunds">refund policy</Link>. We may change prices for future purchases; this never changes what
          you have already bought.
        </p>
      </Section>
      <Section title="6. Your content">
        <p>
          Your resume, answers and other content stay yours. You allow us to process them only to run the service for you, as our{" "}
          <Link className="text-brand hover:underline" href="/privacy">privacy policy</Link> explains. The site, its software, questions and design belong to
          us.
        </p>
      </Section>
      <Section title="7. Availability and liability">
        <p>
          We work to keep the service running but cannot promise it will always be available or error-free. To the extent the law allows, our total
          liability for any claim is limited to the amount you paid us in the 3 months before it, and we are not liable for indirect losses such as a
          missed job opportunity.
        </p>
      </Section>
      <Section title="8. Ending">
        <p>
          You can delete your account at any time from your profile. Unused interviews end when the account is deleted (ask for a refund first if you
          are within the refund window).
        </p>
      </Section>
      <Section title="9. Law and disputes">
        <p>
          These terms are governed by the laws of India. Please write to us first; we will try to resolve any problem within 30 days. Otherwise, the courts
          where the seller is located have jurisdiction.
        </p>
      </Section>
      <Section title="10. Changes">
        <p>We may update these terms; the date above changes when we do. Important changes will be shown in the app before they apply.</p>
      </Section>
    </PublicPage>
  );
}
