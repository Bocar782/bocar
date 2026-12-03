import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StripeSubmitForm } from "@/components/marketing/stripe-submit-form";
import {
  EXPERT_PLAN_PRICE_EUR,
  FREE_PLAN_FEATURES,
  FREE_PLAN_LIMITATION,
  PRO_PLAN_FEATURES,
  PRO_PLAN_PRICE_EUR,
  type PlanTier,
} from "@/lib/courses/plan";
import { EXPERT_PLAN_FEATURES } from "@/lib/expert/features";
import { ChangePlanButton } from "@/components/expert/change-plan-button";
import { PromoBanner, PromoPrice } from "@/components/marketing/promo-offer";

// Prompt 05.31 : factorisé depuis pricing/page.tsx pour que la landing
// (nouvelle section Tarifs) et /pricing affichent EXACTEMENT les mêmes
// offres, avec le même comportement selon l'état de connexion — jamais
// deux versions qui pourraient diverger. `user`/`onFreePlan` sont calculés
// une fois par la page appelante (Server Component, lecture Supabase).
export function PricingCards({
  user,
  onFreePlan,
  tier,
}: {
  user: { id: string } | null;
  onFreePlan: boolean;
  /** Palier exact (pro/expert) ; déduit de `onFreePlan` s'il est absent. */
  tier?: PlanTier;
}) {
  const plan: PlanTier = tier ?? (onFreePlan ? "free" : "pro");
  return (
    <div className="w-full">
      <PromoBanner />
      <div className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Card padding="md" className="h-full">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground-muted">
            Gratuit
          </h3>
          <p className="mt-3 text-4xl font-semibold tracking-tight text-foreground">
            0 €
          </p>
          <p className="mt-1 text-sm text-foreground-muted">
            Pour découvrir Tavyra sans engagement.
          </p>

          <ul className="mt-6 space-y-3 text-sm text-foreground">
            {FREE_PLAN_FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-violet/20 text-[11px] text-accent-violet-light">
                  ✓
                </span>
                <span>{feature}</span>
              </li>
            ))}
            <li className="flex gap-2.5">
              <span className="mt-0.5 text-foreground-muted">—</span>
              <span className="text-foreground-muted">
                {FREE_PLAN_LIMITATION}
              </span>
            </li>
          </ul>

          {!user ? (
            <Button
              href="/signup"
              variant="secondary"
              fullWidth
              className="mt-8"
            >
              Commencer gratuitement
            </Button>
          ) : (
            <div className="mt-8 rounded-full border border-border-subtle bg-white/[0.03] px-5 py-2.5 text-center text-sm text-foreground-muted">
              {onFreePlan ? "Ton plan actuel" : "Plan précédent"}
            </div>
          )}
        </Card>

        <div className="spin-border h-full rounded-2xl">
          <div className="relative h-full rounded-2xl bg-background-elevated p-6 sm:p-8">
            <span className="bg-brand absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-[0_4px_20px_-4px_var(--glow)]">
              Recommandé
            </span>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-violet-light">
              Pro
            </h3>
            <PromoPrice plan="pro" price={PRO_PLAN_PRICE_EUR} />
            <p className="mt-1 text-sm text-foreground-muted">
              Pour aller plus loin, chaque mois.
            </p>

            <ul className="mt-6 space-y-3 text-sm text-foreground">
              {PRO_PLAN_FEATURES.map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-violet/20 text-[11px] text-accent-violet-light">
                    ✓
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            {!user && (
              <Button href="/login" fullWidth className="mt-8">
                Se connecter pour s&apos;abonner
              </Button>
            )}
            {/* Prompt 06.28 : simple navigation vers /checkout (paiement intégré
              sur ce site), plus de soumission directe vers /api/stripe/checkout
              — cette route ne redirige plus (voir route.ts, ui_mode: "embedded"). */}
            {user && onFreePlan && (
              <Button href="/checkout" fullWidth className="mt-8">
                S&apos;abonner
              </Button>
            )}
            {user && plan === "expert" && (
              <div className="mt-8">
                <ChangePlanButton target="pro" variant="secondary">
                  Revenir au plan Pro
                </ChangePlanButton>
              </div>
            )}
            {user && plan === "pro" && (
              <div className="mt-8 space-y-2">
                <div className="rounded-full border border-accent-violet/30 bg-accent-violet/10 px-5 py-2.5 text-center text-sm text-accent-violet-light">
                  Ton plan actuel
                </div>
                <StripeSubmitForm
                  action="/api/stripe/portal"
                  variant="secondary"
                  fullWidth
                >
                  Gérer mon abonnement
                </StripeSubmitForm>
              </div>
            )}
          </div>
        </div>

        <Card className="relative h-full">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-violet-light">
            Expert
          </h3>
          <PromoPrice plan="expert" price={EXPERT_PLAN_PRICE_EUR} />
          <p className="mt-1 text-sm text-foreground-muted">
            Apprendre, s&apos;entraîner et être accompagné, au même endroit.
          </p>

          <ul className="mt-6 space-y-3 text-sm text-foreground">
            {EXPERT_PLAN_FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-violet/20 text-[11px] text-accent-violet-light">
                  ✓
                </span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          {!user && (
            <Button
              href="/login"
              variant="secondary"
              fullWidth
              className="mt-8"
            >
              Se connecter pour s&apos;abonner
            </Button>
          )}
          {user && plan === "free" && (
            <Button
              href="/checkout?plan=expert"
              variant="secondary"
              fullWidth
              className="mt-8"
            >
              Passer à Expert
            </Button>
          )}
          {user && plan === "pro" && (
            <ChangePlanButton target="expert" className="mt-8">
              Passer à Expert
            </ChangePlanButton>
          )}
          {user && plan === "expert" && (
            <div className="mt-8 space-y-2">
              <div className="rounded-full border border-accent-violet/30 bg-accent-violet/10 px-5 py-2.5 text-center text-sm text-accent-violet-light">
                Ton plan actuel
              </div>
              <StripeSubmitForm
                action="/api/stripe/portal"
                variant="secondary"
                fullWidth
              >
                Gérer mon abonnement
              </StripeSubmitForm>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
