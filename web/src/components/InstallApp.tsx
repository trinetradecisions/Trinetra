"use client";

import { useEffect, useState } from "react";
import { EyeMark } from "./ui";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "trinetra-install-dismissed";

/**
 * Phones only, on the home screen: offer to install TRINETRA like an app (Android shows the browser's own install
 * dialog; iPhone Safari gets the two-tap instruction). Hidden once installed or dismissed.
 * Mounted in AppShell on every page so Android's one-time install event is not missed; shown only when `show`.
 */
export default function InstallApp({ show }: { show: boolean }) {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "1";
    } catch {}
    if (standalone || dismissed) return;
    const ua = navigator.userAgent;
    const onIos = /iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // Deferred so the state update does not run during the effect's own render pass.
    const t = setTimeout(() => {
      if (onIos) {
        setIos(true);
        setHidden(false);
      }
    }, 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!show || hidden || (!evt && !ios)) return null;

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };
  const install = async () => {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    if (outcome === "accepted") setHidden(true);
    setEvt(null);
  };

  return (
    <div className="no-print mb-5 flex items-center gap-3 rounded-2xl border border-white/70 bg-white/65 p-3.5 shadow-[0_8px_24px_-18px_rgba(22,27,74,0.4)] lg:hidden">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper">
        <EyeMark />
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-semibold">Add TRINETRA to your phone</span>
        <span className="block text-xs text-muted">
          {ios ? "Tap Share, then “Add to Home Screen”." : "Opens full screen, one tap from your home screen."}
        </span>
      </span>
      {evt && (
        <button type="button" onClick={() => void install()} className="min-h-11 rounded-full bg-brand px-4 text-sm font-semibold text-white">
          Install
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Hide" className="grid h-11 w-9 place-items-center text-muted">
        ✕
      </button>
    </div>
  );
}
