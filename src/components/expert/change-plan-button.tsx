"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

// Change la formule d'un abonné existant (Pro ⇄ Expert) via
// /api/stripe/change-plan — jamais de second abonnement. Le serveur vérifie
// l'abonnement réel chez Stripe ; ce bouton ne fait qu'envoyer la demande.
export function ChangePlanButton({
  target,
  children,
  variant = "primary",
  fullWidth = true,
  className = "",
}: {
  target: "pro" | "expert";
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  fullWidth?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "confirm" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setState("loading");
    setError(null);
    try {
      const response = await fetch("/api/stripe/change-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: target }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Le changement de formule a échoué. Réessaie dans un instant.");
        setState("idle");
        return;
      }
      setState("done");
      router.refresh();
    } catch {
      setError("Connexion impossible. Vérifie ta connexion et réessaie.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <p className={`rounded-full border border-success/30 bg-success/10 px-5 py-2.5 text-center text-sm text-success-light ${className}`}>
        {target === "expert" ? "Bienvenue dans Tavyra Expert !" : "Formule changée pour Pro."}
      </p>
    );
  }

  return (
    <div className={className}>
      {state === "confirm" ? (
        <div className="space-y-2">
          <p className="text-center text-xs text-foreground-muted">
            {target === "expert"
              ? "La différence au prorata de ta période en cours est facturée tout de suite sur ton moyen de paiement enregistré."
              : "Tu gardes Expert jusqu'au changement ; le prorata non utilisé est crédité sur ta prochaine facture."}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setState("idle")}>
              Annuler
            </Button>
            <Button fullWidth onClick={submit}>
              Confirmer
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant={variant}
          fullWidth={fullWidth}
          disabled={state === "loading"}
          onClick={() => setState("confirm")}
        >
          {state === "loading" ? "Changement en cours…" : children}
        </Button>
      )}
      {error && <p className="mt-2 text-center text-xs text-danger-light">{error}</p>}
    </div>
  );
}
