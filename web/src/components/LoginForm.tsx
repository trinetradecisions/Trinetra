"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Field, Input, Logo, Notice } from "./ui";

type Mode = "signin" | "signup" | "reset";

const friendly = (msg: string) =>
  /invalid login/i.test(msg)
    ? "Wrong email or password."
    : /already registered/i.test(msg)
      ? "This email already has an account. Sign in instead."
      : /password/i.test(msg) && /characters/i.test(msg)
        ? "Use a password with at least 8 characters."
        : /email not confirmed/i.test(msg)
          ? "Please confirm your email first: check your inbox for the link."
          : msg;

export default function LoginForm({ next, google, initialError, signup = false }: { next: string; google: boolean; initialError: string; signup?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(signup ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ? "That sign-in link did not work. Please try again." : "");
  const [info, setInfo] = useState("");

  const callback = (to: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(to)}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const supabase = createClient();
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next);
        router.refresh();
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: callback("/profile?welcome=1") },
        });
        if (error) throw error;
        if (data.session) {
          router.replace("/profile?welcome=1");
          router.refresh();
        } else setInfo("Check your email and click the link to confirm your account.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback("/reset-password") });
        if (error) throw error;
        setInfo("If this email has an account, a reset link is on its way.");
      }
    } catch (err) {
      setError(friendly((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const withGoogle = async () => {
    setError("");
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(next) } });
    if (error) setError(friendly(error.message));
  };

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-5xl items-center gap-10 px-5 py-10 lg:grid-cols-2">
      <section className="hidden lg:block">
        <Link href="/" aria-label="TRINETRA home">
          <Logo className="text-lg" />
        </Link>
        <h1 className="mt-10 text-[2.75rem] leading-[1.08] font-medium">Walk into placements already practised.</h1>
        <ul className="mt-8 space-y-4 text-[15px] text-muted">
          {[
            "An adaptive diagnostic: aptitude, situational judgement and a test for your target role.",
            "Voice mock interviews built from your own resume, for any stream.",
            "Honest reports: what you said, how it sounded, and what to fix.",
          ].map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${i === 2 ? "bg-kumkum" : "bg-brand"}`} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </section>

      <Card className="glass-strong w-full max-w-md justify-self-center rounded-[30px] p-7 sm:p-9">
        <Link href="/" className="lg:hidden">
          <Logo />
        </Link>
        <h2 className="mt-6 font-display text-2xl font-medium lg:mt-0">
          {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {mode === "signin" ? "Sign in to continue your preparation." : mode === "signup" ? "Free for students. Takes a minute." : "We'll email you a link."}
        </p>

        {google && mode !== "reset" && (
          <>
            <Button variant="secondary" className="mt-5 w-full" onClick={() => void withGoogle()} type="button">
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.7 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.3 6.6 2.3 12s4.3 9.8 9.7 9.8c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" />
              </svg>
              Continue with Google
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />
              or with email
              <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={submit} className={`space-y-4 ${google && mode !== "reset" ? "" : "mt-5"}`}>
          {mode === "signup" && (
            <Field label="Your name">
              <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
            </Field>
          )}
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </Field>
          {mode !== "reset" && (
            <Field label="Password" hint={mode === "signup" ? "at least 8 characters" : undefined}>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? 8 : undefined}
              />
            </Field>
          )}
          {error && <Notice tone="bad">{error}</Notice>}
          {info && <Notice tone="ok">{info}</Notice>}
          <Button className="w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm text-muted">
          {mode === "signin" ? (
            <>
              <button className="hover:text-ink" onClick={() => setMode("signup")}>
                New here? <span className="text-brand">Create an account</span>
              </button>
              <button className="hover:text-ink" onClick={() => setMode("reset")}>
                Forgot password?
              </button>
            </>
          ) : (
            <button className="hover:text-ink" onClick={() => setMode("signin")}>
              Already have an account? <span className="text-brand">Sign in</span>
            </button>
          )}
        </div>
      </Card>
    </main>
  );
}
