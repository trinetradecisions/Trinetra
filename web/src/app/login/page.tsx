import type { Metadata } from "next";
import SetupNotice from "@/components/SetupNotice";
import LoginForm from "@/components/LoginForm";
import { googleAuthEnabled, supabaseConfigured } from "@/lib/supabase/env";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = {
  title: "Sign in or create your free account",
  description: "Sign in to Trinetra to take the adaptive placement diagnostic and practise voice mock interviews.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (!supabaseConfigured()) return <SetupNotice />;
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/dashboard";
  const error = typeof sp.error === "string" ? sp.error : "";
  return <LoginForm next={next} google={googleAuthEnabled()} initialError={error} signup={sp.mode === "signup"} />;
}
