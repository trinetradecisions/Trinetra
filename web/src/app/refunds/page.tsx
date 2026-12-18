import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage, Section } from "@/components/PublicShell";
import { POLICIES_UPDATED, SELLER } from "@/lib/seller";

export const metadata: Metadata = { title: "Refund and cancellation policy", alternates: { canonical: "/refunds" } };

export default function RefundsPage() {
  return (
    <PublicPage title="Refund and cancellation policy" intro={`Last updated ${POLICIES_UPDATED}.`}>
      <Section title="What you buy">
        <p>
          Packs and passes give you a number of voice mock interviews, delivered online as soon as payment succeeds. Packs are valid for 180 days; the
          monthly pass for 30 days and the season pass for 90 days from purchase. Unused interviews end with the validity period.
        </p>
      </Section>
      <Section title="Cancellation">
        <p>Every purchase is a one-time payment. Nothing renews and nothing is debited again, so there is no subscription to cancel.</p>
      </Section>
      <Section title="When you get a refund">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Within 7 days, unused:</strong> a full refund if you have not started any interview from that purchase.
          </li>
          <li>
            <strong>Failed on our side:</strong> if an interview could not be completed because of a fault in TRINETRA, we restore that interview, or refund
            its share of the price if you prefer.
          </li>
          <li>
            <strong>Charged twice or charged without getting interviews:</strong> a full refund of the extra or failed payment.
          </li>
        </ul>
        <p>Interviews you have completed, and purchases older than 7 days, are not refundable except in the cases above.</p>
      </Section>
      <Section title="How to ask">
        <p>
          Email{" "}
          <a className="text-brand hover:underline" href={`mailto:${SELLER.email}`}>
            {SELLER.email}
          </a>{" "}
          with your receipt number and the email you signed in with. Approved refunds go back to the original payment method through Razorpay within 5-7
          working days; your bank may take a little longer to show it. Interviews from a refunded purchase are removed.
        </p>
        <p>
          See also our <Link className="text-brand hover:underline" href="/terms">terms</Link>.
        </p>
      </Section>
    </PublicPage>
  );
}
