import { overLimit } from "@/lib/limit";
import { productById } from "@/lib/pricing";
import { createOrder, razorpayConfigured, razorpayKeyId, razorpayTestMode } from "@/lib/razorpay";
import { SITE_NAME } from "@/lib/site";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/** Start a purchase. Body: { product }. Returns what Razorpay Checkout needs to open. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const limited = overLimit(auth.user.id, "pay");
  if (limited) return limited;
  if (!razorpayConfigured()) return Response.json({ error: "Payments are not open yet. Please check back soon." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { product?: string };
  const p = productById(body.product ?? "");
  if (!p) return Response.json({ error: "Unknown product." }, { status: 400 });

  const amount = p.price * 100;
  let order;
  try {
    order = await createOrder(amount, `t_${auth.user.id.slice(0, 8)}_${Date.now().toString(36)}`, { user_id: auth.user.id, product: p.id });
  } catch (e) {
    console.error("[pay] order failed:", (e as Error).message);
    return Response.json({ error: "Could not start the payment. Please try again in a minute." }, { status: 502 });
  }
  const { error } = await createAdminClient()
    .from("payments")
    .insert({ user_id: auth.user.id, email: auth.user.email ?? "", product: p.id, amount, rz_order_id: order.id });
  if (error) {
    console.error("[pay] could not save the order:", error.message);
    return Response.json({ error: "Payments are being set up. Please try again later." }, { status: 503 });
  }
  return Response.json({
    keyId: razorpayKeyId(),
    orderId: order.id,
    amount,
    currency: "INR",
    name: SITE_NAME,
    description: `${p.name}: ${p.interviews} voice interviews`,
    email: auth.user.email ?? "",
    testMode: razorpayTestMode(),
  });
}
