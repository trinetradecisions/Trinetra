import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { INTERNAL_ADMIN, adminPath, isAdminClaims } from "@/lib/admin-path";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env";

/** Pages that need a signed-in student. API routes check the user themselves (see requireUser). */
const PROTECTED = ["/dashboard", "/profile", "/aptitude", "/interview", "/reports", "/review", "/resume-check", "/plan", "/dream-job", "/billing"];

/**
 * Runs before each page: refreshes the Supabase session cookie and sends signed-out visitors of app pages to /login.
 * Pages and API routes still verify the user themselves; this is the first line, not the only one.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // The internal admin route is never reachable by its own name.
  if (path === INTERNAL_ADMIN || path.startsWith(`${INTERNAL_ADMIN}/`)) return notFound(request);
  if (!supabaseConfigured()) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  // Do not put code between createServerClient and getClaims: it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims?.sub;

  // Hidden admin console: only admins get the rewrite; everyone else (signed out included) sees a plain 404.
  const secret = adminPath();
  if (secret && (path === secret || path.startsWith(`${secret}/`))) {
    if (!isAdminClaims(data?.claims as Record<string, unknown> | undefined)) return notFound(request);
    const url = request.nextUrl.clone();
    url.pathname = INTERNAL_ADMIN + path.slice(secret.length);
    const rewrite = NextResponse.rewrite(url, { request });
    response.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    rewrite.headers.set("X-Robots-Tag", "noindex, nofollow");
    rewrite.headers.set("Cache-Control", "private, no-store");
    return rewrite;
  }

  if (!signedIn && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }
  if (signedIn && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

/** A real 404 page (same as any unknown URL), so the console's path is not confirmed. */
function notFound(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/__not-found";
  return NextResponse.rewrite(url, { status: 404 });
}

export const config = {
  // Skip static files, images and API routes (API routes verify the user themselves).
  matcher: ["/((?!_next/static|_next/image|api/|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
