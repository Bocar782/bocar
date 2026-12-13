import type { GeneratedCourse } from "./schemas";

/**
 * Plan gratuit : le premier chapitre de la formation est offert (avec un
 * exercice et un mini-quiz), puis le bouton d'abonnement Pro — demande
 * explicite : la lecture gratuite reste courte pour que l'appel à
 * débloquer la suite arrive vite.
 */
export const FREE_PREVIEW_CHAPTERS = 1;

/** Nombre de leçons offertes pour une formation de `totalChapters` leçons. */
export function freePreviewChapterCount(totalChapters: number): number {
  if (totalChapters <= 0) return 0;
  return Math.min(totalChapters, FREE_PREVIEW_CHAPTERS);
}

/**
 * Leçons lisibles sur le plan gratuit : le chapitre offert, généré pour la
 * formation gratuite (génération limitée à ce chapitre, voir
 * `plannedChapterPlans` dans generate.ts) et appliqué de la même façon à
 * toute autre formation d'un compte gratuit. Utilisé à la fois côté
 * serveur (access.ts, ce qui est réellement envoyé au navigateur) et pour
 * l'affichage.
 */
export function freeUnlockedChapterCount(course: Pick<GeneratedCourse, "chapters">): number {
  return freePreviewChapterCount(course.chapters.length);
}

/**
 * Formation partielle ouverte par un abonné : nombre de leçons déjà
 * rédigées en tête de formation (la suite est encore vide, à générer).
 */
export function generatedChapterCount(course: Pick<GeneratedCourse, "chapters">): number {
  const firstEmpty = course.chapters.findIndex((chapter) => !chapter.explanation.trim());
  return firstEmpty === -1 ? course.chapters.length : firstEmpty;
}
