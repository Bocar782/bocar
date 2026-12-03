"use client";

import { useState } from "react";

// Aperçu du hero : la vraie page de lecture d'une formation Tavyra (même
// structure et mêmes éléments que /dashboard/formations/[id] — fiche de la
// formation, sommaire par modules avec progression, carte de chapitre,
// « Exemple concret », « À retenir », bouton d'aide) et un quiz de module
// jouable. Le contenu est un extrait rédigé pour l'aperçu ; les ordres de
// grandeur affichés (chapitres, modules, durée, quiz) suivent les vraies
// règles de génération (voir lib/courses/generate.ts) pour qu'on ne croie
// jamais qu'une formation se limite à l'extrait visible.

type LessonState = "done" | "current" | "todo";

const PROGRAM: { title: string; lessons: { title: string; state: LessonState }[]; open?: boolean }[] = [
  {
    title: "Comprendre la bourse",
    open: true,
    lessons: [
      { title: "Ce qu'est une action", state: "done" },
      { title: "Comprendre les ETF", state: "current" },
      { title: "Les dividendes", state: "todo" },
      { title: "Lire un cours de bourse", state: "todo" },
    ],
  },
  {
    title: "Passer à l'action",
    lessons: [
      { title: "Ouvrir un PEA", state: "todo" },
      { title: "Choisir son courtier", state: "todo" },
      { title: "Passer son premier ordre", state: "todo" },
      { title: "Investir chaque mois", state: "todo" },
    ],
  },
  {
    title: "Ton portefeuille",
    lessons: [
      { title: "Répartir son épargne", state: "todo" },
      { title: "Diversifier ses ETF", state: "todo" },
      { title: "Gérer le risque", state: "todo" },
      { title: "Rééquilibrer", state: "todo" },
    ],
  },
  {
    title: "Le long terme",
    lessons: [
      { title: "Traverser une baisse", state: "todo" },
      { title: "La fiscalité", state: "todo" },
      { title: "Les erreurs à éviter", state: "todo" },
    ],
  },
];

const TOTAL_LESSONS = PROGRAM.reduce((n, m) => n + m.lessons.length, 0);

// Mêmes estimations que l'application (MINUTES_PER_CHAPTER = 8,
// MINUTES_PER_MODULE_QUIZ = 5, MINUTES_FINAL_QUIZ = 10) : 15 × 8 + 4 × 5 + 10.
const FACTS = [
  { label: "Chapitres", value: String(TOTAL_LESSONS) },
  { label: "Modules", value: String(PROGRAM.length) },
  { label: "Lecture estimée", value: "≈ 2 h 30" },
  { label: "Quiz final", value: "8 questions" },
];

// Quiz de module : 3 questions, comme dans l'application.
const QUIZ = {
  question: "Que contient une part d'ETF MSCI World ?",
  choices: ["Une seule entreprise", "Environ 1 400 entreprises", "Des obligations d'État"],
  correct: 1,
  explanation:
    "L'ETF réplique l'indice MSCI World : une seule part te rend actionnaire d'environ 1 400 grandes entreprises de pays développés.",
};

function focusHeroTopic() {
  const input = document.getElementById("hero-topic");
  if (!(input instanceof HTMLInputElement)) return;
  input.scrollIntoView({ behavior: "smooth", block: "center" });
  input.focus({ preventScroll: true });
}

function CheckCircle() {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="7" className="fill-accent-blue" />
      <path d="M4 7l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Caret({ open }: { open: boolean }) {
  return (
    <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden className={`shrink-0 ${open ? "rotate-90" : ""}`}>
      <path d="M2 2l6 3-6 3V2z" fill="currentColor" />
    </svg>
  );
}

