import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import PlanCards from "@/components/PlanCards";
import { SiteFooter, SiteHeader } from "@/components/PublicShell";
import { ButtonLink } from "@/components/ui";
import { PRODUCTS } from "@/lib/pricing";
import { ORGANIZATION, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free placement diagnostic, plan, one resume check and one target job. Voice mock interview packs from ₹59, one-time payments with no auto-renewal.",
  alternates: { canonical: "/pricing" },
};

const FAQ = [
  ["What is free?", "The diagnostic, game round, weekly plan, your review, one target job with its skill gap, one resume check and a 5-minute voice interview taster. Any pack adds more resume checks and up to 3 target jobs."],
  ["Is this a subscription?", "No. Every purchase is a one-time payment. Passes simply end after 30 or 90 days; nothing renews and nothing is debited again."],
  ["What if an interview fails halfway?", "If your connection drops, start again within 20 minutes and it uses the same interview. If something else goes wrong, write to us and we will restore it."],
  ["Can I get a refund?", "Yes, within 7 days if you have not used any interview from the purchase, and for any interview that failed on our side. See the refund policy for details."],
  ["How do I pay?", "UPI, debit or credit card, netbanking or wallets, through Razorpay. We never see your card or bank details."],
];

export default function PricingPage() {
  return (
    <div className="min-h-dvh">
      <JsonLd
        data={{
          "@graph": [
            ORGANIZATION,
            {
              "@type": "Product",
              name: `${SITE_NAME} voice mock interviews`,
              url: `${SITE_URL}/pricing`,
              offers: PRODUCTS.map((p) => ({ "@type": "Offer", name: p.name, price: String(p.price), priceCurrency: "INR" })),
            },
          ],
        }}
      />
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pt-14 pb-16">
        <div className="max-w-2xl">
          <h1 className="font-display text-4xl font-medium sm:text-5xl">Free to prepare. Pay only for practice interviews.</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Voice interviews are the one part that costs us money every time, so they are the only thing you pay for. Everything else stays free.
          </p>
        </div>
        <div className="mt-10">
          <PlanCards
            action={(p) => (
              <ButtonLink href={`/billing?buy=${p.id}`} variant={p.highlight ? "primary" : "secondary"} className="w-full">
                Get {p.name.toLowerCase()}
              </ButtonLink>
            )}
          />
        </div>
        <section aria-labelledby="pfaq" className="mt-16 grid gap-8 lg:grid-cols-[1fr_1.6fr]">
          <h2 id="pfaq" className="font-display text-3xl font-medium">
            Questions about paying
          </h2>
          <dl className="space-y-6">
            {FAQ.map(([q, a]) => (
              <div key={q}>
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-1.5 leading-relaxed text-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
