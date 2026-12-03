import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertFeature } from "@/lib/expert/features";
import { listMentorMessages } from "@/lib/expert/mentor";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { VoiceClient } from "./voice-client";

export default async function VoicePage() {
  const feature = getExpertFeature("vocal");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const messages = await listMentorMessages(supabase, user.id, 40).catch(() => []);
  const voiceTurns = messages
    .filter((m) => m.channel === "voice")
    .slice(-12)
    .map((m) => ({ id: String(m.id), role: m.role, content: m.content }));

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          {feature.tagline} C&apos;est le même mentor que dans « Mentor IA » : il garde la même mémoire.
        </p>
        <div className="mt-6">
          <VoiceClient initialTurns={voiceTurns} />
        </div>
      </div>
    </DashboardShell>
  );
}
