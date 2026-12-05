"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-fetches the server data every 30 seconds while the tab is visible ("live" numbers). */
export default function AutoRefresh({ at }: { at: string }) {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 30_000);
    return () => clearInterval(t);
  }, [paused, router]);
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted">
      <span className={`h-2 w-2 rounded-full ${paused ? "bg-ink/25" : "bg-ok motion-safe:animate-pulse"}`} aria-hidden />
      Updated {new Date(at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      <button className="font-medium text-brand hover:underline" onClick={() => setPaused((p) => !p)}>
        {paused ? "Resume live" : "Pause"}
      </button>
    </span>
  );
}
