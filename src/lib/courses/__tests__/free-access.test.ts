// Plan gratuit : le 1er chapitre est lisible (avec exercice et mini-quiz).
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

// Formation gratuite typique : 3 modules de 3 leçons (9 leçons) → 1 leçon
// offerte (avec exercice et mini-quiz) ; le reste est vide.
function partialThreeModules(): GeneratedCourse {
  const chapters = Array.from({ length: 9 }, (_, i) => (i < 1 ? chapter(i) : chapter(i, "")));
  return course(chapters, [3, 3, 3]);
}

// Module 1 d'une seule leçon : son quiz est entièrement couvert par la
// leçon offerte, il reste donc lisible.
function partialSingleLessonModule(): GeneratedCourse {
  const chapters = Array.from({ length: 4 }, (_, i) => (i < 1 ? chapter(i) : chapter(i, "")));
  return course(chapters, [1, 3], { 0: [question("m1")] });
}

describe("freePreviewChapterCount — 1 chapitre offert", () => {
  it.each([
    [1, 1],
    [3, 1],
    [6, 1],
    [9, 1],
    [12, 1],
    [20, 1],
  ])("%i leçons → %i offerte", (total, expected) => {
    expect(freePreviewChapterCount(total)).toBe(expected);
  });

  it("jamais plus que la formation", () => {
    expect(freePreviewChapterCount(0)).toBe(0);
    expect(freePreviewChapterCount(-1)).toBe(0);
  });
});

describe("freeUnlockedChapterCount", () => {
  it("1 chapitre, quel que soit le découpage en modules", () => {
    expect(freeUnlockedChapterCount(partialThreeModules())).toBe(1);
    expect(freeUnlockedChapterCount(partialSingleLessonModule())).toBe(1);
  });
});

describe("generatedChapterCount — formation partielle ouverte par un abonné", () => {
  it("compte les leçons déjà rédigées en tête de formation", () => {
    expect(generatedChapterCount(partialThreeModules())).toBe(1);
  });

  it("toute la formation quand aucune leçon n'est vide", () => {
    const chapters = [chapter(0), chapter(1), chapter(2)];
    expect(generatedChapterCount({ chapters })).toBe(3);
  });
});

describe("computeCourseAccess / redactLockedCourseContent — formation gratuite partielle", () => {
  it("plan gratuit : seul le 1er chapitre est lisible, la suite (quiz du module 1 compris) est verrouillée", () => {
    const access = computeCourseAccess(partialThreeModules(), true);
    expect(access.unlockedCount).toBe(1);
    expect([...access.lockedChapterPositions]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(access.finalLocked).toBe(true);

    const safe = redactLockedCourseContent(partialThreeModules(), true);
    expect(safe.chapters[0].explanation).toBe("Texte 1");
  });

  it("plan gratuit : le quiz d'un module entièrement couvert par le chapitre offert reste lisible", () => {
    const access = computeCourseAccess(partialSingleLessonModule(), true);
    expect(access.lockedModulePositions.has(0)).toBe(false);
    const safe = redactLockedCourseContent(partialSingleLessonModule(), true);
    expect(safe.modules?.[0].quiz).toHaveLength(1);
  });

  it("abonné : rien n'est verrouillé ni retiré", () => {
    const partial = partialThreeModules();
    expect(computeCourseAccess(partial, false).lockedChapterPositions.size).toBe(0);
    expect(redactLockedCourseContent(partial, false)).toBe(partial);
  });
});
