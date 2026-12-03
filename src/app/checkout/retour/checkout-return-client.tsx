"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type InitialStatus = "pending" | "not_paid" | "none" | "error";
type Phase = "checking" | "delayed" | "not_paid" | "none";

// Nouvelles tentatives côté navigateur si l'activation n'est pas immédiate
// (paiement encore en cours de confirmation chez Stripe, réseau...) : ~20 s
// au total, puis un message clair avec un bouton pour réessayer — la page ne
// reste jamais figée sur un chargement sans fin.
const MAX_ATTEMPTS = 8;
const FIRST_DELAY_MS = 1500;
const RETRY_DELAY_MS = 2500;
const REQUEST_TIMEOUT_MS = 8000;
const TOTAL_DEADLINE_MS = 25000;

function Spinner() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden className="animate-spin">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function CheckoutReturnClient({
  sessionId,
  initialStatus,
}: {
  sessionId: string | null;
  initialStatus: InitialStatus;
}) {
  const [phase, setPhase] = useState<Phase>(
    initialStatus === "not_paid" ? "not_paid" : initialStatus === "none" && !sessionId ? "none" : "checking",
  );
  const [attempt, setAttempt] = useState(0);
  const deadline = useRef<number | null>(null);

  useEffect(() => {
    if (phase !== "checking") return;
    if (deadline.current === null) deadline.current = Date.now() + TOTAL_DEADLINE_MS;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        const abortTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
          const response = await fetch("/api/stripe/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sessionId ? { sessionId } : {}),
            signal: controller.signal,
          });
          const data = (await response.json().catch(() => null)) as { status?: string } | null;
          if (cancelled) return;
          if (data?.status === "active") {
            window.location.replace("/dashboard?abonnement=actif");
            return;
          }
          if (data?.status === "not_paid") {
            setPhase("not_paid");
            return;
          }
        } catch {
          // Réseau indisponible ou réponse trop lente : on réessaie au tour suivant.
        } finally {
          clearTimeout(abortTimer);
        }
        if (cancelled) return;
        const outOfTime = deadline.current !== null && Date.now() >= deadline.current;
        if (attempt + 1 >= MAX_ATTEMPTS || outOfTime) setPhase(sessionId ? "delayed" : "none");
        else setAttempt((n) => n + 1);
      },
      attempt === 0 ? FIRST_DELAY_MS : RETRY_DELAY_MS,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [phase, attempt, sessionId]);

  function retry() {
    deadline.current = null;
    setAttempt(0);
    setPhase("checking");
  }

  if (phase === "checking") {
    return (
      <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-violet/10 text-accent-violet-light">
          <Spinner />
        </span>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {sessionId ? "Paiement confirmé" : "Vérification de ton abonnement"}
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground-muted">
          {sessionId
            ? "Activation de ton accès en cours… Ça ne prend que quelques secondes, ne ferme pas cette page."
            : "On vérifie ton paiement auprès de Stripe…"}
        </p>
      </div>
    );
  }

  if (phase === "not_paid") {
    return (
      <div className="flex flex-col items-center text-center" role="status">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Le paiement n&apos;a pas abouti
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground-muted">
          Ton abonnement n&apos;a pas été activé et aucun abonnement n&apos;a été créé. Tu peux réessayer
          quand tu veux.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button href="/checkout">Revenir au paiement</Button>
          <Button href="/pricing" variant="secondary">
            Voir les offres
          </Button>
        </div>
      </div>
    );
  }

  if (phase === "none") {
    return (
      <div className="flex flex-col items-center text-center" role="status">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Aucun abonnement actif trouvé
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground-muted">
          Aucun paiement validé n&apos;est rattaché à ce compte pour le moment. Vérifie que tu es
          connecté avec le bon compte, puis réessaie.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button onClick={retry}>Réessayer</Button>
          <Button href="/pricing" variant="secondary">
            Voir les offres
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center" role="status">
      <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
        Ton paiement est bien enregistré
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground-muted">
        L&apos;activation de ton accès prend un peu plus de temps que prévu. Ton paiement n&apos;est pas
        perdu : réessaie dans un instant.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button onClick={retry}>Réessayer</Button>
        <Button href="/dashboard" variant="secondary">
          Aller au tableau de bord
        </Button>
      </div>
    </div>
  );
}
