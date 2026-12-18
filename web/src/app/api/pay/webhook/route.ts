import { fulfil } from "@/lib/credits";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Razorpay webhook (Dashboard → Webhooks → URL https://<site>/api/pay/webhook, events: payment.captured, order.paid,
 * payment.failed, refund.processed). The signature is checked on the raw body with RAZORPAY_WEBHOOK_SECRET.
 * Always answers 200 once the signature is valid, so Razorpay does not retry events we have already handled.
 */
interface Entity {
  id: string;
  order_id?: string;
  payment_id?: string;
  amount?: number;
  status?: string;
  method?: string;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "")) return new Response("bad signature", { status: 400 });
  let evt: { event?: string; payload?: { payment?: { entity?: Entity }; refund?: { entity?: Entity } } };
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  const admin = createAdminClient();
  const pay = evt.payload?.payment?.entity;
  try {
    if ((evt.event === "payment.captured" || evt.event === "order.paid") && pay?.order_id) {
      const { data: row } = await admin.from("payments").select("product, amount").eq("rz_order_id", pay.order_id).maybeSingle();
      if (row && row.amount === pay.amount) await fulfil(admin, pay.order_id, pay.id, pay.method ?? "", row.product as string);
      else console.error("[pay] webhook: unknown order or amount mismatch", pay.order_id);
    } else if (evt.event === "payment.failed" && pay?.order_id) {
      await admin.from("payments").update({ status: "failed" }).eq("rz_order_id", pay.order_id).eq("status", "created");
    } else if (evt.event === "refund.processed") {
      const paymentId = evt.payload?.refund?.entity?.payment_id ?? pay?.id;
      if (paymentId) {
        const { data: row } = await admin
          .from("payments")
          .update({ status: "refunded", refunded_at: new Date().toISOString() })
          .eq("rz_payment_id", paymentId)
          .select("id")
          .maybeSingle();
        // A refund takes back the interviews that came with it.
        if (row) await admin.from("credit_grants").update({ revoked: true }).eq("payment_id", row.id as string);
      }
    }
  } catch (e) {
    console.error("[pay] webhook handling failed:", (e as Error).message);
    return new Response("error", { status: 500 });
  }
  return new Response("ok");
}
