"use client";

import { useState } from "react";
import type { GeneratedCourse, GeneratedModule } from "@/lib/courses/schemas";
import { freeUnlockedChapterCount, generatedChapterCount } from "@/lib/courses/free-access";
import { PRO_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import { setLessonCompletion } from "@/lib/courses/progress-actions";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { CheckoutButton } from "./checkout-link";
import { ContinueGenerationCard } from "./continue-generation-card";
import { CourseSidebar } from "./course-sidebar";
import { ExerciseBlock } from "./exercise-block";
import { MarkdownContent } from "./markdown-content";
import { QuizView } from "./quiz-view";

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function ChapterCard({
  chapter,
  index,
  totalChapters,
  completed,
  onToggleComplete,
  nextOverride,
}: {
  chapter: GeneratedCourse["chapters"][number];
  index: number;
  totalChapters: number;
  completed: boolean;
  /** Absent si la leçon n'a pas encore d'identifiant persisté (génération fraîche, pas encore sauvegardée). */
  onToggleComplete?: (chapterId: string, completed: boolean) => void;
  /**
   * Remplace la cible par défaut du bouton "Leçon suivante" (chapitre
   * suivant, ou résumé pour la toute dernière leçon). Fourni par
   * `CourseView` uniquement pour la dernière leçon d'un module qui possède
   * un quiz : le bouton doit alors mener à CE quiz avant de passer au
   * module suivant. Absent dans tous les autres cas — comportement
   * inchangé, y compris pour une formation sans aucun quiz de module.
   */
  nextOverride?: { id: string; label: string };
}) {
  const isFirst = index === 0;
  const isLast = index === totalChapters - 1;
  const nextId = nextOverride?.id ?? (isLast ? "resume-section" : `chapitre-${index + 1}`);
  const nextLabel = nextOverride?.label ?? (isLast ? "Passer au résumé" : "Leçon suivante");

  return (
    <article
      id={`chapitre-${index}`}
      data-chapter-index={index}
      className="scroll-mt-6 rounded-xl border border-border-subtle bg-white/[0.02] p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-violet/12 px-3 py-1 text-xs font-semibold text-accent-violet-light">
          Chapitre {index + 1}
        </span>
        {chapter.id && onToggleComplete && (
          <button
            type="button"
            onClick={() => onToggleComplete(chapter.id as string, !completed)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
              completed
                ? "border-accent-blue/40 bg-accent-blue/10 text-accent-blue-light"
                : "border-border-subtle bg-white/[0.03] text-foreground-muted hover:bg-white/[0.06] hover:text-foreground"
            }`}
          >
            {completed ? (
              <>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path
                    d="M2.5 6.5l2.5 2.5 4.5-5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Terminée
              </>
            ) : (
              "Marquer comme terminée"
            )}
          </button>
        )}
      </div>
      <h3 className="mt-3 text-2xl font-semibold leading-snug tracking-tight text-foreground">
        {chapter.title}
      </h3>

      <div className="mt-5 text-[0.95rem]">
        <MarkdownContent content={chapter.explanation} />
      </div>

      <Card variant="accent-blue" className="mt-2">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-blue-light">
            <span aria-hidden>🔎</span>
            {chapter.example.isReal ? "Exemple concret" : "Exemple illustratif (fictif)"}
          </span>
          {chapter.example.isReal && chapter.example.sourceUrl && (
            <a
              href={chapter.example.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-xs font-medium text-accent-violet-light underline underline-offset-2 hover:text-accent-blue-light"
            >
              Voir la source →
            </a>
          )}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
          {chapter.example.description}
        </p>
      </Card>

      <Card variant="accent-violet" className="mt-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-violet-light">
          <span aria-hidden>★</span>
          À retenir
        </span>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground">
          {chapter.keyTakeaway}
        </p>
      </Card>

      {chapter.exercise && <ExerciseBlock exercise={chapter.exercise} />}

      {/* flex-col sur mobile : le bouton "Leçon suivante" passe sous le
          précédent plutôt que de rester collé au bord droit, pour ne jamais
          se retrouver sous le bouton de chat flottant (bottom-right fixe). */}
      <div className="mt-5 flex flex-col items-start gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
        {!isFirst ? (
          <button
            type="button"
            onClick={() => scrollToId(`chapitre-${index - 1}`)}
            className="inline-flex items-center gap-1.5 text-sm text-foreground-muted transition-colors hover:text-foreground"
          >
            ← Leçon précédente
          </button>
        ) : (
          <span className="hidden sm:inline" />
        )}
        <button
          type="button"
          onClick={() => scrollToId(nextId)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-violet-light transition-colors hover:text-accent-blue-light"
        >
          {nextLabel} →
        </button>
      </div>
    </article>
  );
}

/**
 * Quiz propre à un module (Prompt 05.7), affiché juste après la dernière
 * leçon de ce module. Réutilise intégralement `QuizView` (mêmes types de
 * question, même système de tentatives/historique) — seul un titre propre
 * au module lui est passé ; `quizId` (jamais déduit par position, voir
 * `getCourseById`) lui donne son propre historique, totalement indépendant
 * de celui du quiz final et de celui des autres modules.
 */
function ModuleQuizSection({ module }: { module: GeneratedModule }) {
  if (!module.quiz || module.quiz.length === 0) return null;
  return (
    <div id={`module-quiz-${module.position}`} className="scroll-mt-6">
      <span className="text-xs font-mono text-accent-violet-light">
        Fin du module — {module.title}
      </span>
      <QuizView
        quiz={module.quiz}
        quizId={module.quizId ?? null}
        title={`Quiz du module « ${module.title} »`}
        description="pour vérifier ce que tu as retenu de ce module."
      />
    </div>
  );
}

/**
 * Plan gratuit : mini-quiz sur le chapitre offert, juste après lui et avant
 * le bouton d'abonnement (le vrai quiz de module et le quiz final arrivent
 * avec la suite de la formation).
 */
function PreviewQuizSection({ quiz }: { quiz: GeneratedCourse["quiz"] }) {
  return (
    <div id="mini-quiz" className="mt-6 scroll-mt-6">
      <span className="text-xs font-mono text-accent-violet-light">Mini-quiz</span>
      <QuizView
        quiz={quiz}
        quizId={null}
        title="As-tu bien compris ce chapitre ?"
        description="rapides pour vérifier que tu as retenu l'essentiel."
      />
    </div>
  );
}

function SummarySection({ course }: { course: GeneratedCourse }) {
  return (
    <section id="resume-section" className="mt-8 scroll-mt-6">
      <Card variant="elevated">
        <span className="text-xs font-semibold text-accent-blue-light">
          Formation terminée
        </span>
        <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-foreground">
          Résumé final
        </h2>
        <div className="mt-3">
          <MarkdownContent content={course.summary} />
        </div>
        <ul className="mt-3 space-y-2.5 border-t border-border-subtle pt-4">
          {course.keyPoints.map((point, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-foreground">
              <span className="mt-0.5 shrink-0 text-accent-blue-light">★</span>
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

/**
 * Aperçu du contenu verrouillé : un CTA clair et non flouté, suivi d'une
 * prévisualisation floutée (tronquée en hauteur, fondue vers l'arrière-plan)
 * pour montrer qu'il y a bien du contenu derrière sans forcer à le
 * parcourir. `inert` retire toute interactivité (clic, focus clavier) du
 * contenu flouté sans le masquer du rendu visuel.
 */
function LockedPreview({
  remainingChapters,
  hasQuiz,
  children,
}: {
  remainingChapters: number;
  hasQuiz: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-8">
      <Card variant="elevated">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-violet/15 text-lg">
            🔒
          </span>
          <p className="text-base font-semibold text-foreground">
            {remainingChapters} chapitre{remainingChapters > 1 ? "s" : ""}
            {hasQuiz ? " + le quiz final" : ""} t&apos;attendent
          </p>
          <p className="max-w-sm text-sm text-foreground-muted">
            Tu as terminé ton chapitre offert. Passe au plan Pro pour débloquer
            toute ta formation, construite à partir de ton diagnostic.
          </p>
          <CheckoutButton className="mt-2">
            Passer au Pro · {PRO_PLAN_PRICE_EUR.toFixed(2).replace(".", ",")} €/mois
          </CheckoutButton>
          <p className="text-xs text-foreground-muted">
            Paiement sécurisé via Stripe · résiliable à tout moment
          </p>
        </div>
      </Card>

      <div className="relative mt-6 max-h-[560px] overflow-hidden rounded-xl">
        <div
          inert
          aria-hidden
          className="select-none space-y-6 blur-sm"
        >
          {children}
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-background to-transparent"
        />
      </div>
    </div>
  );
}

export function CourseView({
  course,
  courseId = null,
  locked = false,
}: {
  course: GeneratedCourse;
  courseId?: string | null;
  /** Plan gratuit : flouter tout ce qui suit le chapitre offert. */
  locked?: boolean;
}) {
  // État local optimiste : reflète immédiatement un clic sur "Marquer comme
  // terminée" sans attendre un rechargement de la page. Initialisé depuis
  // `chapter.completed` (lui-même rempli par `getCourseById` depuis la
  // table `lesson_progress` — absent/false juste après une génération
  // fraîche, avant toute sauvegarde).
  const [completedIds, setCompletedIds] = useState<Set<string>>(
    () => new Set(course.chapters.filter((c) => c.completed && c.id).map((c) => c.id as string)),
  );

  function handleToggleComplete(chapterId: string, completed: boolean) {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (completed) next.add(chapterId);
      else next.delete(chapterId);
      return next;
    });
    // Appel "fire-and-forget", cohérent avec le reste du tracking de
    // progression de l'app (updateChapterProgress, recordQuizScore) : un
    // échec ne doit jamais bloquer la lecture, l'état local reste la
    // source de vérité affichée.
    if (courseId) setLessonCompletion(chapterId, completed);
  }

  const isChapterCompleted = (chapter: GeneratedCourse["chapters"][number]) =>
    Boolean(chapter.id && completedIds.has(chapter.id));

  const totalChapters = course.chapters.length;
  const completedCount = course.chapters.filter(isChapterCompleted).length;

  // Pour le bouton "Continuer cette formation" (sous l'image de garde) :
  // la première leçon pas encore marquée terminée, dans l'ordre réel des
  // chapitres — jamais une position fixe. Si tout est déjà terminé, le
  // bouton renvoie vers le résumé plutôt que de répéter la première leçon.
  const nextUnfinishedChapter = course.chapters.find((c) => !isChapterCompleted(c));
  const continueTarget =
    totalChapters === 0
      ? null
      : nextUnfinishedChapter
        ? `chapitre-${nextUnfinishedChapter.position}`
        : "resume-section";
  const continueLabel =
    completedCount === 0 ? "Commencer cette formation" : nextUnfinishedChapter ? "Continuer cette formation" : "Revoir le résumé";

  // Une formation fraîchement générée (pas encore relue depuis la base)
  // n'a pas encore de `modules` : on retombe sur un module implicite
  // unique, purement pour l'affichage du sommaire (rien n'est persisté).
  const modules: GeneratedModule[] =
    course.modules && course.modules.length > 0
      ? course.modules
      : [{ position: 0, title: "Contenu de la formation", chapters: course.chapters }];

  // Plan gratuit : le chapitre offert est lisible (migration 0031).
  // Formation partielle ouverte par un abonné : la suite n'est pas encore
  // générée, ses leçons (vides) laissent place au bouton de génération.
  const partialPending = !locked && course.isPartial === true;
  // `generatedChapterCount` : jamais une leçon « débloquée » mais encore
  // vide (formation partielle créée avec l'ancienne règle du premier module).
  const unlockedCount = locked
    ? Math.min(freeUnlockedChapterCount(course), generatedChapterCount(course))
    : partialPending
      ? generatedChapterCount(course)
      : course.chapters.length;
  const maxChapterIndex = locked || partialPending ? unlockedCount - 1 : undefined;

  // Séquence de blocs à afficher, module par module : les leçons de ce
  // module suivies (si ce module a un quiz) de son propre bloc quiz, pour
  // que chaque quiz de module apparaisse juste après la dernière leçon de
  // CE module — jamais à un autre endroit. `chapter.position` (position
  // globale, inchangée) reste l'identifiant utilisé pour la numérotation,
  // le scrollspy et le verrouillage : regrouper par module ne change rien
  // à ces mécanismes existants.
  type RenderBlock =
    | { kind: "chapter"; chapter: GeneratedCourse["chapters"][number] }
    | { kind: "moduleQuiz"; module: GeneratedModule };

  const blocks: RenderBlock[] = modules.flatMap((module) => [
    ...module.chapters.map((chapter): RenderBlock => ({ kind: "chapter", chapter })),
    ...(module.quiz && module.quiz.length > 0
      ? [{ kind: "moduleQuiz" as const, module }]
      : []),
  ]);

  // Même seuil de verrouillage qu'aujourd'hui (plan gratuit = les N
  // premiers chapitres), appliqué à cette séquence de blocs plutôt qu'à la
  // liste plate : dès le premier chapitre verrouillé rencontré, ce
  // chapitre ET tout ce qui suit (y compris le quiz du module en cours)
  // basculent dans la section floutée — un quiz de module n'est donc
  // jamais visible avant que toutes ses leçons ne le soient.
  let crossedLockBoundary = false;
  const unlockedBlocks: RenderBlock[] = [];
  const restBlocks: RenderBlock[] = [];
  for (const block of blocks) {
    if (block.kind === "chapter" && block.chapter.position >= unlockedCount) {
      crossedLockBoundary = true;
    }
    (crossedLockBoundary ? restBlocks : unlockedBlocks).push(block);
  }

  const lockedChapterCount = restBlocks.filter((b) => b.kind === "chapter").length;
  // Le quiz final d'une formation partielle n'existe pas encore : il vient avec la suite.
  const hasFinalQuiz = course.quiz.length > 0 || course.isPartial === true;
  const isLockedForThisCourse = locked && lockedChapterCount + course.quiz.length > 0;

  // Pour la DERNIÈRE leçon de chaque module qui a un quiz : le bouton
  // "Leçon suivante" de cette leçon doit mener à ce quiz plutôt qu'au
  // module suivant (ou au résumé, si c'est aussi la toute dernière leçon
  // de la formation). Un module sans quiz n'a aucune entrée ici, donc son
  // comportement reste exactement celui d'aujourd'hui.
  const nextOverrideByChapterPosition = new Map<number, { id: string; label: string }>();
  for (const courseModule of modules) {
    if (!courseModule.quiz || courseModule.quiz.length === 0) continue;
    const lastChapter = courseModule.chapters[courseModule.chapters.length - 1];
    if (!lastChapter) continue;
    nextOverrideByChapterPosition.set(lastChapter.position, {
      id: `module-quiz-${courseModule.position}`,
      label: "Faire le quiz du module",
    });
  }

  // Plan gratuit : mini-quiz juste après le chapitre offert, puis le bouton
  // d'abonnement (formation partielle d'un abonné : avant le bouton de suite).
  const showPreviewQuiz = (locked || partialPending) && (course.previewQuiz?.length ?? 0) > 0;
  if (showPreviewQuiz && unlockedCount > 0) {
    nextOverrideByChapterPosition.set(unlockedCount - 1, { id: "mini-quiz", label: "Faire le mini-quiz" });
  }

  function renderBlock(block: RenderBlock) {
    if (block.kind === "chapter") {
      return (
        <ChapterCard
          key={`chapitre-${block.chapter.position}`}
          chapter={block.chapter}
          index={block.chapter.position}
          totalChapters={totalChapters}
          completed={isChapterCompleted(block.chapter)}
          onToggleComplete={handleToggleComplete}
          nextOverride={nextOverrideByChapterPosition.get(block.chapter.position)}
        />
      );
    }
    return <ModuleQuizSection key={`module-quiz-${block.module.position}`} module={block.module} />;
  }

  const rest = (
    <>
      {restBlocks.length > 0 && (
        <div className="space-y-6">{restBlocks.map(renderBlock)}</div>
      )}
      <SummarySection course={course} />
      <QuizView quiz={course.quiz} quizId={course.quizId ?? null} />
    </>
  );

  return (
    <div className="w-full max-w-6xl lg:flex lg:items-start lg:gap-8">
      <CourseSidebar
        modules={modules}
        totalChapters={totalChapters}
        completedCount={completedCount}
        unlockedCount={unlockedCount}
        hasQuiz={hasFinalQuiz}
        maxChapterIndex={maxChapterIndex}
      />

      <div className="mx-auto w-full max-w-3xl lg:mx-0 lg:min-w-0 lg:flex-1">
        <div id="formation-top" className="flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
          <span className="rounded-lg border border-border-subtle bg-white/[0.03] px-3 py-1 font-medium text-foreground">
            {course.domain}
          </span>
          <span className="rounded-lg border border-border-subtle bg-white/[0.03] px-3 py-1">
            Niveau {course.level}
          </span>
          {isLockedForThisCourse && (
            <span className="rounded-lg border border-accent-violet/25 bg-accent-violet/[0.08] px-3 py-1 text-accent-violet-light">
              Formation gratuite
            </span>
          )}
        </div>

        <h1 className="mt-4 text-balance text-3xl font-semibold leading-[1.15] tracking-tight text-foreground sm:text-4xl">
          {course.title}
        </h1>

        <div className="mt-6 text-[0.95rem]">
          <MarkdownContent content={course.introduction} />
        </div>

        {continueTarget && (
          <Button type="button" onClick={() => scrollToId(continueTarget)} className="mt-5">
            {continueLabel}
          </Button>
        )}

        {/* Fiche de la formation : données réelles (nombre de chapitres et de
            modules, temps de lecture estimé à ~200 mots/minute, quiz). */}
        <dl className="course-facts mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border-subtle bg-border-subtle sm:grid-cols-4 [&>div]:bg-background-card [&>div]:px-4 [&>div]:py-3">
          <div>
            <dt className="text-xs text-foreground-muted">Chapitres</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums text-foreground">{course.chapters.length}</dd>
          </div>
          <div>
            <dt className="text-xs text-foreground-muted">Modules</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums text-foreground">{Math.max(course.modules?.length ?? 0, 1)}</dd>
          </div>
          <div>
            <dt className="text-xs text-foreground-muted">Lecture estimée</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums text-foreground">
              {Math.max(
                1,
                Math.round(
                  course.chapters.reduce(
                    // Leçon pas encore générée (ou verrouillée) : ~2 min de lecture.
                    (sum, c) => sum + (c.explanation.trim() ? c.explanation.split(/\s+/).filter(Boolean).length : 400),
                    0,
                  ) / 200,
                ),
              )}{" "}
              min
            </dd>
          </div>
          <div>
            <dt className="text-xs text-foreground-muted">Quiz final</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums text-foreground">
              {course.quiz.length > 0 ? `${course.quiz.length} questions` : course.isPartial ? "Avec la suite" : "—"}
            </dd>
          </div>
        </dl>

        <section className="mt-8 rounded-xl border border-border-subtle bg-white/[0.02] p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground-muted">
            <span aria-hidden className="text-accent-violet-light">
              ◆
            </span>
            Objectifs de la formation
          </h2>
          <ul className="mt-4 space-y-2.5">
            {course.objectives.map((objective, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-foreground">
                <span className="mt-0.5 shrink-0 text-accent-violet-light">✓</span>
                <span>{objective}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 space-y-6">{unlockedBlocks.map(renderBlock)}</div>

        {showPreviewQuiz && <PreviewQuizSection quiz={course.previewQuiz ?? []} />}

        {isLockedForThisCourse ? (
          <LockedPreview remainingChapters={lockedChapterCount} hasQuiz={hasFinalQuiz}>
            {rest}
          </LockedPreview>
        ) : partialPending && courseId ? (
          <ContinueGenerationCard courseId={courseId} remainingChapters={lockedChapterCount} />
        ) : (
          rest
        )}
      </div>
    </div>
  );
}
