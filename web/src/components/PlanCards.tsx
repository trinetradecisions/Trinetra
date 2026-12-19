import type { ReactNode } from "react";
import { FREE_LIMITS, PRODUCTS, TASTER, perInterview, type Product } from "@/lib/pricing";
import { Badge } from "./ui";

/** The free tier and the four products, shared by /pricing (public) and /billing (signed in). */
export default function PlanCards({ action }: { action: (p: Product) => ReactNode }) {
  return (
    <div className="space-y-5">
      <div className="glass rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-lg font-semibold">Free, always</h3>
          <span className="font-display text-2xl font-medium">₹0</span>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          The full diagnostic (general aptitude, domain test, game round), the weekly preparation plan, your honest review, {FREE_LIMITS["target-job"]}{" "}
          target job with its skill gap and plan, {FREE_LIMITS["resume-check"]} resume check with its fix list, and a free {TASTER.minutes}-minute voice
          interview taster with Emma ({TASTER.questions} questions and a short report). Any pack adds more resume checks and up to 3 target jobs.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PRODUCTS.map((p) => (
          <div key={p.id} data-tilt className={`flex flex-col rounded-[26px] p-5 ${p.highlight ? "glass-strong ring-2 ring-brand/30" : "glass"}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">{p.name}</h3>
              {p.highlight && <Badge tone="brand">Most chosen</Badge>}
            </div>
            <p data-depth="2" className="mt-3 font-display text-3xl font-medium">₹{p.price}</p>
            <p className="text-xs text-muted">
              {p.interviews === 1 ? "1 interview" : `${p.interviews} interviews · ₹${perInterview(p)} each`}
            </p>
            <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{p.blurb}</p>
            <div className="mt-5">{action(p)}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        One-time payments by UPI, card, netbanking or wallet through Razorpay. No subscription, no auto-debit. Prices include all charges.
      </p>
    </div>
  );
}
