import type { GeneratedCourse } from "./schemas";

/**
 * Part d'une formation offerte sur le plan gratuit : 25 % des leçons
 * (demande explicite), arrondi au-dessus. Une formation compte entre 6 et
 * 20 leçons (2 à 4 modules de 3 à 5 leçons) : 2 à 5 leçons offertes.
 */
export const FREE_PREVIEW_PERCENT = 25;

/** Nombre de leçons offertes pour une formation de `totalChapters` leçons (au moins une). */
export function freePreviewChapterCount(totalChapters: number): number {
  if (totalChapters <= 0) return 0;
  return Math.min(totalChapters, Math.max(1, Math.ceil((totalChapters * FREE_PREVIEW_PERCENT) / 100)));
}

/**
 * Leçons lisibles sur le plan gratuit : les 25 % premières, générées pour
 * la formation gratuite (génération limitée à cette part, voir
 * `plannedChapterPlans` dans generate.ts) et appliquées de la même façon
 * à toute autre formation d'un compte gratuit. Utilisé à la fois côté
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
