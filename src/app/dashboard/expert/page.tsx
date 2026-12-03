import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ChangePlanButton } from "@/components/expert/change-plan-button";
import { Button } from "@/components/ui/button";
import { EXPERT_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import { EXPERT_FEATURES } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { getExpertQuotaUsage } from "@/lib/expert/usage";
import { signOut } from "../actions";

export default async function ExpertHubPage() {
  const { supabase, user, tier } = await loadExpertPage();
  const isExpert = tier === "expert";
  const usage = isExpert ? await getExpertQuotaUsage(supabase, user.id).catch(() => []) : [];

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro={tier !== "free"} isExpert={tier === "expert"} onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-violet-light">
          Tavyra Expert
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Espace Expert
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-foreground-muted">
          {isExpert
            ? "Toutes tes fonctionnalités avancées, au même endroit. Choisis une section pour commencer."
            : "Apprends, entraîne-toi et fais-toi accompagner avec les fonctionnalités avancées de Tavyra."}
        </p>

        {!isExpert && (
          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-accent-violet/30 bg-accent-violet/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-foreground">
              Ces sections sont réservées au plan Expert —{" "}
              <span className="font-semibold">
                {EXPERT_PLAN_PRICE_EUR.toFixed(2).replace(".", ",")} € / mois
              </span>
              , tout le plan Pro inclus.
            </p>
            {tier === "pro" ? (
              <ChangePlanButton target="expert" fullWidth={false}>
                Passer à Expert
              </ChangePlanButton>
            ) : (
              <Button href="/checkout?plan=expert">Passer à Expert</Button>
            )}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {EXPERT_FEATURES.map((feature) => (
            <Link
              key={feature.slug}
              href={feature.href}
              className="lift flex flex-col rounded-2xl border border-border-subtle bg-background-card p-5"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">{feature.label}</span>
                {!isExpert && (
                  <span className="rounded-full bg-overlay/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase text-foreground-muted">
                    Expert
                  </span>
                )}
              </span>
              <span className="mt-2 text-xs leading-relaxed text-foreground-muted">{feature.tagline}</span>
              <span className="mt-auto pt-4 text-xs font-medium text-accent-violet-light">
                {isExpert ? "Ouvrir →" : "Découvrir →"}
              </span>
            </Link>
          ))}
        </div>

        {isExpert && usage.length > 0 && (
          <section className="mt-10">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Ton utilisation ce mois-ci</h2>
            <p className="mt-1 text-xs text-foreground-muted">
              Les compteurs se réinitialisent au renouvellement de ton abonnement.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {usage.map((u) => {
                const percent = u.limit > 0 ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 100;
                return (
                  <div key={u.feature} className="rounded-xl border border-border-subtle bg-background-card p-4">
                    <p className="text-xs text-foreground-muted">{u.description}</p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {u.used} / {u.limit}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-overlay/[0.08]">
                      <div className="h-full rounded-full bg-brand-via" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
