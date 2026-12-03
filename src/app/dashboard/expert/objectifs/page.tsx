import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertFeature } from "@/lib/expert/features";
import { parseGoalRow } from "@/lib/expert/goals";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { GoalsClient } from "./goals-client";

export default async function GoalsPage() {
  const feature = getExpertFeature("objectifs");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const { data } = await supabase
    .from("goals")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const goals = (data ?? []).map(parseGoalRow);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <GoalsClient initialGoals={goals} />
        </div>
      </div>
    </DashboardShell>
  );
}
