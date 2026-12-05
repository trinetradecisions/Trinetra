/**
 * Supabase settings. The URL and publishable (anon) key are public by design; the secret (service role) key is server-only.
 * New Supabase projects call them "publishable" and "secret" keys; older ones "anon" and "service_role". Either works.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** True when the app can talk to Supabase. Without it the app shows setup steps instead of crashing. */
export const supabaseConfigured = () => !!(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

/** Google sign-in button is shown only when it has been enabled in Supabase (Auth → Providers → Google). */
export const googleAuthEnabled = () => process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";
