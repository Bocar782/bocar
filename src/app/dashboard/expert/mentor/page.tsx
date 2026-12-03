import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertFeature } from "@/lib/expert/features";
import { getMentorProfile, listMentorMessages } from "@/lib/expert/mentor";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { MentorClient } from "./mentor-client";

export default async function MentorPage() {
  const feature = getExpertFeature("mentor");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const [profile, messages] = await Promise.all([
    getMentorProfile(supabase, user.id),
    listMentorMessages(supabase, user.id, 40).catch(() => []),
  ]);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <MentorClient
            initialMessages={messages.map((m) => ({ id: String(m.id), role: m.role, content: m.content, channel: m.channel }))}
            initialGoals={profile.goals}
            initialLevel={profile.level}
            memorySummary={profile.memorySummary}
            difficulties={profile.difficulties}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
