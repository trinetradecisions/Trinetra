"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui";

/** Shown when a page fails to render. Students see a way forward, not a stack trace. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="font-display text-3xl font-medium">Something went wrong on our side</h1>
      <p className="mt-3 text-muted">Your answers and results are saved. Try again; if it keeps happening, tell us what you were doing.</p>
      {error.digest && <p className="mt-2 text-xs text-muted">Reference: {error.digest}</p>}
      <div className="mt-8 flex justify-center gap-3">
        <Button onClick={() => reset()}>Try again</Button>
        <Link href="/contact" className="inline-flex items-center rounded-full px-4 py-2 text-sm font-medium text-muted hover:text-ink">
          Contact us
        </Link>
      </div>
    </main>
  );
}
