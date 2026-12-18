import { fulfil } from "@/lib/credits";
import { fetchPayment, verifyPaymentSignature } from "@/lib/razorpay";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Called by the browser after Checkout succeeds. Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }.
 * The signature proves Razorpay sent it; the payment is then read back from Razorpay before anything is granted.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const orderId = typeof b.razorpay_order_id === "string" ? b.razorpay_order_id : "";
  const paymentId = typeof b.razorpay_payment_id === "string" ? b.razorpay_payment_id : "";
  const signature = typeof b.razorpay_signature === "string" ? b.razorpay_signature : "";
  if (!orderId || !paymentId || !signature || !verifyPaymentSignature(orderId, paymentId, signature))
    return Response.json({ error: "We could not confirm this payment. If money was taken, it will be granted or refunded automatically." }, { status: 400 });

  const admin = createAdminClient();
  const { data: row } = await admin.from("payments").select("id, product, amount, status, user_id").eq("rz_order_id", orderId).maybeSingle();
  if (!row || row.user_id !== auth.user.id) return Response.json({ error: "Payment not found." }, { status: 404 });
  if (row.status === "paid") return Response.json({ ok: true, status: "paid" });

  const pay = await fetchPayment(paymentId);
  if (!pay || pay.order_id !== orderId || pay.amount !== row.amount) {
    console.error("[pay] verify mismatch", { orderId, paymentId, status: pay?.status });
    return Response.json({ error: "We could not confirm this payment yet. It will update here within a few minutes." }, { status: 409 });
  }
  if (pay.status !== "captured") return Response.json({ ok: true, status: "pending" });
  await fulfil(admin, orderId, paymentId, pay.method ?? "", row.product as string);
  return Response.json({ ok: true, status: "paid" });
}
