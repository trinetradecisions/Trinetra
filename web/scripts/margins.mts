// Checks every product against the owner's profit rule (25%+ after marketing, gateway, full use and fixed costs).
// Run: npx tsx scripts/margins.mts   (exits 1 if a product fails)
import { COSTS, PRODUCTS, margin, perInterview } from "../src/lib/pricing";

let failed = false;
console.log(`Assumptions: ₹${COSTS.perInterview}/interview, gateway ${COSTS.gateway * 100}%, marketing ${COSTS.marketing * 100}%, fixed ₹${COSTS.fixedPerSale}/sale + ₹${COSTS.fixedPerExtraPassMonth}/extra pass month\n`);
for (const p of PRODUCTS) {
  for (const gst of [false, true]) {
    const m = margin(p, gst);
    const ok = m.share >= COSTS.minProfit;
    if (!ok && !gst) failed = true;
    console.log(`${ok ? "ok  " : gst ? "warn" : "FAIL"} ${p.name.padEnd(14)} ₹${p.price} (${p.interviews} interviews, ₹${perInterview(p)} each)${gst ? " if GST-registered" : ""}: cost ₹${m.cost}, profit ₹${m.profit} = ${Math.round(m.share * 100)}%`);
  }
}
process.exit(failed ? 1 : 0);
