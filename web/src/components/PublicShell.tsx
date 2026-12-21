import Link from "next/link";
import type { ReactNode } from "react";
import { SIGN_OFF } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";
import { ButtonLink, Logo } from "./ui";

/** Header for public pages. */
export function SiteHeader() {
  return (
    <header className="sticky top-3 z-30 mx-auto mt-3 max-w-6xl px-4">
      <div className="glass-strong flex items-center justify-between rounded-full py-2 pr-2 pl-5">
        <Link href="/" aria-label={`${SITE_NAME} home`}>
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm">
          <Link href="/placement-test" className="hidden rounded-full px-4 py-2 font-medium text-muted hover:text-ink md:inline-block">
            The test
          </Link>
          <Link href="/about" className="hidden rounded-full px-4 py-2 font-medium text-muted hover:text-ink lg:inline-block">
            Our story
          </Link>
          <Link href="/pricing" className="hidden rounded-full px-4 py-2 font-medium text-muted hover:text-ink sm:inline-block">
            Pricing
          </Link>
          <Link href="/login" className="rounded-full px-4 py-2 font-medium text-muted hover:text-ink">
            Sign in
          </Link>
          <ButtonLink href="/login?mode=signup">Start free</ButtonLink>
        </nav>
      </div>
    </header>
  );
}

const LINKS: [string, string][] = [
  ["/placement-test", "About the test"],
  ["/pricing", "Pricing"],
  ["/about", "Our story"],
  ["/contact", "Contact"],
  ["/terms", "Terms"],
  ["/privacy", "Privacy"],
  ["/refunds", "Refunds"],
];

/** Footer for public pages, with the policy links Razorpay and students look for. */
export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-6xl px-5 pt-6 pb-10 text-sm text-muted">
      <div className="flex flex-col gap-5 border-t border-line pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Logo />
          <p className="font-display text-sm font-medium text-ink">{SIGN_OFF}</p>
          <p className="max-w-xs text-xs">A practice tool: scores are guidance, not a hiring decision.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="hover:text-ink">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** A public text page: header, a readable column, footer. */
export function PublicPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 pt-14 pb-16">
        <h1 className="font-display text-4xl font-medium sm:text-5xl">{title}</h1>
        {intro && <div className="mt-4 text-lg leading-relaxed text-muted">{intro}</div>}
        <div className="prose-legal mt-10 space-y-8">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** A section of a text page. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="space-y-3 leading-relaxed text-ink/85">{children}</div>
    </section>
  );
}
