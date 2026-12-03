import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertFeature } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { publicSimulation } from "@/lib/expert/simulations";
import { signOut } from "../../actions";
import { SimulatorClient } from "./simulator-client";

export default async function SimulatorPage() {
  const feature = getExpertFeature("simulateur");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const { data } = await supabase
    .from("simulations")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const simulations = (data ?? []).map(publicSimulation);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <SimulatorClient initialSimulations={simulations} />
        </div>
      </div>
    </DashboardShell>
  );
}