/** Fiche de la formation : même bandeau que la vraie page (chapitres, modules, durée, quiz final). */
function CourseFacts() {
  return (
    <dl className="grid grid-cols-2 gap-px border-b border-border-subtle bg-border-subtle sm:grid-cols-4">
      {FACTS.map((fact) => (
        <div key={fact.label} className="bg-background-card px-3.5 py-2">
          <dt className="text-[10.5px] text-foreground-muted">{fact.label}</dt>
          <dd className="mt-0.5 text-[13px] font-semibold tabular-nums text-foreground">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Sidebar({ currentDone }: { currentDone: boolean }) {
  const doneCount = 1 + (currentDone ? 1 : 0);
  const percent = Math.round((doneCount / TOTAL_LESSONS) * 100);

  return (
    <aside className="hidden border-r border-border-subtle bg-background-elevated px-2.5 py-4 sm:block lg:hidden xl:block">
      <div className="px-1.5">
        <div className="flex items-center justify-between text-[11px] text-foreground-muted">
          <span className="tabular-nums">
            {doneCount}/{TOTAL_LESSONS} leçons terminées
          </span>
          <span className="font-semibold tabular-nums text-foreground">{percent}%</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-overlay/[0.08]">
          <div
            className="fill-in h-full rounded-full bg-accent-violet transition-[width] duration-500 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <p className="mt-4 px-1.5 text-[11px] font-medium text-foreground-muted">Introduction</p>

      {PROGRAM.map((module, m) => (
        <div key={module.title} className={module.open ? "mt-3" : "mt-2.5"}>
          <p className="flex items-center gap-2 px-1.5 text-[11px] font-semibold text-foreground-muted">
            <span className="truncate">
              {m + 1}. {module.title}
            </span>
            {!module.open && (
              <span className="ml-auto shrink-0 font-normal tabular-nums text-foreground-muted/70">
                {module.lessons.length}
              </span>
            )}
            <span className={module.open ? "ml-auto" : ""}>
              <Caret open={Boolean(module.open)} />
            </span>
          </p>
          {module.open && (
            <ul className="ml-1.5 mt-1.5 space-y-px border-l border-border-subtle pl-1">
              {module.lessons.map((lesson) => {
                const state: LessonState = lesson.state === "current" && currentDone ? "done" : lesson.state;
                const active = lesson.state === "current";
                return (
                  <li
                    key={lesson.title}
                    className={`flex items-center gap-1.5 rounded-md px-1.5 py-[5px] text-[12px] leading-tight ${
                      active ? "bg-accent-violet/10 text-foreground" : "text-foreground-muted"
                    }`}
                  >
                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                      {state === "done" ? (
                        <CheckCircle />
                      ) : (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${active ? "bg-accent-violet" : "bg-overlay/[0.2]"}`}
                        />
                      )}
                    </span>
                    <span className="truncate">{lesson.title}</span>
                  </li>
                );
              })}
              <li className="flex items-center gap-1.5 rounded-md px-1.5 py-[5px] text-[12px] leading-tight text-accent-violet-light">
                <span aria-hidden className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[10px]">
                  ✎
                </span>
                <span className="truncate">Quiz du module</span>
              </li>
            </ul>
          )}
        </div>
      ))}

      <p className="mt-3 px-1.5 text-[11px] font-medium text-foreground-muted">Résumé &amp; quiz final</p>
    </aside>
  );
}

function Chapter({ done, onToggleDone }: { done: boolean; onToggleDone: () => void }) {
  return (
    <article className="relative h-[372px] overflow-hidden bg-background-card px-5 pt-5 sm:h-[404px] sm:px-6 lg:h-[440px] xl:h-[420px]">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-md bg-accent-violet/12 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent-violet-light">
          Chapitre 2 sur {TOTAL_LESSONS}
        </span>
        <button
          type="button"
          onClick={onToggleDone}
          aria-pressed={done}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
            done
              ? "border-accent-blue/40 bg-accent-blue/10 text-accent-blue-light"
              : "border-border-subtle text-foreground-muted hover:text-foreground"
          }`}
        >
          {done ? "✓ Terminée" : "Marquer comme terminée"}
        </button>
      </div>

      <h3 className="mt-3 text-[19px] font-semibold leading-snug tracking-tight text-foreground">
        Comprendre les ETF
      </h3>
      <p className="mt-1 text-[11.5px] text-foreground-muted">Module 1 · ≈ 8 min de lecture</p>

      <p className="mt-3 text-[13px] leading-relaxed text-foreground/85">
        Un ETF (ou « tracker ») est un fonds coté en bourse qui reproduit un indice, comme le CAC 40
        ou le MSCI World. Au lieu de choisir les entreprises une par une, tu achètes tout le panier en
        une seule opération.
      </p>

      <p className="mt-4 text-[13.5px] font-semibold text-foreground">Pourquoi c&apos;est idéal pour débuter</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-foreground/85 marker:text-foreground-muted">
        <li>Diversifié : des centaines d&apos;entreprises</li>
        <li>Peu de frais : souvent moins de 0,5 % par an</li>
        <li>Simple : il s&apos;achète comme une action</li>
      </ul>

      <div className="mt-4 rounded-lg border border-l-2 border-border-subtle border-l-accent-blue/60 bg-overlay/[0.02] p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-blue-light">
            <span aria-hidden>🔎</span>
            Exemple concret
          </span>
          <span className="text-[11px] font-medium text-accent-violet-light">Voir la source →</span>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground-muted">
          Avec une part d&apos;un ETF MSCI World, tu détiens un petit morceau de Microsoft, Apple,
          Nestlé ou LVMH, soit environ 1 400 entreprises au total.
        </p>
      </div>

      <div className="mt-3 rounded-lg border border-accent-violet/20 bg-accent-violet/[0.06] p-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-violet-light">
          <span aria-hidden>★</span>À retenir
        </span>
        <p className="mt-1 text-[12.5px] leading-relaxed text-foreground">
          Un ETF te donne accès à des centaines d&apos;entreprises en un seul achat, avec des frais réduits.
        </p>
      </div>

      {/* Barre de défilement : on n'est qu'au début d'un long chapitre. */}
      <div aria-hidden className="absolute bottom-3 right-1.5 top-3 hidden w-[3px] sm:block">
        <div className="h-12 w-full rounded-full bg-overlay/[0.16]" />
      </div>

      {/* Suite du chapitre : fondu vers le bas, comme une page qu'on fait défiler. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-background-card via-background-card/80 to-transparent"
      />

      {/* Bouton « Pose ta question » (même bouton flottant que la page réelle). */}
      <span
        aria-hidden
        className="absolute bottom-4 right-4 hidden h-9 w-9 items-center justify-center rounded-full bg-accent-violet text-white shadow-lg shadow-black/20 sm:flex"
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
          <path
            d="M4 5.5A2.5 2.5 0 016.5 3h7A2.5 2.5 0 0116 5.5v5a2.5 2.5 0 01-2.5 2.5H9l-3.5 3v-3h0A2.5 2.5 0 014 10.5v-5z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </article>
  );
}

function QuizCard() {
  const [answer, setAnswer] = useState<number | null>(null);
  const answered = answer !== null;
  const correct = answer === QUIZ.correct;

  return (
    <div className="product-frame product-raised rounded-xl border border-border-subtle p-4">
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-semibold text-accent-violet-light">Quiz du module 1</span>
        <span className="tabular-nums text-foreground-muted">Question 2/3</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-overlay/[0.08]">
        <div className="fill-in h-full w-2/3 rounded-full bg-accent-violet" style={{ ["--d" as string]: "700ms" }} />
      </div>

      <p className="mt-3 text-[14px] font-semibold leading-snug text-foreground">{QUIZ.question}</p>

      <div className="mt-3 space-y-1.5" role="group" aria-label="Réponses">
        {QUIZ.choices.map((choice, i) => {
          const isCorrect = i === QUIZ.correct;
          const picked = answer === i;
          const tone = !answered
            ? "border-border-subtle bg-overlay/[0.03] text-foreground-muted hover:border-accent-violet/50 hover:text-foreground"
            : isCorrect
              ? "border-success/50 bg-success/10 text-foreground"
              : picked
                ? "border-danger/50 bg-danger/10 text-foreground"
                : "border-border-subtle text-foreground-muted/70";
          const mark = answered && isCorrect ? "✓" : answered && picked ? "✕" : String.fromCharCode(65 + i);
          const markTone =
            answered && isCorrect
              ? "bg-success text-white"
              : answered && picked
                ? "bg-danger text-white"
                : "bg-overlay/[0.07] text-foreground-muted";
          return (
            <button
              key={choice}
              type="button"
              onClick={() => setAnswer(i)}
              aria-pressed={picked}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12.5px] leading-snug transition-colors ${tone}`}
            >
              <span
                aria-hidden
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${markTone}`}
              >
                {mark}
              </span>
              {choice}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="mt-3 border-t border-border-subtle pt-3" aria-live="polite">
          <p className={`text-[12px] font-semibold ${correct ? "text-success-light" : "text-danger-light"}`}>
            {correct ? "Bonne réponse" : "Pas tout à fait"}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-foreground-muted">{QUIZ.explanation}</p>
          <button
            type="button"
            onClick={focusHeroTopic}
            className="mt-2.5 text-[12.5px] font-semibold text-accent-violet-light underline-offset-4 hover:underline"
          >
            Crée ta formation sur ton sujet →
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-foreground-muted">Essaie : clique sur une réponse.</p>
      )}
    </div>
  );
}

export function HeroProductPreview() {
  const [currentDone, setCurrentDone] = useState(false);

  return (
    <figure
      aria-label="Aperçu d'une formation dans Tavyra"
      className="relative mx-auto w-full max-w-[600px] lg:max-w-none lg:pb-52"
    >
      <div className="relative">
        <div className="product-frame overflow-hidden rounded-xl border border-border-subtle bg-background-card">
          {/* Barre du haut de la page de lecture */}
          <div className="flex h-10 items-center gap-2 border-b border-border-subtle bg-background-elevated px-3.5 text-[11px]">
            <span className="inline-flex shrink-0 items-center gap-1 text-foreground-muted">
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden>
                <path d="M10 3.5L5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Bibliothèque
            </span>
            <span aria-hidden className="text-foreground-muted/50">
              /
            </span>
            <span className="truncate font-medium text-foreground">Les bases de la bourse pour débutant</span>
            <span className="ml-auto hidden shrink-0 rounded-md border border-border-subtle px-1.5 py-0.5 text-foreground-muted sm:inline">
              Niveau débutant
            </span>
            <span
              aria-hidden
              className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-subtle text-foreground-muted sm:ml-0"
            >
              <svg viewBox="0 0 16 16" width="11" height="11" fill="none">
                <path
                  d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </div>

          <CourseFacts />

          <div className="grid grid-cols-1 sm:grid-cols-[196px_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[196px_minmax(0,1fr)]">
            <Sidebar currentDone={currentDone} />
            <Chapter done={currentDone} onToggleDone={() => setCurrentDone((d) => !d)} />
          </div>
        </div>

        {/* Quiz du module, jouable : posé sur le bas de la fenêtre (en
            dessous sur mobile), il s'agrandit vers le bas une fois répondu. */}
        <div className="relative z-10 mx-3 -mt-6 sm:mx-0 sm:-mt-10 sm:ml-6 sm:w-[300px] lg:absolute lg:left-0 lg:top-[calc(100%-3rem)] lg:mt-0 lg:-ml-10 lg:w-[268px] xl:top-[calc(100%-2.5rem)]">
          <QuizCard />
        </div>
      </div>
    </figure>
  );
}
