import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PrintButton from "@/components/PrintButton";
import { Card } from "@/components/ui";
import { productById } from "@/lib/pricing";
import { SELLER } from "@/lib/seller";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Receipt" };

/** A printable receipt for one payment (the student's own, by RLS). */
export default async function ReceiptPage(props: PageProps<"/billing/receipt/[id]">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { id } = await props.params;
  const { data: p } = await (await createClient())
    .from("payments")
    .select("receipt_no, product, amount, status, email, rz_payment_id, method, paid_at, refunded_at")
    .eq("id", id)
    .maybeSingle();
  if (!p || (p.status !== "paid" && p.status !== "refunded")) notFound();
  const prod = productById(p.product as string);
  const when = !p.paid_at ? "" : new Date(p.paid_at as string).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const rupees = ((p.amount as number) / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card className="space-y-6 p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-display text-2xl font-medium">Receipt</p>
            <p className="text-sm text-muted">No. TRN-{String(p.receipt_no).padStart(6, "0")}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">{SITE_NAME}</p>
            {SELLER.name && <p>{SELLER.name}</p>}
            {SELLER.address && <p className="text-muted">{SELLER.address}</p>}
            <p className="text-muted">{SELLER.email}</p>
            {SELLER.gstin && <p className="text-muted">GSTIN {SELLER.gstin}</p>}
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Billed to</dt>
          <dd>{p.email as string}</dd>
          <dt className="text-muted">Date</dt>
          <dd>{when}</dd>
          <dt className="text-muted">Payment</dt>
          <dd>
            {(p.method as string) || "Online"} via Razorpay · {p.rz_payment_id as string}
          </dd>
        </dl>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 font-medium">Item</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="py-3">
                {prod?.name ?? (p.product as string)}
                <span className="block text-xs text-muted">
                  {prod ? `${prod.interviews} voice mock interviews, valid ${prod.days} days` : ""}
                </span>
              </td>
              <td className="py-3 text-right">{rupees}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3 font-semibold">Total paid</td>
              <td className="pt-3 text-right font-semibold">{rupees}</td>
            </tr>
          </tfoot>
        </table>
        {p.status === "refunded" && <p className="text-sm font-medium text-warn">Refunded{p.refunded_at ? ` on ${new Date(p.refunded_at as string).toLocaleDateString("en-IN")}` : ""}.</p>}
        <p className="text-xs text-muted">{SITE_URL.replace(/^https?:\/\//, "")} · A digital service, delivered online at purchase.</p>
      </Card>
      <div className="no-print flex justify-end">
        <PrintButton />
      </div>
    </div>
  );
}
