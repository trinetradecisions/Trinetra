// Checks every product against the owner's profit rule (25%+ after marketing, gateway, full use and fixed costs).
// Run: npx tsx scripts/margins.mts   (exits 1 if a product fails at today's costs, not GST-registered)
import { COSTS, PRODUCTS, margin, perInterview } from "../src/lib/pricing";

let failed = false;
console.log(
  `Assumptions: ₹${COSTS.perInterview}/interview (₹${COSTS.perInterviewBusinessVoice} on Sarvam Business), gateway ${COSTS.gateway * 100}%, marketing ${COSTS.marketing * 100}%, fixed ₹${COSTS.fixedPerSale}/sale + ₹${COSTS.fixedPerExtraPassMonth}/extra pass month\n`,
);
const pct = (s: number) => `${Math.round(s * 100)}%`.padStart(4);
console.log(`${"".padEnd(5)}${"Product".padEnd(14)}${"Price".padStart(6)}  Int  Each   | today  | Sarvam Business | if GST-registered`);
for (const p of PRODUCTS) {
  const now = margin(p);
  const biz = margin(p, false, COSTS.perInterviewBusinessVoice);
  const gst = margin(p, true);
  const ok = now.share >= COSTS.minProfit;
  if (!ok) failed = true;
  console.log(
    `${ok ? "ok   " : "FAIL "}${p.name.padEnd(14)}${("₹" + p.price).padStart(6)}  ${String(p.interviews).padStart(3)}  ₹${String(perInterview(p)).padEnd(5)} | ₹${String(now.profit).padStart(3)} ${pct(now.share)} | ₹${String(biz.profit).padStart(3)} ${pct(biz.share)}        | ₹${String(gst.profit).padStart(3)} ${pct(gst.share)}${gst.share < COSTS.minProfit ? " (under 25%)" : ""}`,
  );
}
process.exit(failed ? 1 : 0);
