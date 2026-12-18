import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import BuyButton from "@/components/BuyButton";
import PlanCards from "@/components/PlanCards";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { balance } from "@/lib/credits";
import { productById } from "@/lib/pricing";
import { razorpayConfigured, razorpayTestMode } from "@/lib/razorpay";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Plans and payments" };

const STATUS = { paid: ["ok", "Paid"], created: ["muted", "Not completed"], failed: ["bad", "Failed"], refunded: ["warn", "Refunded"] } as const;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function BillingPage(props: PageProps<"/billing">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [{ buy }, bal, pays] = await Promise.all([
    props.searchParams,
    balance(supabase, user.id),
    supabase.from("payments").select("id, receipt_no, product, amount, status, created_at, paid_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const open = razorpayConfigured();
  const history = ((pays.data as { id: string; receipt_no: number; product: string; amount: number; status: keyof typeof STATUS; created_at: string; paid_at: string | null }[] | null) ?? []).filter(
    (p) => p.status !== "created",
  );
  const wanted = typeof buy === "string" ? productById(buy) : null;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Plans" title="Plans and payments">
        Tests, plan, dream job and resume check are free. Voice interviews come in one-time packs and passes.
      </PageHeader>

      {!open && <Notice tone="warn">Payments open soon. Until then, enjoy the free features.</Notice>}
      {open && razorpayTestMode() && <Notice tone="brand">Test mode: use Razorpay&apos;s test card or UPI. No real money moves.</Notice>}
      {wanted && open && <Notice tone="brand">You chose the {wanted.name}. Press its button below to pay.</Notice>}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Voice interviews left</p>
          <p className="font-display text-3xl font-medium">{bal.enabled ? bal.left : "Unlimited for now"}</p>
          {bal.enabled && (
            <p className="text-xs text-muted">
              {bal.freeLeft > 0 ? "includes your free taster · " : ""}
              {bal.passUntil ? `pass until ${fmt(bal.passUntil)}` : bal.nextExpiry ? `use by ${fmt(bal.nextExpiry)}` : "no paid interviews yet"}
            </p>
          )}
        </div>
        <Link href="/interview" className="text-sm font-semibold text-brand hover:underline">
          Start an interview
        </Link>
      </Card>

      <PlanCards action={(p) => <BuyButton product={p.id} label={`Pay ₹${p.price}`} variant={p.highlight || p.id === wanted?.id ? "primary" : "secondary"} disabled={!open} />} />

      <Card className="space-y-3">
        <h2 className="text-[15px] font-semibold">Your payments</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted">No payments yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {history.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span>
                  <span className="font-medium">{productById(p.product)?.name ?? p.product}</span>
                  <span className="text-muted"> · ₹{p.amount / 100} · {fmt(p.paid_at ?? p.created_at)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <Badge tone={STATUS[p.status][0]}>{STATUS[p.status][1]}</Badge>
                  {(p.status === "paid" || p.status === "refunded") && (
                    <Link href={`/billing/receipt/${p.id}`} className="text-brand hover:underline">
                      Receipt
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">
          Questions about a payment? <Link href="/contact" className="text-brand hover:underline">Contact us</Link>. Refunds follow our{" "}
          <Link href="/refunds" className="text-brand hover:underline">refund policy</Link>.
        </p>
      </Card>
    </div>
  );
}
