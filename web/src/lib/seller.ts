/**
 * Who sells TRINETRA: shown on the legal pages, the contact page and receipts. Razorpay checks these pages before
 * it activates payments. Set them in Vercel (and .env.local):
 *   NEXT_PUBLIC_SELLER_NAME      your full legal name (an individual seller)
 *   NEXT_PUBLIC_SELLER_ADDRESS   your postal address (city, state, PIN)
 *   NEXT_PUBLIC_SUPPORT_EMAIL    the email students write to
 *   NEXT_PUBLIC_SUPPORT_PHONE    optional phone number
 *   NEXT_PUBLIC_SELLER_GSTIN     only if you register for GST
 * The owner chose (2026-12-21) to show no personal name or address: pages say TRINETRA is run by a team of IIM students
 * and give the support email. If NEXT_PUBLIC_SELLER_NAME / _ADDRESS are set later (Razorpay may ask), they are shown too.
 */
export const SELLER = {
  /** Who runs TRINETRA, in words (shown when no legal name is set). */
  team: "a team of IIM students",
  name: process.env.NEXT_PUBLIC_SELLER_NAME || "",
  address: process.env.NEXT_PUBLIC_SELLER_ADDRESS || "",
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "trinetra.decisions@gmail.com",
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || "",
  gstin: process.env.NEXT_PUBLIC_SELLER_GSTIN || "",
};
/** "a team of IIM students", plus the legal name and address when they are set. */
export const sellerLine = () => [SELLER.team, SELLER.name, SELLER.address].filter(Boolean).join(", ");
export const sellerReady = () => !!(process.env.NEXT_PUBLIC_SELLER_NAME && process.env.NEXT_PUBLIC_SELLER_ADDRESS && process.env.NEXT_PUBLIC_SUPPORT_EMAIL);
/** Date the legal pages were last changed (update when you edit them). */
export const POLICIES_UPDATED = "18 December 2026";
