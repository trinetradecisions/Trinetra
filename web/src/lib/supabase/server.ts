import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { isAdminClaims } from "../admin-path";
import { cache } from "react";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "./env";

/** Supabase on the server, acting as the signed-in student (RLS applies). */
export async function createClient() {
  const store = await cookies();
  // The Supabase client reads Date.now() (session expiry): mark this as request-time work for Cache Components.
  await io();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Admin client (secret / service-role key): bypasses RLS. Use ONLY on the server, ONLY after checking who the user is,
 * and only for writes students must not be able to make themselves (scores, parsed resumes, readiness).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!supabaseConfigured() || !key) throw new Error("Supabase secret key is not set (SUPABASE_SECRET_KEY).");
  return createPlainClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface SessionUser {
  id: string;
  email: string | null;
  /** An admin (app_metadata.user_role = 'admin'): not held to free-plan limits. */
  admin?: boolean;
}

/** The signed-in user, verified from the session token, or null. */
// Wrapped in React cache(): the layout and the page both ask for the user, but it is checked once per request.
export const getUser = cache(async function getUser(): Promise<SessionUser | null> {
  if (!supabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (!c?.sub) return null;
  return { id: c.sub, email: typeof c.email === "string" ? c.email : null, admin: isAdminClaims(c) };
});

/** For API routes: the user plus a session client, or a ready-made 401 response. */
export async function requireUser(): Promise<
  { user: SessionUser; supabase: Awaited<ReturnType<typeof createClient>>; error?: never } | { error: Response; user?: never; supabase?: never }
> {
  if (!supabaseConfigured()) return { error: Response.json({ error: "Supabase is not configured." }, { status: 503 }) };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (!c?.sub) return { error: Response.json({ error: "Please sign in." }, { status: 401 }) };
  return { user: { id: c.sub, email: typeof c.email === "string" ? c.email : null, admin: isAdminClaims(c) }, supabase };
}
