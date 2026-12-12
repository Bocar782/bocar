// Plan gratuit (migration 0031) : tout le premier module est lisible.
import { describe, expect, it } from "vitest";
import { computeCourseAccess, redactLockedCourseContent } from "@/lib/courses/access";
import { freeUnlockedChapterCount } from "@/lib/courses/free-access";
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

// Formation partielle typique : module 1 (3 leçons + quiz) généré, module 2
// (3 leçons) encore vide, sans résumé ni quiz final.
function partialCourse(): GeneratedCourse {
  const chapters = [chapter(0), chapter(1), chapter(2), chapter(3, ""), chapter(4, ""), chapter(5, "")];
  return {
    topic: "Sujet",
    title: "Formation",
    domain: "Test",
    level: "débutant",
    introduction: "Intro",
    objectives: [],
    chapters,
    modules: [
      { position: 0, title: "Module 1", chapters: chapters.slice(0, 3), quizId: "q-m1", quiz: [question("m1")] },
      { position: 1, title: "Module 2", chapters: chapters.slice(3), quizId: null, quiz: [] },
    ],
    summary: "",
    keyPoints: [],
    quiz: [],
    isPartial: true,
  };
}

describe("freeUnlockedChapterCount", () => {
  it("débloque toutes les leçons du premier module quand la formation a plusieurs modules", () => {
    expect(freeUnlockedChapterCount(partialCourse())).toBe(3);
  });

  it("garde la règle d'origine (2 leçons) pour une ancienne formation à un seul module", () => {
    const chapters = [chapter(0), chapter(1), chapter(2), chapter(3)];
    expect(freeUnlockedChapterCount({ chapters, modules: [{ position: 0, title: "M", chapters }] })).toBe(2);
    expect(freeUnlockedChapterCount({ chapters, modules: [] })).toBe(2);
  });
});

describe("computeCourseAccess / redactLockedCourseContent — formation gratuite partielle", () => {
  it("plan gratuit : le premier module et son quiz sont lisibles, la suite et le quiz final sont verrouillés", () => {
    const access = computeCourseAccess(partialCourse(), true);
    expect(access.unlockedCount).toBe(3);
    expect([...access.lockedChapterPositions]).toEqual([3, 4, 5]);
    expect(access.lockedModulePositions.has(0)).toBe(false);
    expect(access.finalLocked).toBe(true);

    const safe = redactLockedCourseContent(partialCourse(), true);
    expect(safe.chapters[2].explanation).toBe("Texte 3");
    expect(safe.modules?.[0].quiz).toHaveLength(1);
  });

  it("abonné : rien n'est verrouillé ni retiré", () => {
    const course = partialCourse();
    expect(computeCourseAccess(course, false).lockedChapterPositions.size).toBe(0);
    expect(redactLockedCourseContent(course, false)).toBe(course);
  });
});
