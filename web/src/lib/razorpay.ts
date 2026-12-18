import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Razorpay (Standard Checkout). Server-only: the key secret and webhook secret never reach the browser.
 *   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET   from Dashboard → Account & Settings → API keys (test keys start rzp_test_)
 *   RAZORPAY_WEBHOOK_SECRET                the secret typed when adding the webhook (Dashboard → Webhooks)
 * Flow: the server creates an order → the browser opens Checkout → the browser sends back the payment id and
 * signature, which the server checks before granting anything. The webhook (payment.captured / order.paid) grants it
 * too, in case the browser closed first; fulfilment is idempotent, so both paths are safe.
 */

const API = "https://api.razorpay.com/v1";

export const razorpayConfigured = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID ?? "";
export const razorpayTestMode = () => razorpayKeyId().startsWith("rzp_test_");

function auth() {
  return "Basic " + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
}

export interface RzOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

/** Create an order for `amount` paise. `receipt` is our own reference (max 40 characters). */
export async function createOrder(amount: number, receipt: string, notes: Record<string, string>): Promise<RzOrder> {
  const res = await fetch(`${API}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: auth() },
    body: JSON.stringify({ amount, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`razorpay orders ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as RzOrder;
}

/** Look up a payment (to read its status, amount and method from Razorpay itself). */
export async function fetchPayment(id: string): Promise<{ id: string; order_id: string; amount: number; status: string; method: string } | null> {
  const res = await fetch(`${API}/payments/${encodeURIComponent(id)}`, { headers: { authorization: auth() }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return null;
  return (await res.json()) as { id: string; order_id: string; amount: number; status: string; method: string };
}

function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Checkout signature: HMAC-SHA256(order_id + "|" + payment_id) with the key secret. */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "").update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the RAW body with the webhook secret (not the key secret). */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
