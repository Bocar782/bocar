"use client";

import { useEffect, useState } from "react";
import { STAGE_LABELS, type GenerationStage } from "@/lib/courses/schemas";
import { Card } from "./ui/card";

// Messages qui défilent pendant l'attente : l'écran bouge en permanence,
// jamais l'impression d'un site figé.
const WAITING_TIPS = [
  "Tavyra rédige chaque leçon spécialement pour ton niveau.",
  "Les leçons sont écrites en parallèle pour aller plus vite.",
  "Chaque chapitre contient un exemple concret et un point clé à retenir.",
  "Les quiz sont créés à partir du contenu réel de ta formation.",
  "Tu pourras poser tes questions à Tavyra pendant la lecture.",
  "Ta progression est sauvegardée : rien n'est perdu si tu recharges la page.",
];

// Doit refléter EXACTEMENT les valeurs réelles de GenerationStage
// (src/lib/courses/schemas.ts) — avant ce correctif, "finition",
// "quizFinal" et "assemblage" (ajoutées au Prompt 05.20.1) en étaient
// absentes : currentIndex valait -1 pendant ces étapes réelles et
// l'indicateur n'affichait plus aucune étape comme active/terminée,
// une progression affichée FAUSSE par rapport à l'état réel.
const STAGE_ORDER: GenerationStage[] = [
  "analyse",
  "recherche",
  "programme",
  "chapitres",
  "finition",
  "quizFinal",
  "assemblage",
  "pret",
];

export function GenerationProgress<Stage extends string>({
  currentStage,
  stageOrder = STAGE_ORDER as unknown as Stage[],
  stageLabels = STAGE_LABELS as unknown as Record<Stage, string>,
  detail = null,
}: {
  currentStage: Stage;
  stageOrder?: Stage[];
  stageLabels?: Record<Stage, string>;
  /** Détail en direct renvoyé par le serveur, ex. « Création des chapitres… (6/12) ». */
  detail?: string | null;
}) {
  const currentIndex = Math.max(0, stageOrder.indexOf(currentStage));

  // Chronomètre + avancée continue : la barre progresse en douceur à
  // l'intérieur de l'étape en cours (sans jamais dépasser la suivante),
  // puis saute au bon niveau dès que le serveur confirme l'étape.
  const [elapsed, setElapsed] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [stageStartedAt, setStageStartedAt] = useState(now);
  const [stageKey, setStageKey] = useState(`${currentStage}|${detail ?? ""}`);
  const nextKey = `${currentStage}|${detail ?? ""}`;
  if (nextKey !== stageKey) {
    setStageKey(nextKey);
    setStageStartedAt(now);
  }
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const segment = 100 / stageOrder.length;
  let base = currentIndex * segment;
  let span = segment;
  const counter = detail?.match(/\((\d+)\/(\d+)\)/);
  if (counter) {
    const done = Number(counter[1]);
    const total = Math.max(1, Number(counter[2]));
    base += (segment * Math.min(done, total)) / total;
    span = segment * Math.max(0, total - done) / total;
  }
  const secondsInStage = Math.max(0, (now - stageStartedAt) / 1000);
  const creep = span * 0.9 * (1 - Math.exp(-secondsInStage / 12));
  const percent = Math.min(99, Math.round(base + creep));

  const tip = WAITING_TIPS[Math.floor(elapsed / 5) % WAITING_TIPS.length];
  const minutes = Math.floor(elapsed / 60);
  const seconds = String(elapsed % 60).padStart(2, "0");

  return (
    <Card variant="panel" padding="md" className="mx-auto w-full max-w-md">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">Génération en cours</p>
        <span className="text-xs font-medium text-foreground-muted">{percent}%</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-brand-from via-brand-via to-brand-to transition-[width] duration-1000 ease-linear"
          style={{ width: `${percent}%` }}
        >
          <span aria-hidden className="generation-shimmer absolute inset-0" />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-foreground-muted">
        <span aria-live="polite">{detail ?? "Ça avance, ne ferme pas la page."}</span>
        <span className="tabular-nums">
          {minutes}:{seconds}
        </span>
      </div>

      <div className="relative mt-6 space-y-5">
        {/* Ligne de connexion verticale derrière les puces, pour lire la
            séquence comme une vraie chronologie plutôt que des points
            isolés — purement visuel, aucun changement de logique. */}
        <div
          aria-hidden
          className="absolute left-[13px] top-1 bottom-1 w-px bg-gradient-to-b from-border-subtle via-border-subtle to-transparent"
        />
        {stageOrder.map((stage, i) => {
          const isDone = i < currentIndex;
          const isActive = i === currentIndex;

          return (
            <div key={stage} className="relative flex items-center gap-3">
              <span
                className={
                  isDone
                    ? "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-from via-brand-via to-brand-to text-xs font-semibold text-white"
                    : isActive
                      ? "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-accent-violet-light bg-background-elevated text-xs font-semibold text-accent-violet-light shadow-[0_0_0_4px_rgba(139,92,246,0.12)]"
                      : "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-background-elevated text-xs text-foreground-muted/50"
                }
              >
                {isDone ? (
                  "✓"
                ) : isActive ? (
                  <span
                    aria-hidden
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent-violet-light border-t-transparent"
                  />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={
                  isActive
                    ? "text-sm font-medium text-foreground"
                    : isDone
                      ? "text-sm text-foreground-muted"
                      : "text-sm text-foreground-muted/40"
                }
              >
                {stageLabels[stage]}
              </span>
              {isActive && (
                <span className="ml-auto h-1.5 w-1.5 animate-pulse rounded-full bg-accent-violet-light" />
              )}
            </div>
          );
        })}
      </div>

      <p key={tip} className="generation-tip mt-6 border-t border-border-subtle pt-4 text-center text-xs text-foreground-muted">
        {tip}
      </p>
    </Card>
  );
}
