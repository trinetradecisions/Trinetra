import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/PublicShell";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-xl px-5 py-24 text-center">
        <p className="font-display text-6xl font-medium text-brand">404</p>
        <h1 className="mt-4 font-display text-3xl font-medium">This page does not exist</h1>
        <p className="mt-3 text-muted">The link may be old or mistyped. Your progress is safe.</p>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink href="/dashboard">Go to my home</ButtonLink>
          <ButtonLink href="/" variant="secondary">
            TRINETRA home
          </ButtonLink>
        </div>
        <p className="mt-6 text-sm text-muted">
          Need help? <Link href="/contact" className="text-brand hover:underline">Contact us</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
