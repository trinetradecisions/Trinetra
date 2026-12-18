"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { PlanBrief } from "@/lib/my-plan";
import InstallApp from "./InstallApp";
import { PlanSidebarCard, TodayStrip } from "./PlanBrief";
import { Logo } from "./ui";

type Item = { href: string; label: string; icon: ReactNode };

const I = {
  home: <path d="M3 12l9-8 9 8M5 10v10h14V10" />,
  plan: <path d="M8 6h12M8 12h12M8 18h12M3.5 6l1 1 2-2M3.5 12l1 1 2-2M4 18h.01" />,
  dream: <path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z" />,
  aptitude: <path d="M4 19h16M7 16V9m5 7V5m5 11v-4" />,
  interview: <path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3" />,
  resume: <path d="M7 3h7l5 5v13H7zM14 3v5h5M9.5 15.5l2 2 4-4.5" />,
  review: <path d="M4 5h16v11H8l-4 4zM8 9h8M8 12h5" />,
  reports: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />,
  profile: <path d="M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0" />,
  billing: <path d="M3 7h18v10H3zM3 11h18M7 15h3" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
};

/** The journey: plan it, prepare, then see how you did. */
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "",
    items: [
      { href: "/dashboard", label: "Home", icon: I.home },
      { href: "/plan", label: "My plan", icon: I.plan },
      { href: "/dream-job", label: "Dream job", icon: I.dream },
    ],
  },
  {
    label: "Prepare",
    items: [
      { href: "/aptitude", label: "Aptitude", icon: I.aptitude },
      { href: "/interview", label: "Interview", icon: I.interview },
      { href: "/resume-check", label: "Resume", icon: I.resume },
    ],
  },
  {
    label: "Your results",
    items: [
      { href: "/review", label: "Review", icon: I.review },
      { href: "/reports", label: "Reports", icon: I.reports },
      { href: "/profile", label: "Profile", icon: I.profile },
      { href: "/billing", label: "Plans", icon: I.billing },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);
/** Policy pages, reachable from every signed-in page too (students look for them; Razorpay checks for them). */
const LEGAL: [string, string][] = [
  ["/pricing", "Pricing"],
  ["/contact", "Contact"],
  ["/terms", "Terms"],
  ["/privacy", "Privacy"],
  ["/refunds", "Refunds"],
];

function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Policies" className={`flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted ${className}`}>
      {LEGAL.map(([href, label]) => (
        <Link key={href} href={href} className="hover:text-ink">
          {label}
        </Link>
      ))}
    </nav>
  );
}
/** Phone tabs: the four used most, plus More for the rest. */
const TABS = ["/dashboard", "/plan", "/aptitude", "/interview"].map((h) => ALL.find((i) => i.href === h)!);
const MORE = ALL.filter((i) => !TABS.includes(i));

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

/** Signed-in layout: sidebar on desktop, top bar + bottom tabs on phones. */
export default function AppShell({ email, plan = null, children }: { email: string | null; plan?: PlanBrief | null; children: ReactNode }) {
  const path = usePathname();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE.some((i) => active(i.href));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <div className="no-print sticky top-0 hidden h-dvh p-4 pr-0 lg:block">
        <aside className="glass flex h-full flex-col overflow-y-auto rounded-[28px] px-3 py-6">
          <Link href="/dashboard" className="px-3" aria-label="TRINETRA dashboard">
            <Logo />
          </Link>
          <nav className="mt-8 space-y-5" aria-label="Main">
            {GROUPS.map((g) => (
              <div key={g.label || "start"} className="space-y-1">
                {g.label && <p className="px-3.5 pb-1 text-xs font-medium text-muted/80">{g.label}</p>}
                {g.items.map((n) => (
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
              </div>
            ))}
          </nav>
          <div className="mt-auto space-y-3 pt-6">
          {plan && <PlanSidebarCard plan={plan} current={path} />}
          <div className="rounded-2xl bg-white/50 p-3 text-sm">
            <p className="truncate text-xs text-muted" title={email ?? ""}>
              {email}
            </p>
            <form action="/auth/signout" method="post" className="mt-2">
              <button className="text-sm font-medium text-ink/80 hover:text-brand">Sign out</button>
            </form>
          </div>
          <LegalLinks className="px-2" />
          </div>
        </aside>
      </div>

      <header className="no-print glass sticky top-0 z-20 flex items-center justify-between rounded-none border-x-0 border-t-0 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 lg:hidden">
        <Link href="/dashboard" aria-label="TRINETRA dashboard">
          <Logo />
        </Link>
        <form action="/auth/signout" method="post">
          <button className="text-sm font-medium text-muted hover:text-ink">Sign out</button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
        <InstallApp show={path === "/dashboard"} />
        {plan && <TodayStrip plan={plan} current={path} />}
        {children}
      </main>

      {moreOpen && (
        <div className="no-print fixed inset-0 z-30 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-ink/20" />
          <nav
            id="more-menu"
            aria-label="More"
            className="glass-strong absolute inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] grid grid-cols-3 gap-1 rounded-[22px] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            {MORE.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setMoreOpen(false)}
                aria-current={active(n.href) ? "page" : undefined}
                className={`flex flex-col items-center gap-1.5 rounded-2xl py-3.5 text-xs font-medium ${active(n.href) ? "bg-white text-brand" : "text-ink/80 hover:bg-white/60"}`}
              >
                <Icon>{n.icon}</Icon>
                {n.label}
              </Link>
            ))}
            <LegalLinks className="col-span-3 justify-center border-t border-line px-2 pt-2.5 pb-1.5" />
          </nav>
        </div>
      )}

      <nav className="focus-hide no-print glass-strong fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 grid grid-cols-5 rounded-[22px] px-1 lg:hidden" aria-label="Main">
        {TABS.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setMoreOpen(false)}
            aria-current={active(n.href) ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active(n.href) ? "text-brand" : "text-muted"}`}
          >
            <Icon>{n.icon}</Icon>
            {n.label}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-controls="more-menu"
          onClick={() => setMoreOpen((o) => !o)}
          className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${moreOpen || moreActive ? "text-brand" : "text-muted"}`}
        >
          <Icon>{I.more}</Icon>
          More
        </button>
      </nav>
    </div>
  );
}
