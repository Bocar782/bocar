"use client";

import { useEffect, useState } from "react";
import { formatEuro, isPromoActive, PROMO_END, PROMO_END_DATE, PROMO_NAME, PROMO_PRICES } from "@/lib/pricing/promo";

// Une seule horloge partagée par composant, rafraîchie chaque seconde.
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function promoRemaining(now: number) {
  const total = Math.max(0, PROMO_END.getTime() - now);
  const s = Math.floor(total / 1000);
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-[3.25rem] flex-col items-center rounded-xl border border-border-subtle bg-background-elevated px-2 py-2 sm:min-w-[3.75rem]">
      <span suppressHydrationWarning className="text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
        {String(value).padStart(2, "0")}
      </span>
      <span className="text-[10px] font-medium text-foreground-muted">{label}</span>
    </div>
  );
}

/** Bannière d'offre + compte à rebours jusqu'à PROMO_END (23h59, heure de Paris). Disparaît à expiration. */
export function PromoBanner() {
  const now = useNow();
  if (!isPromoActive(now)) return null;
  const r = promoRemaining(now);

  return (
    <div className="mb-10 overflow-hidden rounded-xl border border-accent-violet/30 bg-background-card">
      <div className="flex flex-col items-center gap-5 px-5 py-6 text-center sm:px-8 md:flex-row md:justify-between md:text-left">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-violet-light">
            {PROMO_NAME}
          </p>
          <p className="mt-1.5 text-sm text-foreground sm:text-base">
            Profitez de nos tarifs exceptionnels jusqu&apos;au {PROMO_END_DATE}.
          </p>
        </div>
        <div className="flex items-center gap-2" role="timer" aria-label="Temps restant avant la fin de l'offre">
          <CountdownUnit value={r.days} label="jours" />
          <CountdownUnit value={r.hours} label="h" />
          <CountdownUnit value={r.minutes} label="min" />
          <CountdownUnit value={r.seconds} label="s" />
        </div>
      </div>
    </div>
  );
}

/** Prix d'une offre payante : ancien prix barré + badge de réduction tant que l'offre court. */
export function PromoPrice({ plan, price }: { plan: "pro" | "expert"; price: number }) {
  const now = useNow();
  const active = isPromoActive(now);
  const promo = PROMO_PRICES[plan];

  return (
    <div className="mt-3">
      {active && (
        <div className="mb-1 flex items-center gap-2">
          <span className="text-sm text-foreground-muted/70 line-through decoration-foreground-muted/60">
            {formatEuro(promo.regular)}
          </span>
          <span className="rounded-md bg-accent-violet/15 px-2 py-0.5 text-[11px] font-semibold text-accent-violet-light ring-1 ring-inset ring-accent-violet/30">
            {promo.badge}
          </span>
        </div>
      )}
      <p className="text-4xl font-semibold tracking-tight text-foreground">
        {formatEuro(price)}
        <span className="text-base font-normal text-foreground-muted"> / mois</span>
      </p>
    </div>
  );
}
