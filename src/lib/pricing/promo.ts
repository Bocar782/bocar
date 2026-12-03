// Offre de lancement (affichage uniquement) — n'a AUCUN effet sur les prix
// réellement facturés par Stripe, qui restent ceux de STRIPE_PRICE_ID /
// STRIPE_EXPERT_PRICE_ID.
//
// Date de fin FIXE (heure de Paris) : le compte à rebours ne se
// réinitialise jamais, et tout l'affichage promo disparaît seul à
// expiration.
//
// Prix barrés = tarifs pratiqués avant l'offre Black Friday.
export const PROMO_END = new Date("2026-12-10T23:59:59+01:00");

export const PROMO_PRICES = {
  pro: { regular: 19.99, badge: "-50 %" },
  expert: { regular: 34.99, badge: "-29 %" },
} as const;

export function isPromoActive(now: number = Date.now()): boolean {
  return now < PROMO_END.getTime();
}

export function formatEuro(value: number): string {
  return `${value.toFixed(2).replace(".", ",")} €`;
}
