/**
 * Hidden admin console. The public URL comes from ADMIN_CONSOLE_PATH (default "ops/console-x9"); the proxy rewrites it to
 * the internal route /ops-internal, which returns 404 when requested directly. The path only keeps the console out of
 * sight: the real lock is the admin role (JWT app_metadata.user_role = 'admin'), checked by the proxy, the page,
 * the API routes and Postgres itself (RLS + is_admin() inside every admin function).
 */
export const INTERNAL_ADMIN = "/ops-internal";

export function adminPath(): string | null {
  const raw = (process.env.ADMIN_CONSOLE_PATH ?? "ops/console-x9").trim().replace(/^\/+|\/+$/g, "");
  if (raw === "off" || !raw) return null;
  // Letters, digits, dashes and slashes only; never a path the app already uses.
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/i.test(raw) || /^(api|dashboard|profile|aptitude|interview|reports|review|login|auth|ops-internal)(\/|$)/.test(raw)) return null;
  return `/${raw}`;
}

/** Admin role from verified JWT claims (app_metadata is writable only with the service key, never by the student). */
export function isAdminClaims(claims: Record<string, unknown> | null | undefined): boolean {
  const meta = claims?.app_metadata as { user_role?: unknown } | undefined;
  return meta?.user_role === "admin";
}
