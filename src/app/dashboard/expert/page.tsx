import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  IconAward,
  IconBriefcase,
  IconClipboard,
  IconFile,
  IconMic,
} from "@/components/dashboard/icons";
import { IconBrain, IconChartLine, IconTarget } from "@/components/marketing/icons";
import { EXPERT_FEATURES } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { getExpertQuotaUsage } from "@/lib/expert/usage";
import { signOut } from "../actions";

const ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  "/dashboard/expert/mentor": IconBrain,
  "/dashboard/expert/vocal": IconMic,
  "/dashboard/expert/objectifs": IconTarget,
  "/dashboard/expert/missions": IconClipboard,
  "/dashboard/expert/simulateur": IconBriefcase,
  "/dashboard/expert/documents": IconFile,
  "/dashboard/expert/examens": IconAward,
  "/dashboard/expert/analytique": IconChartLine,
};

// Regroupement par usage : être accompagné, s'entraîner, analyser.
const GROUPS: { title: string; hrefs: string[] }[] = [
  {
    title: "Être accompagné",
    hrefs: ["/dashboard/expert/mentor", "/dashboard/expert/vocal", "/dashboard/expert/objectifs"],
  },
  {
    title: "S'entraîner",
    hrefs: ["/dashboard/expert/simulateur", "/dashboard/expert/missions", "/dashboard/expert/examens"],
  },
  {
    title: "Analyser",
    hrefs: ["/dashboard/expert/documents", "/dashboard/expert/analytique"],
  },
];

export default async function ExpertHubPage() {
  // loadExpertPage renvoie vers les offres tout compte non Expert.
  const { supabase, user } = await loadExpertPage();
  const usage = await getExpertQuotaUsage(supabase, user.id).catch(() => []);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-6xl">
        <header>
          <h1 className="text-2xl text-foreground sm:text-[28px]">Espace Expert</h1>
          <p className="mt-1 max-w-2xl text-sm text-foreground-muted">
            Tes outils avancés pour apprendre, t&apos;entraîner en situation réelle et suivre ta progression.
          </p>
        </header>

        <div className="mt-8 space-y-8">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="text-[13px] font-semibold text-foreground-muted">{group.title}</h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.hrefs.map((href) => {
                  const feature = EXPERT_FEATURES.find((f) => f.href === href);
                  if (!feature) return null;
                  const Icon = ICONS[href];
                  return (
                    <Link
                      key={href}
                      href={href}
                      className="surface-card group flex items-start gap-3.5 rounded-xl border border-border-subtle bg-background-card p-4 transition-colors hover:border-overlay/[0.18]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-foreground-muted transition-colors group-hover:text-accent-violet-light">
                        {Icon && <Icon width={17} height={17} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-foreground">{feature.label}</span>
                          <span className="text-foreground-muted transition-transform group-hover:translate-x-0.5">→</span>
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-foreground-muted">{feature.tagline}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {usage.length > 0 && (
          <section className="mt-10">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-foreground">Ton utilisation ce mois-ci</h2>
              <span className="text-xs text-foreground-muted">réinitialisée à chaque renouvellement</span>
            </div>
            <div className="surface-card mt-3 overflow-hidden rounded-xl border border-border-subtle bg-background-card">
              <ul className="divide-y divide-border-subtle">
                {usage.map((u) => {
                  const percent = u.limit > 0 ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 100;
                  return (
                    <li key={u.feature} className="flex items-center gap-4 px-4 py-3">
                      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{u.description}</span>
                      <div className="hidden w-40 sm:block">
                        <div className="h-1 overflow-hidden rounded-full bg-overlay/[0.08]">
                          <div className="h-full rounded-full bg-accent-violet" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                      <span className="w-16 shrink-0 text-right text-xs tabular-nums text-foreground-muted">
                        {u.used} / {u.limit}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
