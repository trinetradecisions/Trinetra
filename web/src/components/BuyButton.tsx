"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "./ui";

interface RzResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RzInstance {
  open: () => void;
  on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RzInstance;
  }
}

let loader: Promise<boolean> | null = null;
/** Razorpay Checkout's script, loaded once, only when a student starts paying. */
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve(true);
  loader ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => {
      loader = null;
      resolve(false);
    };
    document.body.appendChild(s);
  });
  return loader;
}

/** Opens Razorpay Checkout for one product, then confirms the payment with our server. */
export default function BuyButton({ product, label, variant = "primary", disabled }: { product: string; label: string; variant?: "primary" | "secondary"; disabled?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [msg, setMsg] = useState("");

  const buy = async () => {
    setState("busy");
    setMsg("");
    try {
      const r = await fetch("/api/pay/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product }) });
      const o = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(o.error || "Could not start the payment.");
      if (!(await loadCheckout()) || !window.Razorpay) throw new Error("The payment window could not load. Check your connection and try again.");
      const rz = new window.Razorpay({
        key: o.keyId,
        order_id: o.orderId,
        amount: o.amount,
        currency: o.currency,
        name: o.name,
        description: o.description,
        prefill: { email: o.email },
        theme: { color: "#3340c4" },
        modal: { ondismiss: () => setState("idle"), confirm_close: true },
        handler: async (res: RzResponse) => {
          const v = await fetch("/api/pay/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(res) }).catch(() => null);
          const j = v ? await v.json().catch(() => ({})) : {};
          if (v?.ok && j.status === "paid") {
            setState("done");
            setMsg("Payment received. Your interviews are ready.");
          } else {
            setState("idle");
            setMsg(j.error || "Payment received. It can take a minute to show here: refresh shortly.");
          }
          router.refresh();
        },
      });
      rz.on("payment.failed", (e) => {
        setState("idle");
        setMsg(e.error?.description ? `Payment failed: ${e.error.description}` : "Payment failed. No money was taken; please try again.");
      });
      rz.open();
    } catch (e) {
      setState("idle");
      setMsg(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  };

  return (
    <div className="space-y-2">
      <Button type="button" variant={variant} className="w-full" disabled={disabled || state === "busy"} onClick={() => void buy()}>
        {state === "busy" ? "Opening payment…" : state === "done" ? "Paid" : label}
      </Button>
      {msg && (
        <p role="status" className={`text-xs ${state === "done" ? "text-ok" : "text-muted"}`}>
          {msg}
        </p>
      )}
    </div>
  );
}
