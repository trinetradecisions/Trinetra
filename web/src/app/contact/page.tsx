import type { Metadata } from "next";
import { PublicPage, Section } from "@/components/PublicShell";
import { SELLER, sellerLine } from "@/lib/seller";

export const metadata: Metadata = { title: "Contact", description: "How to reach TRINETRA support.", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <PublicPage title="Contact us" intro="We reply within 2 working days, usually sooner.">
      <Section title="Support">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Email</dt>
          <dd>
            <a className="text-brand hover:underline" href={`mailto:${SELLER.email}`}>
              {SELLER.email}
            </a>
          </dd>
          {SELLER.phone && (
            <>
              <dt className="text-muted">Phone</dt>
              <dd>{SELLER.phone}</dd>
            </>
          )}
          <dt className="text-muted">Who we are</dt>
          <dd>TRINETRA is run by {sellerLine()}.</dd>
        </dl>
        <p>For a payment, include your receipt number (on the Plans page, under Your payments) and the email you signed in with.</p>
      </Section>
      <Section title="Grievance officer">
        <p>
          For complaints about your personal data or our service, write to our grievance officer{SELLER.name ? `, ${SELLER.name},` : ""} at{" "}
          <a className="text-brand hover:underline" href={`mailto:${SELLER.email}`}>
            {SELLER.email}
          </a>{" "}
          with the subject &ldquo;Grievance&rdquo;. We acknowledge within 2 working days and resolve within 30 days.
        </p>
      </Section>
    </PublicPage>
  );
}
