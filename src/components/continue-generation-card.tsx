"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

// Formation du plan gratuit (25 % premiers seulement), ouverte par un
// abonné : génère la suite (leçons restantes, quiz, résumé, quiz final)
// dans la MÊME formation, avec les mêmes étapes courtes que la création
// (/api/courses/generate, action "continue" puis "step").

const MAX_TRANSIENT_RETRIES = 5;
const BUSY_RETRY_DELAY_MS = 1500;

type StepResponse = {
  done?: boolean;
  busy?: boolean;
  transientError?: boolean;
  alreadyResolved?: boolean;
  fatalError?: string;
  label?: string;
  saveWarning?: string | null;
  error?: string;
};

const storageKey = (courseId: string) => `tavyra:suite:${courseId}`;

function readKey(courseId: string): string | null {
  try {
    return window.sessionStorage.getItem(storageKey(courseId));
  } catch {
    return null;
  }
}

function writeKey(courseId: string, value: string | null) {
  try {
    if (value) window.sessionStorage.setItem(storageKey(courseId), value);
    else window.sessionStorage.removeItem(storageKey(courseId));
  } catch {
    // Stockage indisponible (navigation privée) : la génération continue,
    // elle ne pourra simplement pas reprendre seule après un rechargement.
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ContinueGenerationCard({
  courseId,
  remainingChapters,
}: {
  courseId: string;
  remainingChapters: number;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [label, setLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  async function run() {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setError(null);
    setLabel("Préparation de la suite…");

    // Même clé si la page est rechargée en cours de route : la génération
    // déjà lancée reprend, jamais une seconde réservation.
    const idempotencyKey = readKey(courseId) ?? crypto.randomUUID();
    writeKey(courseId, idempotencyKey);

    const fail = (message: string, keepKey = false) => {
      if (!keepKey) writeKey(courseId, null);
      setError(message);
      setRunning(false);
      setLabel(null);
      runningRef.current = false;
    };

    try {
      const start = await fetch("/api/courses/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "continue", courseId, idempotencyKey }),
      });
      const startPayload = (await start.json().catch(() => null)) as
        | { reservationId?: string; error?: string; code?: string }
        | null;
      if (start.status === 409 && startPayload?.code === "already_complete") {
        writeKey(courseId, null);
        router.refresh();
        return;
      }
      if (!start.ok || !startPayload?.reservationId) {
        fail(startPayload?.error ?? "Impossible de lancer la suite de ta formation. Réessaie.");
        return;
      }

      let failures = 0;
      while (true) {
        let payload: StepResponse | null = null;
        try {
          const response = await fetch("/api/courses/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "step", reservationId: startPayload.reservationId }),
          });
          payload = (await response.json().catch(() => null)) as StepResponse | null;
          if (!response.ok && payload?.error && response.status < 500) {
            fail(payload.error);
            return;
          }
          if (!response.ok) payload = null;
        } catch {
          payload = null;
        }

        if (!payload || payload.transientError) {
          failures += 1;
          if (failures > MAX_TRANSIENT_RETRIES) {
            fail(
              "La génération rencontre des difficultés. Rien n'est perdu : recharge la page pour reprendre.",
              true,
            );
            return;
          }
          await sleep(Math.min(1000 * failures, 5000));
          continue;
        }
        failures = 0;

        if (payload.busy) {
          await sleep(BUSY_RETRY_DELAY_MS);
          continue;
        }

        if (payload.done) {
          if (payload.fatalError) {
            fail(payload.fatalError);
            return;
          }
          if (payload.saveWarning) {
            fail(payload.saveWarning);
            return;
          }
          writeKey(courseId, null);
          setLabel("Ta formation est complète !");
          router.refresh();
          return;
        }

        if (payload.label) setLabel(payload.label);
      }
    } catch {
      fail("Impossible de contacter le serveur. Recharge la page pour réessayer.", true);
    }
  }

  // Génération lancée avant un rechargement de la page : reprise directe.
  useEffect(() => {
    if (!readKey(courseId)) return;
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
    // Volontairement une seule fois au montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-8">
      <Card variant="elevated">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-violet/15 text-lg text-accent-violet-light">
            ✦
          </span>
          <p className="text-base font-semibold text-foreground">
            {running
              ? "La suite de ta formation est en cours de création"
              : `Il reste ${remainingChapters} chapitre${remainingChapters > 1 ? "s" : ""} + le quiz final à générer`}
          </p>
          <p className="max-w-sm text-sm text-foreground-muted" role="status" aria-live="polite">
            {running
              ? label ?? "Ça prend quelques minutes. Tu peux continuer ta lecture pendant ce temps."
              : "Le début de ta formation est prêt. Génère maintenant la suite : les leçons restantes, les quiz de module, le résumé et le quiz final."}
          </p>
          {error && <p className="max-w-sm text-sm text-danger-light">{error}</p>}
          {!running && (
            <Button type="button" onClick={() => void run()} className="mt-2">
              Générer la suite de ma formation
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
