"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { loadStripe } from "@stripe/stripe-js";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import {
  STRIPE_JS_URL,
  takeCheckoutSession,
  type CheckoutSessionResult,
} from "@/lib/stripe/checkout-session-client";

// Prompt 06.28 : paiement intégré directement sur ce site (ui_mode:
// "embedded", voir /api/stripe/checkout/route.ts) — remplace la redirection
// vers checkout.stripe.com, qui se bloquait de façon répétée et
// irrécupérable après le clic sur "S'abonner" (signalement utilisateur réel,
// constaté sur plusieurs comptes, réseaux et appareils, alors que le serveur
// lui-même répondait en 1,5s d'après les logs Netlify — voir route.ts).
export function CheckoutClient({
  publishableKey,
  plan = "pro",
}: {
  publishableKey: string;
  plan?: "pro" | "expert";
}) {
  // Visite directe de /checkout : Stripe.js commence à se télécharger dès
  // le HTML, avant même que le JavaScript de la page ne soit chargé.
  preload(STRIPE_JS_URL, { as: "script" });

  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  // Identifiant de la session en cours (renvoyé par /api/stripe/checkout) :
  // transmis à /checkout/retour pour vérifier CE paiement auprès de Stripe.
  const sessionIdRef = useRef<string | null>(null);
  // `loadStripe` une seule fois par montage (jamais à chaque rendu) : c'est
  // le usage documenté de Stripe.js, qui met lui-même son propre résultat en
  // cache — l'initialiseur de useState ne s'exécute qu'au premier rendu.
  const [stripePromise] = useState(() => loadStripe(publishableKey));

  // Vitesse : la session de paiement est demandée dès l'arrivée sur la page
  // (ou même dès le clic sur le bouton qui y mène, voir
  // checkout-session-client.ts), EN PARALLÈLE du chargement de Stripe.js —
  // avant, Stripe.js devait d'abord être chargé pour que la demande parte.
  // Une seule demande par affichage (la référence survit au double montage
  // de React en développement).
  const sessionRef = useRef<Promise<CheckoutSessionResult> | null>(null);
  useEffect(() => {
    sessionRef.current ??= takeCheckoutSession(plan);
  }, [plan]);

  // Stripe.js appelle cette fonction lui-même, au moment où il monte le
  // formulaire embarqué — jamais directement par ce composant. Elle ne doit
  // jamais avaler une erreur : si la demande échoue réellement (contenu
  // non-JSON, erreur 4xx/5xx, réseau), ce composant doit basculer sur l'état
  // d'erreur plutôt que de laisser `EmbeddedCheckoutProvider` dans un état
  // de chargement indéfini.
  const fetchClientSecret = useCallback(async () => {
    sessionRef.current ??= takeCheckoutSession(plan);
    const result = await sessionRef.current;

    if (!result.ok) {
      setError(result.message);
      throw new Error(result.message);
    }

    sessionIdRef.current = result.sessionId;
    return result.clientSecret;
  }, [plan]);

  // Paiement réussi : on ne reste jamais sur le formulaire. Confirmation
  // immédiate à l'écran, puis /checkout/retour vérifie le paiement auprès de
  // Stripe et débloque l'accès (sans dépendre du webhook).
  const handleComplete = useCallback(() => {
    setCompleted(true);
    const sessionId = sessionIdRef.current;
    window.location.assign(
      sessionId ? `/checkout/retour?session_id=${encodeURIComponent(sessionId)}` : "/checkout/retour",
    );
  }, []);

  // Prompt 06.28 : le cadre (fond, en-tête, largeur, titre, carte
  // englobante) vient de page.tsx — ce composant ne rend plus que son
  // propre contenu (le formulaire Stripe, qui gère lui-même sa largeur
  // responsive à 100%, ou l'état d'erreur), pour rester simple à encarter
  // dans ce cadre commun à toutes les tailles d'écran.
  if (error) {
    return (
      <div className="py-10 text-center">
        <p className="text-sm text-foreground">{error}</p>
        <Button href="/pricing" variant="secondary" fullWidth className="mt-6">
          Retour aux tarifs
        </Button>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="flex flex-col items-center py-12 text-center" role="status">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success-light">
          <svg viewBox="0 0 16 16" width="22" height="22" fill="none" aria-hidden>
            <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p className="mt-4 text-base font-semibold text-foreground">Paiement confirmé</p>
        <p className="mt-1 text-sm text-foreground-muted">Activation de ton accès…</p>
      </div>
    );
  }

  return (
    <EmbeddedCheckoutProvider stripe={stripePromise} options={{ fetchClientSecret, onComplete: handleComplete }}>
      <EmbeddedCheckout />
    </EmbeddedCheckoutProvider>
  );
}
