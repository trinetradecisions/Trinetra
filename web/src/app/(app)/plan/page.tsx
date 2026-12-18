import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PlanView from "@/components/PlanView";
import { loadPlan } from "@/lib/plan";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "My plan" };

export default async function PlanPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const plan = await loadPlan(await createClient(), user.id);
  return <PlanView plan={plan} />;
}
