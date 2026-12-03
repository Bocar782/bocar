import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertFeature } from "@/lib/expert/features";
import { parseMissionRow, parseSubmissionRow, type MissionSubmission } from "@/lib/expert/missions";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { MissionsClient } from "./missions-client";

export default async function MissionsPage() {
  const feature = getExpertFeature("missions");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const [{ data: missionRows }, { data: subRows }] = await Promise.all([
    supabase.from("missions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
    supabase
      .from("mission_submissions")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const missions = (missionRows ?? []).map(parseMissionRow);
  const submissions: Record<string, MissionSubmission[]> = {};
  for (const row of subRows ?? []) {
    const key = row.mission_id as string;
    (submissions[key] ??= []).push(parseSubmissionRow(row));
  }

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <MissionsClient initialMissions={missions} initialSubmissions={submissions} />
        </div>
      </div>
    </DashboardShell>
  );
}
