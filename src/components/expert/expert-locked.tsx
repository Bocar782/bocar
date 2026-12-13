import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { CheckoutButton } from "@/components/checkout-link";
import { IconLock } from "@/components/dashboard/icons";
import { ChangePlanButton } from "@/components/expert/change-plan-button";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/dashboard/actions";
import { EXPERT_PLAN_PRICE_EUR, type PlanTier } from "@/lib/courses/plan";
import type { ExpertFeature } from "@/lib/expert/features";

// Page affichée aux utilisateurs non Expert qui ouvrent une section Expert :
// présentation réelle de la fonctionnalité + bouton pour passer à Expert.
// Aucune donnée ni action Expert n'est accessible ici (les routes API
// revérifient de toute façon le palier côté serveur).
export function ExpertLocked({
  feature,
  tier,
  userEmail,
}: {
  feature: ExpertFeature;
  tier: PlanTier;
  userEmail: string;
}) {
  return (
    <DashboardShell userEmail={userEmail} isPro={tier !== "free"} onSignOut={signOut}>
      <div className="mx-auto w-full max-w-2xl">
        <div className="rounded-xl border border-border-subtle bg-background-card p-6 sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-violet/12 px-3 py-1 text-xs font-semibold text-accent-violet-light">
            <IconLock width={13} height={13} />
            Réservé au plan Expert
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {feature.label}
          </h1>
          <p className="mt-2 text-base font-medium text-foreground">{feature.tagline}</p>
          <p className="mt-3 text-sm leading-relaxed text-foreground-muted">{feature.description}</p>

          <ul className="mt-6 space-y-2.5 text-sm text-foreground">
            {feature.benefits.map((benefit) => (
              <li key={benefit} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-violet/20 text-[11px] text-accent-violet-light">
                  ✓
                </span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-border-subtle pt-6">
            <p className="text-sm text-foreground-muted">
              Tavyra Expert —{" "}
              <span className="font-semibold text-foreground">
                {EXPERT_PLAN_PRICE_EUR.toFixed(2).replace(".", ",")} € / mois
              </span>
              , tout le plan Pro inclus. Résiliable à tout moment.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              {tier === "pro" ? (
                <ChangePlanButton target="expert" fullWidth={false}>
                  Passer à Expert
                </ChangePlanButton>
              ) : (
                <CheckoutButton plan="expert">Passer à Expert</CheckoutButton>
              )}
              <Button href="/dashboard/expert" variant="secondary">
                Voir toutes les fonctionnalités Expert
              </Button>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
