import { FREE_PLAN_UNLOCKED_CHAPTERS } from "./plan";
import type { GeneratedCourse } from "./schemas";

/**
 * Nombre de leçons lisibles sur le plan gratuit (migration 0031) : tout le
 * premier module (ses leçons et son quiz), quand la formation compte
 * plusieurs modules. Une ancienne formation à un seul module garde la
 * règle d'origine (les 2 premières leçons), pour ne jamais débloquer toute
 * une formation d'un coup. Utilisé à la fois côté serveur (access.ts, ce
 * qui est réellement envoyé au navigateur) et pour l'affichage.
 */
export function freeUnlockedChapterCount(course: Pick<GeneratedCourse, "chapters" | "modules">): number {
  const modules = course.modules ?? [];
  if (modules.length >= 2 && modules[0].chapters.length > 0) {
    return Math.min(modules[0].chapters.length, course.chapters.length);
  }
  return Math.min(FREE_PLAN_UNLOCKED_CHAPTERS, course.chapters.length);
}
