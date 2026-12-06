"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "./ui";

const NAV: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/dashboard", label: "Dashboard", icon: <path d="M3 12l9-8 9 8M5 10v10h14V10" /> },
  { href: "/profile", label: "Profile", icon: <path d="M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0" /> },
  { href: "/aptitude", label: "Aptitude", icon: <path d="M4 19h16M7 16V9m5 7V5m5 11v-4" /> },
  { href: "/interview", label: "Interview", icon: <path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3" /> },
  { href: "/resume-check", label: "Resume", icon: <path d="M7 3h7l5 5v13H7zM14 3v5h5M9.5 15.5l2 2 4-4.5" /> },
  { href: "/review", label: "Review", icon: <path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z" /> },
  { href: "/reports", label: "Reports", icon: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" /> },
];

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

/** Signed-in layout: sidebar on desktop, top bar + bottom tabs on phones. */
export default function AppShell({ email, children }: { email: string | null; children: ReactNode }) {
  const path = usePathname();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <div className="no-print sticky top-0 hidden h-dvh p-4 pr-0 lg:block">
        <aside className="glass flex h-full flex-col rounded-[28px] px-3 py-6">
          <Link href="/dashboard" className="px-3" aria-label="TRINETRA dashboard">
            <Logo />
          </Link>
          <nav className="mt-9 space-y-1" aria-label="Main">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active(n.href) ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[14px] font-medium transition ${
                  active(n.href)
                    ? "bg-white text-brand shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_8px_20px_-12px_rgba(22,27,74,0.35)]"
                    : "text-muted hover:bg-white/55 hover:text-ink"
                }`}
              >
                <Icon>{n.icon}</Icon>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto rounded-2xl bg-white/50 p-3 text-sm">
            <p className="truncate text-xs text-muted" title={email ?? ""}>
              {email}
            </p>
            <form action="/auth/signout" method="post" className="mt-2">
              <button className="text-sm font-medium text-ink/80 hover:text-brand">Sign out</button>
            </form>
          </div>
        </aside>
      </div>

      <header className="no-print glass sticky top-0 z-20 flex items-center justify-between rounded-none border-x-0 border-t-0 px-4 py-3 lg:hidden">
        <Link href="/dashboard" aria-label="TRINETRA dashboard">
          <Logo />
        </Link>
        <form action="/auth/signout" method="post">
          <button className="text-sm font-medium text-muted hover:text-ink">Sign out</button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">{children}</main>

      <nav
        className="no-print glass-strong fixed inset-x-3 bottom-3 z-20 grid grid-cols-7 rounded-[22px] px-1 lg:hidden"
        aria-label="Main"
      >
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n.href) ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active(n.href) ? "text-brand" : "text-muted"}`}
          >
            <Icon>{n.icon}</Icon>
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
