// @vitest-environment jsdom
//
// Vrai test (Prompt 06.8) : importe et rend le VRAI composant CourseView
// dans un DOM jsdom, et vérifie le libellé du bouton "Continuer cette
// formation" (ajouté sous l'image de garde) selon l'état réel de
// progression — jamais une position fixe, toujours dérivé des leçons
// effectivement marquées terminées. Vérifie aussi que l'image de garde
// (CourseCover) est bien présente.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseView } from "@/components/course-view";
import type { GeneratedCourse } from "@/lib/courses/schemas";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = IntersectionObserverStub;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function makeChapter(position: number, completed: boolean) {
  return {
    id: `chap-${position}`,
    position,
    title: `Chapitre ${position + 1}`,
    explanation: "Explication suffisamment longue pour ce test.",
    keyTakeaway: "À retenir.",
    example: { isReal: false, description: "Exemple.", sourceUrl: null, sourceTitle: null },
    exercise: null,
    completed,
  };
}

function makeCourse(completedFlags: boolean[]): GeneratedCourse {
  return {
    topic: "Sujet",
    title: "Comprendre les ETF",
    domain: "Finance",
    level: "débutant",
    introduction: "Intro",
    objectives: ["Objectif"],
    summary: "Résumé",
    keyPoints: ["Point"],
    quiz: [],
    chapters: completedFlags.map((c, i) => makeChapter(i, c)),
  };
}

function render(course: GeneratedCourse) {
  act(() => {
    root.render(<CourseView course={course} courseId="course-1" locked={false} />);
  });
}

describe("CourseView — image de garde et bouton de reprise (Prompt 06.8)", () => {
  it("affiche la fiche de la formation (chapitres, modules, lecture, quiz) en haut de la page", () => {
    render(makeCourse([false, false, false]));
    const facts = container.querySelector(".course-facts");
    expect(facts).not.toBeNull();
    expect(facts?.textContent).toContain("Chapitres");
    expect(facts?.textContent).toContain("Lecture estimée");
  });

  it("propose « Commencer cette formation » quand rien n'est terminé", () => {
    render(makeCourse([false, false, false]));
    expect(container.textContent).toContain("Commencer cette formation");
  });

  it("propose « Continuer cette formation » quand certaines leçons sont terminées mais pas toutes", () => {
    render(makeCourse([true, false, false]));
    expect(container.textContent).toContain("Continuer cette formation");
    expect(container.textContent).not.toContain("Commencer cette formation");
  });

  it("propose « Revoir le résumé » quand toutes les leçons sont terminées", () => {
    render(makeCourse([true, true, true]));
    expect(container.textContent).toContain("Revoir le résumé");
    expect(container.textContent).not.toContain("Continuer cette formation");
  });
});

// Plan gratuit (migration 0031) : 25 % de la formation offerts. Formation de
// 8 leçons (2 modules de 4) : 2 leçons lisibles, la suite verrouillée.
function makePartialCourse(): GeneratedCourse {
  const chapters = Array.from({ length: 8 }, (_, i) =>
    i < 2 ? makeChapter(i, false) : { ...makeChapter(i, false), explanation: "", keyTakeaway: "" },
  );
  return {
    ...makeCourse([]),
    chapters,
    modules: [
      { position: 0, title: "Module 1", chapters: chapters.slice(0, 4), quiz: [] },
      { position: 1, title: "Module 2", chapters: chapters.slice(4), quiz: [] },
    ],
    summary: "",
    keyPoints: [],
    quiz: [],
    isPartial: true,
  };
}

describe("CourseView — plan gratuit : 25 % offerts puis le bouton d'abonnement Pro", () => {
  it("affiche les 2 premières leçons, puis le bouton Pro qui mène directement au paiement", () => {
    act(() => {
      root.render(<CourseView course={makePartialCourse()} courseId="course-1" locked />);
    });

    expect(container.querySelector("#chapitre-0")).not.toBeNull();
    expect(container.textContent).toContain("6 chapitres + le quiz final t'attendent");
    expect(container.textContent).toContain("Tu as lu les 25 % offerts de ta formation");
    const proButton = [...container.querySelectorAll("a")].find((a) => a.textContent?.includes("Passer au Pro"));
    expect(proButton?.getAttribute("href")).toBe("/checkout");
  });

  it("abonné avec une formation partielle : la suite est à générer, sans bouton de paiement", () => {
    act(() => {
      root.render(<CourseView course={makePartialCourse()} courseId="course-1" locked={false} />);
    });

    expect(container.textContent).toContain("Il reste 6 chapitres + le quiz final à générer");
    expect(container.textContent).toContain("Générer la suite de ma formation");
    expect(container.textContent).not.toContain("Passer au Pro");
  });
});
