/**
 * Who sells TRINETRA: shown on the legal pages, the contact page and receipts. Razorpay checks these pages before
 * it activates payments. Set them in Vercel (and .env.local):
 *   NEXT_PUBLIC_SELLER_NAME      your full legal name (an individual seller)
 *   NEXT_PUBLIC_SELLER_ADDRESS   your postal address (city, state, PIN)
 *   NEXT_PUBLIC_SUPPORT_EMAIL    the email students write to
 *   NEXT_PUBLIC_SUPPORT_PHONE    optional phone number
 *   NEXT_PUBLIC_SELLER_GSTIN     only if you register for GST
 * Until they are set, the pages show clearly marked placeholders.
 */
export const SELLER = {
  name: process.env.NEXT_PUBLIC_SELLER_NAME || "[Seller's full legal name]",
  address: process.env.NEXT_PUBLIC_SELLER_ADDRESS || "[Postal address, city, state, PIN]",
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "[support email]",
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || "",
  gstin: process.env.NEXT_PUBLIC_SELLER_GSTIN || "",
};
export const sellerReady = () => !!(process.env.NEXT_PUBLIC_SELLER_NAME && process.env.NEXT_PUBLIC_SELLER_ADDRESS && process.env.NEXT_PUBLIC_SUPPORT_EMAIL);
/** Date the legal pages were last changed (update when you edit them). */
export const POLICIES_UPDATED = "18 December 2026";
