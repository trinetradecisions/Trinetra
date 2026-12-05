import { Card, Logo } from "./ui";

/** Shown instead of the app when Supabase keys are missing, so a fresh checkout explains itself. */
export default function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-5 py-10">
      <Logo className="text-lg" />
      <Card className="mt-6 space-y-3 text-sm">
        <h1 className="text-xl font-medium">Connect Supabase to continue</h1>
        <p className="text-muted">Accounts, profiles, aptitude results and interview reports are stored in Supabase. Add these to <code>web/.env.local</code> and restart the dev server:</p>
        <pre className="overflow-x-auto rounded-2xl bg-paper p-3 font-mono text-xs leading-relaxed">{`NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable or anon key>
SUPABASE_SECRET_KEY=<secret or service_role key>`}</pre>
        <p className="text-muted">Then run <code>supabase/migrations/20261205000000_init.sql</code> once in the Supabase SQL editor. Full steps: docs/ARCHITECTURE.md, section 9.</p>
      </Card>
    </main>
  );
}
