// Plan gratuit (migration 0031) : les 25 % premières leçons sont lisibles.
import { describe, expect, it } from "vitest";
import { computeCourseAccess, redactLockedCourseContent } from "@/lib/courses/access";
import {
  freePreviewChapterCount,
  freeUnlockedChapterCount,
  generatedChapterCount,
} from "@/lib/courses/free-access";
import type { GeneratedChapter, GeneratedCourse, QuizQuestion } from "@/lib/courses/schemas";

const chapter = (position: number, explanation = `Texte ${position + 1}`): GeneratedChapter => ({
  position,
  title: `Leçon ${position + 1}`,
  explanation,
  keyTakeaway: explanation ? "À retenir" : "",
  example: { isReal: false, description: explanation ? "Exemple" : "", sourceUrl: null, sourceTitle: null },
  exercise: null,
});

const question = (id: string): QuizQuestion => ({
  id,
  position: 0,
  chapterIndex: null,
  question: `Question ${id}`,
  choices: ["A", "B"],
  correctChoiceIndex: 0,
  explanation: "Pourquoi",
});

function course(chapters: GeneratedChapter[], moduleSizes: number[], quizzes: Record<number, QuizQuestion[]> = {}): GeneratedCourse {
  let offset = 0;
  const modules = moduleSizes.map((size, position) => {
    const moduleChapters = chapters.slice(offset, offset + size);
    offset += size;
    return {
      position,
      title: `Module ${position + 1}`,
      chapters: moduleChapters,
      quizId: quizzes[position] ? `q-m${position + 1}` : null,
      quiz: quizzes[position] ?? [],
    };
  });
  return {
    topic: "Sujet",
    title: "Formation",
    domain: "Test",
    level: "débutant",
    introduction: "Intro",
    objectives: [],
    chapters,
    modules,
    summary: "",
    keyPoints: [],
    quiz: [],
    isPartial: true,
  };
}

// Formation gratuite typique : 4 modules de 3 leçons (12 leçons) → 25 % =
// 3 leçons, soit tout le module 1 et son quiz ; le reste est vide.
function partialFourModules(): GeneratedCourse {
  const chapters = Array.from({ length: 12 }, (_, i) => (i < 3 ? chapter(i) : chapter(i, "")));
  return course(chapters, [3, 3, 3, 3], { 0: [question("m1")] });
}

// 2 modules de 5 leçons (10 leçons) → 25 % = 3 leçons : le module 1 n'est
// couvert qu'en partie, donc aucun quiz de module n'est offert.
function partialTwoModules(): GeneratedCourse {
  const chapters = Array.from({ length: 10 }, (_, i) => (i < 3 ? chapter(i) : chapter(i, "")));
  return course(chapters, [5, 5]);
}

describe("freePreviewChapterCount — 25 % des leçons, arrondi au-dessus", () => {
  it.each([
    [6, 2],
    [8, 2],
    [9, 3],
    [10, 3],
    [12, 3],
    [15, 4],
    [16, 4],
    [20, 5],
  ])("%i leçons → %i offertes", (total, expected) => {
    expect(freePreviewChapterCount(total)).toBe(expected);
  });

  it("au moins une leçon, jamais plus que la formation", () => {
    expect(freePreviewChapterCount(0)).toBe(0);
    expect(freePreviewChapterCount(1)).toBe(1);
    expect(freePreviewChapterCount(3)).toBe(1);
  });
});

describe("freeUnlockedChapterCount", () => {
  it("applique les 25 % au nombre total de leçons, quel que soit le découpage en modules", () => {
    expect(freeUnlockedChapterCount(partialFourModules())).toBe(3);
    expect(freeUnlockedChapterCount(partialTwoModules())).toBe(3);
  });
});

describe("generatedChapterCount — formation partielle ouverte par un abonné", () => {
  it("compte les leçons déjà rédigées en tête de formation", () => {
    expect(generatedChapterCount(partialTwoModules())).toBe(3);
  });

  it("toute la formation quand aucune leçon n'est vide", () => {
    const chapters = [chapter(0), chapter(1), chapter(2)];
    expect(generatedChapterCount({ chapters })).toBe(3);
  });
});

describe("computeCourseAccess / redactLockedCourseContent — formation gratuite partielle", () => {
  it("plan gratuit : les 25 % et le quiz du module 1 (entièrement couvert) sont lisibles, la suite est verrouillée", () => {
    const access = computeCourseAccess(partialFourModules(), true);
    expect(access.unlockedCount).toBe(3);
    expect([...access.lockedChapterPositions]).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(access.lockedModulePositions.has(0)).toBe(false);
    expect(access.finalLocked).toBe(true);

    const safe = redactLockedCourseContent(partialFourModules(), true);
    expect(safe.chapters[2].explanation).toBe("Texte 3");
    expect(safe.modules?.[0].quiz).toHaveLength(1);
  });

  it("plan gratuit : le verrou tombe au milieu du module 1 quand il dépasse les 25 %", () => {
    const access = computeCourseAccess(partialTwoModules(), true);
    expect(access.unlockedCount).toBe(3);
    expect([...access.lockedChapterPositions]).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });

  it("abonné : rien n'est verrouillé ni retiré", () => {
    const partial = partialFourModules();
    expect(computeCourseAccess(partial, false).lockedChapterPositions.size).toBe(0);
    expect(redactLockedCourseContent(partial, false)).toBe(partial);
  });
});
