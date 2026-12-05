import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/ui";
import { getAdmin } from "@/lib/admin";

// Reads the session on every request.
export const instant = false;

export const metadata: Metadata = { title: "Ops console", robots: { index: false, follow: false, nocache: true } };

/**
 * Hidden admin console (reached only through the secret path the proxy rewrites; see lib/admin-path.ts).
 * Second check here: a non-admin who somehow reaches this route gets the normal 404 page.
 */
export default async function OpsLayout({ children }: LayoutProps<"/ops-internal">) {
  const admin = await getAdmin();
  if (!admin) notFound();
  return (
    <div className="mx-auto min-h-dvh max-w-[1400px] px-4 pb-16 sm:px-6 lg:px-8">
      <header className="glass sticky top-3 z-20 mt-3 flex items-center justify-between gap-4 rounded-full py-2.5 pr-3 pl-5">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium text-white">Ops</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-muted sm:inline">{admin.email}</span>
          <a href="/dashboard" className="rounded-full px-3 py-1.5 font-medium text-brand hover:bg-white/60">
            Student app
          </a>
        </div>
      </header>
      <main className="pt-8">{children}</main>
    </div>
  );
}
