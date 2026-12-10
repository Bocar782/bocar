"use client";

import Image from "next/image";
import { useNow } from "@/components/marketing/promo-offer";
import { USER_COUNT } from "@/components/marketing/testimonials";
import { PRO_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import { formatEuro, isPromoActive, PROMO_END_DAY, PROMO_NAME, PROMO_PRICES } from "@/lib/pricing/promo";

// Mêmes photos d'utilisateurs réels que la section Avis (public/users/).
const FACES = [1, 2, 3, 4, 5].map((i) => `/users/utilisateur-${i}.webp`);

/**
 * Juste sous le champ du hero : la preuve sociale (vrais utilisateurs) et,
 * tant que l'offre court, un rappel du prix promo. Le rappel
 * disparaît seul à la fin de l'offre (même date fixe que /pricing).
 */
export function HeroProof() {
  const now = useNow();
  const promoActive = isPromoActive(now);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="flex shrink-0 -space-x-2" aria-hidden>
          {FACES.map((src) => (
            <Image
              key={src}
              src={src}
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-background"
            />
          ))}
        </div>
        <p className="text-sm leading-snug text-foreground-muted">
          <span className="font-semibold text-foreground">
            Plus de {USER_COUNT.toLocaleString("fr-FR").replace(/\s/g, "\u00a0")} utilisateurs
          </span>{" "}
          apprennent déjà avec Tavyra
        </p>
      </div>

      {promoActive && (
        <a
          href="#tarifs"
          className="group inline-flex w-fit items-center gap-2 rounded-md border border-warning/30 bg-warning/[0.08] px-2.5 py-1.5 text-xs text-foreground transition-colors hover:border-warning/50"
        >
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />
          <span>
            <span className="font-semibold">{PROMO_NAME}</span> : Pro à {formatEuro(PRO_PLAN_PRICE_EUR)} au lieu de{" "}
            <span className="line-through decoration-foreground-muted/70">{formatEuro(PROMO_PRICES.pro.regular)}</span>,
            jusqu&apos;au {PROMO_END_DAY}
          </span>
          <span aria-hidden className="text-foreground-muted transition-transform group-hover:translate-x-0.5">
            →
          </span>
        </a>
      )}
    </div>
  );
}
