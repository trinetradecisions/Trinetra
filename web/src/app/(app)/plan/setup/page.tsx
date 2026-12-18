import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PlanSetup from "@/components/PlanSetup";
import { prepInputs } from "@/lib/prep";
import { createClient, getUser } from "@/lib/supabase/server";
import { istToday } from "@/lib/weekly-plan";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Build my weekly plan" };

export default async function PlanSetupPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const inputs = await prepInputs(await createClient(), user.id);
  return (
    <PlanSetup
      concepts={inputs.concepts}
      target={inputs.target}
      fromDreamJob={!!inputs.job}
      previous={inputs.saved?.answers ?? null}
      today={istToday()}
      available={inputs.available}
    />
  );
}
