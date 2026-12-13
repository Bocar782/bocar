// Paiement plus rapide (côté navigateur) : la session de paiement Stripe est
// demandée dès le clic sur un bouton qui mène à /checkout, pendant le
// changement de page, au lieu d'attendre que la page de paiement soit
// affichée puis que Stripe.js soit chargé. Stripe.js lui-même commence aussi
// à se télécharger dès ce clic.
//
// Aucune règle de sécurité ne change : c'est exactement la même requête
// (POST /api/stripe/checkout, mêmes vérifications côté serveur), seulement
// envoyée plus tôt. La page de paiement réutilise cette requête au lieu d'en
// envoyer une seconde.

export type CheckoutPlan = "pro" | "expert";

export type CheckoutSessionResult =
  | { ok: true; clientSecret: string; sessionId: string | null }
  | { ok: false; message: string };

const DEFAULT_ERROR = "Impossible de créer la session de paiement. Réessaie dans un instant.";

/** Au-delà, une session demandée au clic n'est plus réutilisée (une nouvelle est demandée). */
export const EARLY_SESSION_MAX_AGE_MS = 2 * 60_000;

/**
 * Adresse de Stripe.js attendue par la version installée de
 * @stripe/stripe-js (sa constante RELEASE_TRAIN) : `loadStripe()` retrouve
 * ce script s'il est déjà dans la page au lieu d'en ajouter un second.
 * Vérifiée par un test à chaque mise à jour du paquet.
 */
export const STRIPE_JS_URL = "https://js.stripe.com/endive/stripe.js";

export function checkoutHref(plan: CheckoutPlan): string {
  return plan === "expert" ? "/checkout?plan=expert" : "/checkout";
}

/** Une seule requête : ne rejette jamais (une erreur devient `{ ok: false }`). */
export async function requestCheckoutSession(plan: CheckoutPlan): Promise<CheckoutSessionResult> {
  try {
    const response = await fetch(
      plan === "expert" ? "/api/stripe/checkout?plan=expert" : "/api/stripe/checkout",
      { method: "POST" },
    );
    const data = (await response.json().catch(() => null)) as {
      clientSecret?: string;
      sessionId?: string;
      error?: string;
    } | null;
    if (!response.ok || !data?.clientSecret) {
      return { ok: false, message: data?.error ?? DEFAULT_ERROR };
    }
    return { ok: true, clientSecret: data.clientSecret, sessionId: data.sessionId ?? null };
  } catch {
    return { ok: false, message: DEFAULT_ERROR };
  }
}

let early: { plan: CheckoutPlan; startedAt: number; promise: Promise<CheckoutSessionResult> } | null = null;

function freshEarly(plan: CheckoutPlan) {
  return early && early.plan === plan && Date.now() - early.startedAt < EARLY_SESSION_MAX_AGE_MS
    ? early
    : null;
}

/**
 * Télécharge Stripe.js en avance (même adresse que `loadStripe()`). En cas
 * d'échec, la balise est retirée : `loadStripe()` en ajoutera une nouvelle
 * au lieu d'attendre indéfiniment une balise déjà en erreur.
 */
export function preloadStripeJs(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if ("Stripe" in window || document.querySelector('script[src^="https://js.stripe.com/"]')) return;
  const script = document.createElement("script");
  script.src = STRIPE_JS_URL;
  script.async = true;
  script.addEventListener("error", () => script.remove());
  (document.head || document.body).appendChild(script);
}

/** Au clic vers /checkout : la session est créée pendant le changement de page. */
export function startCheckoutSessionEarly(plan: CheckoutPlan): void {
  preloadStripeJs();
  if (freshEarly(plan)) return;
  early = { plan, startedAt: Date.now(), promise: requestCheckoutSession(plan) };
}

/**
 * Session pour la page de paiement : celle demandée au clic (utilisée une
 * seule fois), sinon une nouvelle. Si la demande faite au clic a échoué
 * (réseau…), une nouvelle tentative est faite avant d'afficher l'erreur.
 */
export async function takeCheckoutSession(plan: CheckoutPlan): Promise<CheckoutSessionResult> {
  const pending = freshEarly(plan);
  early = null;
  if (pending) {
    const result = await pending.promise;
    if (result.ok) return result;
  }
  return requestCheckoutSession(plan);
}

/** Tests uniquement. */
export function resetEarlyCheckoutSessionForTests(): void {
  early = null;
}
