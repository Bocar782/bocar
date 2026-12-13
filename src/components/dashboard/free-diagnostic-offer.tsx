"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckoutLink } from "@/components/checkout-link";
import { promoRemaining, useNow } from "@/components/marketing/promo-offer";
import { TESTIMONIALS } from "@/components/marketing/testimonials";
import { PRO_PLAN_MONTHLY_COURSE_LIMIT, PRO_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import type { DiagnosticAnswer } from "@/lib/courses/schemas";
import { formatEuro, isPromoActive, PROMO_NAME, PROMO_PRICES } from "@/lib/pricing/promo";

// Ce que contient réellement une formation Tavyra (identique pour tous les
// sujets) — jamais un programme inventé : le vrai programme n'est construit
// qu'une fois l'abonnement actif, à partir du sujet et des réponses gardés.
const WHAT_YOU_GET = [
  "Un programme en modules adapté à ton niveau, que tu peux ajuster avant de lancer",
  "Des chapitres progressifs avec des exemples concrets et leurs sources",
  "Des exercices pratiques avec leur corrigé",
  "Un quiz à la fin de chaque module et un quiz final",
  "Tavyra disponible pendant ta lecture pour répondre à tes questions",
];

// Vrais avis d'utilisateurs (mêmes textes que la landing).
const REVIEWS = TESTIMONIALS.filter((t) => ["Ibrahim", "Chloé", "Maelys"].includes(t.name));

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden className={className}>
      <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Countdown() {
  const now = useNow();
  if (!isPromoActive(now)) return null;
  const r = promoRemaining(now);
  const parts = [r.days > 0 ? `${r.days} j` : null, `${r.hours} h`, `${String(r.minutes).padStart(2, "0")} min`].filter(Boolean);
  return (
    <p className="mt-3 flex items-center gap-2 rounded-md bg-warning/10 px-2.5 py-1.5 text-xs text-warning-light">
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />
      <span suppressHydrationWarning>
        {PROMO_NAME} : se termine dans <span className="font-semibold tabular-nums">{parts.join(" ")}</span>
      </span>
    </p>
  );
}

/**
 * Écran de fin du diagnostic gratuit : le moment où l'intention d'achat est
 * la plus forte. Récapitule ce que l'utilisateur vient de dire, ce que sa
 * formation contiendra, l'offre en cours et de vrais avis — un seul bouton.
 */
export function FreeDiagnosticOffer({ topic, answers }: { topic: string; answers: DiagnosticAnswer[] }) {
  const now = useNow();
  const promoActive = isPromoActive(now);
  const shownAnswers = answers.slice(0, 4);

  return (
    <div className="w-full space-y-4">
      {/* En-tête */}
      <div className="surface-card rounded-xl border border-border-subtle bg-background-card p-5 sm:p-6">
        <p className="flex items-center gap-2 text-xs font-medium text-success-light">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success/15">
            <Check />
          </span>
          Diagnostic terminé
        </p>
        <h2 className="mt-3 text-balance text-2xl text-foreground sm:text-[26px]">
          Ta formation « {topic} » est prête à être générée
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-foreground-muted">
          Tavyra a tout ce qu&apos;il faut pour rédiger une formation calée sur ton niveau et ton
          objectif. Il ne reste qu&apos;à la débloquer : ton sujet et tes réponses sont déjà enregistrés.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        {/* Récap + contenu */}
        <div className="surface-card rounded-xl border border-border-subtle bg-background-card p-5 sm:p-6">
          {shownAnswers.length > 0 && (
            <section>
              <h3 className="text-[13px] font-semibold text-foreground">Ce que tu nous as dit</h3>
              <dl className="mt-3 divide-y divide-border-subtle rounded-lg border border-border-subtle">
                {shownAnswers.map((a) => (
                  <div key={a.questionId} className="px-3.5 py-2.5">
                    <dt className="text-xs text-foreground-muted">{a.question}</dt>
                    <dd className="mt-0.5 text-sm text-foreground">{a.answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section className={shownAnswers.length > 0 ? "mt-6" : ""}>
            <h3 className="text-[13px] font-semibold text-foreground">Ce que ta formation contiendra</h3>
            <ul className="mt-3 space-y-2.5">
              {WHAT_YOU_GET.map((item) => (
                <li key={item} className="flex gap-2.5 text-sm text-foreground/85">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet-light">
                    <Check />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Offre */}
        <aside className="surface-card order-first h-fit rounded-xl border border-accent-violet/40 bg-background-card p-5 sm:p-6 md:sticky md:top-20 md:order-none">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">Plan Pro</p>
            {promoActive && (
              <span className="rounded-md bg-accent-violet/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent-violet-light ring-1 ring-inset ring-accent-violet/30">
                {PROMO_PRICES.pro.badge}
              </span>
            )}
          </div>

          <div className="mt-3">
            {promoActive && (
              <p className="text-sm text-foreground-muted line-through">{formatEuro(PROMO_PRICES.pro.regular)}</p>
            )}
            <p className="text-4xl font-semibold tracking-tight text-foreground">
              {formatEuro(PRO_PLAN_PRICE_EUR)}
              <span className="text-sm font-normal text-foreground-muted"> / mois</span>
            </p>
          </div>

          <Countdown />

          <CheckoutLink
            className="btn-brand mt-5 flex h-12 w-full items-center justify-center rounded-lg text-[15px] font-semibold text-white"
          >
            Débloquer ma formation →
          </CheckoutLink>

          <ul className="mt-4 space-y-2 text-xs text-foreground-muted">
            <li className="flex gap-2">
              <Check className="mt-px shrink-0 text-success-light" />
              Ta formation démarre avec ton sujet et tes réponses
            </li>
            <li className="flex gap-2">
              <Check className="mt-px shrink-0 text-success-light" />
              {PRO_PLAN_MONTHLY_COURSE_LIMIT} formations complètes par mois
            </li>
            <li className="flex gap-2">
              <Check className="mt-px shrink-0 text-success-light" />
              Sans engagement, résiliable en un clic
            </li>
          </ul>

          <p className="mt-5 border-t border-border-subtle pt-4 text-[11px] text-foreground-muted">
            Paiement sécurisé par Stripe.{" "}
            <Link href="/pricing" className="underline underline-offset-2 hover:text-foreground">
              Comparer les offres
            </Link>
          </p>
        </aside>
      </div>

      {/* Avis réels */}
      {REVIEWS.length > 0 && (
        <section>
          <h3 className="px-1 text-[13px] font-semibold text-foreground">Ils apprennent déjà avec Tavyra</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {REVIEWS.map((r) => (
              <figure key={r.name} className="surface-card rounded-xl border border-border-subtle bg-background-card p-4">
                <div className="text-[13px] tracking-[0.1em] text-warning" aria-label={`${r.rating} sur 5`}>
                  {"★".repeat(r.rating)}
                </div>
                <blockquote className="mt-2 line-clamp-4 text-[13px] leading-relaxed text-foreground/85">
                  « {r.quote} »
                </blockquote>
                <figcaption className="mt-3 flex items-center gap-2 text-xs text-foreground-muted">
                  <Image src={r.photo} alt="" width={24} height={24} className="h-6 w-6 rounded-full object-cover" />
                  {r.name}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
