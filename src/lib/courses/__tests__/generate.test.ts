// Vrais tests automatisés (Prompt 05.9, dernières sécurisations) :
// importent et exécutent le VRAI code de src/lib/courses/generate.ts
// (pas une copie de sa logique) — seul le client Anthropic (frontière
// externe payante) est mocké. Aucun appel réel à l'API Anthropic.
import { describe, expect, it, vi } from "vitest";
import {
  ConcurrencyLimiter,
  CourseGenerationError,
  MAX_CHAPTERS_PER_MODULE,
  MAX_CONCURRENT_AI_CALLS,
  MAX_DIAGNOSTIC_QUESTIONS,
  MIN_DIAGNOSTIC_QUESTIONS,
  MAX_MODULE_COUNT,
  MIN_CHAPTERS_PER_MODULE,
  MIN_MODULE_COUNT,
  flattenModulePlans,
  generateAdaptiveDiagnosticQuestion,
  generateCourse,
  generateFreeDiagnosticQuestion,
  isTopicPlausible,
  validateChapterContent,
  validateProgrammeStructure,
  writeChapter,
} from "@/lib/courses/generate";
import type { FlatChapterPlan } from "@/lib/courses/generate";
import type { Analysis, ChapterContent, Programme, ProgrammeModule } from "@/lib/courses/schemas";

function makeModule(title: string, objective: string, chapterCount: number): ProgrammeModule {
  return {
    title,
    objective,
    chapters: Array.from({ length: chapterCount }, (_, i) => ({
      title: `Leçon ${i + 1} de ${title}`,
      summary: `Résumé ${i + 1}`,
      exampleIndex: null,
    })),
  };
}

function makeProgramme(modules: ProgrammeModule[]): Programme {
  return {
    introduction: "Introduction",
    objectives: ["Objectif global"],
    summaryAngle: "Angle",
    modules,
  };
}

const ANALYSIS: Analysis = {
  title: "Formation test",
  domain: "Test",
  level: "débutant",
  angle: "pratique",
  moduleCount: 3,
  usesRealWorldExamples: false,
};

// ---------------------------------------------------------------------
// validateProgrammeStructure — vraie fonction importée
// ---------------------------------------------------------------------

describe("validateProgrammeStructure (vrai code)", () => {
  it("refuse 1 module", () => {
    const errors = validateProgrammeStructure(makeProgramme([makeModule("M1", "Obj1", 4)]));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(" ")).toMatch(/Nombre de modules invalide/);
  });

  it("refuse 5 modules", () => {
    const programme = makeProgramme(
      Array.from({ length: 5 }, (_, i) => makeModule(`M${i + 1}`, `Obj${i + 1}`, 4)),
    );
    const errors = validateProgrammeStructure(programme);
    expect(errors.join(" ")).toMatch(/Nombre de modules invalide/);
  });

  it("refuse un module à 2 leçons", () => {
    const programme = makeProgramme([makeModule("M1", "Obj1", 2), makeModule("M2", "Obj2", 4)]);
    const errors = validateProgrammeStructure(programme);
    expect(errors.some((e) => e.includes("Module 1") && e.includes("leçon"))).toBe(true);
  });

  it("refuse un module à 6 leçons", () => {
    const programme = makeProgramme([makeModule("M1", "Obj1", 6), makeModule("M2", "Obj2", 4)]);
    const errors = validateProgrammeStructure(programme);
    expect(errors.some((e) => e.includes("Module 1") && e.includes("leçon"))).toBe(true);
  });

  it(`accepte une structure valide (${MIN_MODULE_COUNT} à ${MAX_MODULE_COUNT} modules, ${MIN_CHAPTERS_PER_MODULE} à ${MAX_CHAPTERS_PER_MODULE} leçons)`, () => {
    const valid2 = makeProgramme([makeModule("M1", "Obj1", MIN_CHAPTERS_PER_MODULE), makeModule("M2", "Obj2", MAX_CHAPTERS_PER_MODULE)]);
    const valid4 = makeProgramme([
      makeModule("M1", "Obj1", 3),
      makeModule("M2", "Obj2", 4),
      makeModule("M3", "Obj3", 5),
      makeModule("M4", "Obj4", 3),
    ]);
    expect(validateProgrammeStructure(valid2)).toEqual([]);
    expect(validateProgrammeStructure(valid4)).toEqual([]);
  });

  it("refuse un titre ou un objectif vide même avec un nombre de leçons valide", () => {
    const emptyTitle = makeProgramme([makeModule("", "Obj1", 4), makeModule("M2", "Obj2", 4)]);
    const emptyObjective = makeProgramme([makeModule("M1", "   ", 4), makeModule("M2", "Obj2", 4)]);
    expect(validateProgrammeStructure(emptyTitle).some((e) => e.includes("titre manquant ou vide"))).toBe(true);
    expect(
      validateProgrammeStructure(emptyObjective).some((e) => e.includes("objectif pédagogique manquant ou vide")),
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------
// flattenModulePlans — vraie fonction importée
// ---------------------------------------------------------------------

describe("flattenModulePlans (vrai code)", () => {
  it("transmet le bon titre/objectif/position à chaque leçon, par module", () => {
    const modules = [makeModule("Module A", "Objectif A", 3), makeModule("Module B", "Objectif B", 4)];
    const flat: FlatChapterPlan[] = flattenModulePlans(modules);

    expect(flat).toHaveLength(7);
    expect(flat.every((p) => p.totalModules === 2)).toBe(true);

    const moduleA = flat.filter((p) => p.moduleIndex === 0);
    const moduleB = flat.filter((p) => p.moduleIndex === 1);

    expect(moduleA.every((p) => p.moduleTitle === "Module A" && p.moduleObjective === "Objectif A")).toBe(true);
    expect(moduleB.every((p) => p.moduleTitle === "Module B" && p.moduleObjective === "Objectif B")).toBe(true);
    expect(moduleA.map((p) => p.positionInModule)).toEqual([0, 1, 2]);
    expect(moduleB.map((p) => p.positionInModule)).toEqual([0, 1, 2, 3]);
    expect(flat.map((p) => p.globalIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

// ---------------------------------------------------------------------
// ConcurrencyLimiter — vraie classe importée
// ---------------------------------------------------------------------

describe("ConcurrencyLimiter (vrai code)", () => {
  it(`ne dépasse jamais ${MAX_CONCURRENT_AI_CALLS} exécutions simultanées`, async () => {
    const limiter = new ConcurrencyLimiter(MAX_CONCURRENT_AI_CALLS);
    let current = 0;
    let maxObserved = 0;

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        limiter.run(async () => {
          current += 1;
          maxObserved = Math.max(maxObserved, current);
          await new Promise((r) => setTimeout(r, 5 + (i % 3) * 5));
          current -= 1;
          return i;
        }),
      ),
    );

    expect(maxObserved).toBeLessThanOrEqual(MAX_CONCURRENT_AI_CALLS);
    expect(maxObserved).toBe(MAX_CONCURRENT_AI_CALLS);
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it("propage les erreurs sans rester bloqué", async () => {
    const limiter = new ConcurrencyLimiter(MAX_CONCURRENT_AI_CALLS);

    await expect(
      Promise.all([
        limiter.run(async () => "ok"),
        limiter.run(async () => {
          throw new Error("échec simulé");
        }),
      ]),
    ).rejects.toThrow("échec simulé");

    // Le sémaphore doit rester utilisable après une erreur (place libérée
    // dans le `finally` du vrai code).
    let maxAfter = 0;
    let currentAfter = 0;
    const after = await Promise.all(
      Array.from({ length: 6 }, () =>
        limiter.run(async () => {
          currentAfter += 1;
          maxAfter = Math.max(maxAfter, currentAfter);
          await new Promise((r) => setTimeout(r, 5));
          currentAfter -= 1;
          return true;
        }),
      ),
    );
    expect(after.every(Boolean)).toBe(true);
    expect(maxAfter).toBeLessThanOrEqual(MAX_CONCURRENT_AI_CALLS);
  });
});

// ---------------------------------------------------------------------
// writeChapter — vraie fonction importée, client Anthropic mocké :
// vérifie la transmission RÉELLE de moduleObjective dans le prompt envoyé.
// ---------------------------------------------------------------------

describe("writeChapter (vrai code, client Anthropic mocké)", () => {
  it("transmet le titre, l'objectif du module et la position de la leçon dans le prompt réellement envoyé", async () => {
    const modules = [makeModule("Fondamentaux", "Savoir identifier les bases", 3), makeModule("Avancé", "Savoir appliquer en situation réelle", 4)];
    const plans = flattenModulePlans(modules);
    const plan = plans[4]; // 2e leçon du module "Avancé" (moduleIndex 1, positionInModule 1)

    let capturedUser = "";
    const mockClient = {
      messages: {
        parse: vi.fn(async (args: { system: string; messages: { content: string }[] }) => {
          // `client.messages.parse` reçoit `messages: [{ role: "user", content }]`
          // (voir parseStructured dans generate.ts) — pas un champ `user` direct.
          capturedUser = args.messages[0].content;
          return {
            stop_reason: "end_turn",
            parsed_output: {
              explanation: "Explication.",
              keyTakeaway: "À retenir.",
              example: { isReal: false, description: "Exemple fictif.", sourceUrl: null, sourceTitle: null },
            },
          };
        }),
      },
    };

    await writeChapter(mockClient as never, ANALYSIS, modules, plan, null);

    expect(mockClient.messages.parse).toHaveBeenCalledTimes(1);
    expect(capturedUser).toContain(plan.moduleTitle);
    expect(capturedUser).toContain(plan.moduleObjective);
    expect(capturedUser).toContain("Avancé");
    expect(capturedUser).toContain("Savoir appliquer en situation réelle");
    expect(capturedUser).toContain(`module ${plan.moduleIndex + 1}/${plan.totalModules}`);
    expect(capturedUser).toContain(`${plan.positionInModule + 1}ᵉ sur ${plan.chaptersInModule}`);
    // L'objectif du MODULE SUIVANT ne doit jamais apparaître comme étant
    // celui de cette leçon (vérifie qu'on transmet le bon module, pas
    // n'importe lequel).
    expect(capturedUser).not.toContain("Fondamentaux\" (module 2");
  });
});

// ---------------------------------------------------------------------
// generateCourse — vraie orchestration importée, client Anthropic mocké :
// vérifie la propagation d'une erreur de structure et l'absence d'appels
// coûteux supplémentaires après l'échec.
// ---------------------------------------------------------------------

function systemIncludes(system: string, needle: string): boolean {
  return system.includes(needle);
}

describe("generateCourse (vrai code, client Anthropic mocké) — échec de structure", () => {
  it("rejette avec CourseGenerationError et n'appelle jamais la rédaction de leçon/quiz/résumé après un programme invalide persistant", async () => {
    const calls: string[] = [];

    const parse = vi.fn(async (args: { system: string }) => {
      if (systemIncludes(args.system, "ingénierie pédagogique")) {
        calls.push("analyse");
        return {
          stop_reason: "end_turn",
          parsed_output: { ...ANALYSIS },
        };
      }
      if (systemIncludes(args.system, "plan détaillé d'une formation structurée en modules")) {
        calls.push("programme");
        // Toujours invalide (1 seul module) — même après la tentative de
        // correction : le vrai buildProgramme() doit abandonner proprement.
        return {
          stop_reason: "end_turn",
          parsed_output: {
            introduction: "Intro",
            objectives: ["Obj"],
            summaryAngle: "Angle",
            modules: [{ title: "Unique", objective: "Objectif", chapters: [
              { title: "L1", summary: "S1", exampleIndex: null },
              { title: "L2", summary: "S2", exampleIndex: null },
              { title: "L3", summary: "S3", exampleIndex: null },
            ] }],
          },
        };
      }
      if (systemIncludes(args.system, "rédiges une leçon COURTE")) {
        calls.push("chapitre");
      }
      if (systemIncludes(args.system, "résumé final d'une formation à partir de ses points clés")) {
        calls.push("resume");
      }
      if (systemIncludes(args.system, "validation des acquis pour UN SEUL module")) {
        calls.push("quiz_module");
      }
      if (systemIncludes(args.system, "quiz FINAL d'une formation")) {
        calls.push("quiz_final");
      }
      throw new Error(`system prompt inattendu dans ce test : ${args.system.slice(0, 60)}`);
    });

    vi.doMock("@/lib/anthropic/client", () => ({
      createAnthropicClient: () => ({ messages: { parse, create: vi.fn() } }),
    }));

    vi.resetModules();
    const { generateCourse: realGenerateCourse, CourseGenerationError: RealError } = await import(
      "@/lib/courses/generate"
    );

    await expect(realGenerateCourse("Sujet de test", () => {})).rejects.toThrow(RealError);

    // L'analyse (1) puis exactement 2 tentatives de programme (initiale +
    // 1 correction, jamais plus) : aucun appel coûteux de rédaction de
    // leçon, de résumé ou de quiz n'a lieu après l'échec de structure.
    expect(calls).toEqual(["analyse", "programme", "programme"]);
    expect(calls.filter((c) => c === "chapitre")).toHaveLength(0);
    expect(calls.filter((c) => c === "resume")).toHaveLength(0);
    expect(calls.filter((c) => c === "quiz_module")).toHaveLength(0);
    expect(calls.filter((c) => c === "quiz_final")).toHaveLength(0);

    vi.doUnmock("@/lib/anthropic/client");
    vi.resetModules();
  });
});

// ---------------------------------------------------------------------
// validateChapterContent — vraie fonction importée (Prompt 05.11, LOT D)
// ---------------------------------------------------------------------

function makePlan(overrides: Partial<FlatChapterPlan> = {}): FlatChapterPlan {
  return {
    globalIndex: 0,
    moduleIndex: 0,
    totalModules: 1,
    moduleTitle: "Module",
    moduleObjective: "Objectif",
    positionInModule: 0,
    chaptersInModule: 3,
    title: "Leçon",
    summary: "Résumé",
    exampleIndex: null,
    ...overrides,
  };
}

function makeChapterContent(overrides: Partial<ChapterContent> = {}): ChapterContent {
  return {
    explanation: "Une explication suffisamment longue pour passer la validation légère de longueur.",
    keyTakeaway: "À retenir.",
    example: { isReal: false, description: "Un exemple.", sourceUrl: null, sourceTitle: null },
    exercise: null,
    ...overrides,
  };
}

describe("validateChapterContent (vrai code)", () => {
  it("accepte un contenu valide sans exercice", () => {
    expect(validateChapterContent(makeChapterContent(), makePlan())).toEqual([]);
  });

  it("accepte un contenu valide AVEC un exercice cohérent (consigne + correction)", () => {
    const content = makeChapterContent({ exercise: { prompt: "Fais ceci.", solution: "Voici comment." } });
    expect(validateChapterContent(content, makePlan())).toEqual([]);
  });

  it("n'exige pas de longueur artificielle : une explication courte mais au-dessus du plancher est acceptée", () => {
    const content = makeChapterContent({ explanation: "Une explication courte mais déjà suffisante ici." });
    expect(validateChapterContent(content, makePlan())).toEqual([]);
  });

  it("refuse une explication anormalement vide ou tronquée", () => {
    const content = makeChapterContent({ explanation: "Trop court." });
    const errors = validateChapterContent(content, makePlan());
    expect(errors.some((e) => e.includes("explication anormalement"))).toBe(true);
  });

  it("refuse un encadré à retenir vide", () => {
    const content = makeChapterContent({ keyTakeaway: "   " });
    const errors = validateChapterContent(content, makePlan());
    expect(errors.some((e) => e.includes("à retenir"))).toBe(true);
  });

  it("refuse un exemple vide", () => {
    const content = makeChapterContent({
      example: { isReal: false, description: "   ", sourceUrl: null, sourceTitle: null },
    });
    const errors = validateChapterContent(content, makePlan());
    expect(errors.some((e) => e.includes("exemple manquant ou vide"))).toBe(true);
  });

  it("refuse un exercice incohérent : consigne présente mais correction vide", () => {
    const content = makeChapterContent({ exercise: { prompt: "Fais ceci.", solution: "   " } });
    const errors = validateChapterContent(content, makePlan());
    expect(errors.some((e) => e.includes("exercice présent mais incomplet"))).toBe(true);
  });

  it("refuse un exercice incohérent : correction présente mais consigne vide", () => {
    const content = makeChapterContent({ exercise: { prompt: "", solution: "Voici comment." } });
    const errors = validateChapterContent(content, makePlan());
    expect(errors.some((e) => e.includes("exercice présent mais incomplet"))).toBe(true);
  });
});

// ---------------------------------------------------------------------
// writeChapter — vérifie la transmission des nouvelles consignes LOT B/C
// ---------------------------------------------------------------------

describe("writeChapter (vrai code) — nouvelles consignes LOT B/C", () => {
  it("transmet la consigne anti-répétition inter-leçons et la consigne d'exercice facultatif", async () => {
    const modules = [makeModule("Module A", "Objectif A", 3)];
    const plan = flattenModulePlans(modules)[0];

    let capturedSystem = "";
    let capturedUser = "";
    const mockClient = {
      messages: {
        parse: vi.fn(async (args: { system: string; messages: { content: string }[] }) => {
          capturedSystem = args.system;
          capturedUser = args.messages[0].content;
          return {
            stop_reason: "end_turn",
            parsed_output: makeChapterContent(),
          };
        }),
      },
    };

    await writeChapter(mockClient as never, ANALYSIS, modules, plan, null);

    expect(capturedUser).toMatch(/connaissances NOUVELLES/);
    expect(capturedUser).toMatch(/ne réexplique jamais/);
    // Leçons courtes (demande explicite : trop de lecture) : 300 à 500 mots,
    // 2 ou 3 sous-parties au maximum, sans remplissage.
    expect(capturedSystem).toMatch(/leçon COURTE/);
    expect(capturedSystem).toMatch(/300 à 500 mots/);
    expect(capturedSystem).toMatch(/2 ou 3 sous-parties au maximum/);
    expect(capturedSystem).toMatch(/aucun remplissage/);
    expect(capturedUser).toMatch(/laisse `exercise` à null/);
    // Sans diagnostic, aucun profil d'apprenant n'est inventé.
    expect(capturedUser).not.toMatch(/dans ton cas/);
  });

  it("adapte la leçon aux réponses du diagnostic et rend l'exercice obligatoire pour le chapitre offert", async () => {
    const modules = [makeModule("Module A", "Objectif A", 3)];
    const plan = flattenModulePlans(modules)[0];

    let capturedUser = "";
    let capturedFormat: unknown;
    const mockClient = {
      messages: {
        parse: vi.fn(async (args: { messages: { content: string }[]; output_config?: { format?: unknown } }) => {
          capturedUser = args.messages[0].content;
          capturedFormat = args.output_config?.format;
          return {
            stop_reason: "end_turn",
            parsed_output: { ...makeChapterContent(), exercise: { prompt: "Consigne", solution: "Correction" } },
          };
        }),
      },
    };

    const result = await writeChapter(mockClient as never, ANALYSIS, modules, plan, null, {
      diagnosticAnswers: [
        { questionId: "objectif", question: "Quel est ton objectif ?", answer: "Lancer ma boutique en ligne de bougies" },
      ],
      requireExercise: true,
    });

    expect(capturedUser).toContain("Lancer ma boutique en ligne de bougies");
    expect(capturedUser).toMatch(/dans ton cas/);
    expect(capturedUser).toMatch(/OBLIGATOIREMENT un exercice/);
    expect(capturedUser).not.toMatch(/laisse `exercise` à null/);
    expect(capturedFormat).toBeDefined();
    expect(result.exercise).toEqual({ prompt: "Consigne", solution: "Correction" });
  });
});

// ---------------------------------------------------------------------
// generateCourse — succès complet multi-modules, avec et sans exercice
// ---------------------------------------------------------------------

describe("generateCourse (vrai code, client Anthropic mocké) — succès complet multi-modules", () => {
  it("génère 2 modules (3 leçons chacun), transmet l'exercice jusqu'au résultat pour les leçons qui en ont, null pour les autres", async () => {
    let chapterCallCount = 0;

    const parse = vi.fn(async (args: { system: string }) => {
      if (systemIncludes(args.system, "ingénierie pédagogique")) {
        return {
          stop_reason: "end_turn",
          parsed_output: { ...ANALYSIS, moduleCount: 2, usesRealWorldExamples: false },
        };
      }
      if (systemIncludes(args.system, "plan détaillé d'une formation structurée en modules")) {
        return {
          stop_reason: "end_turn",
          parsed_output: {
            introduction: "Intro",
            objectives: ["Obj"],
            summaryAngle: "Angle",
            modules: [
              {
                title: "Module A",
                objective: "Objectif A",
                chapters: [
                  { title: "A1", summary: "SA1", exampleIndex: null },
                  { title: "A2", summary: "SA2", exampleIndex: null },
                  { title: "A3", summary: "SA3", exampleIndex: null },
                ],
              },
              {
                title: "Module B",
                objective: "Objectif B",
                chapters: [
                  { title: "B1", summary: "SB1", exampleIndex: null },
                  { title: "B2", summary: "SB2", exampleIndex: null },
                  { title: "B3", summary: "SB3", exampleIndex: null },
                ],
              },
            ],
          },
        };
      }
      if (systemIncludes(args.system, "rédiges une leçon COURTE")) {
        chapterCallCount += 1;
        const hasExercise = chapterCallCount % 2 === 1; // une sur deux a un exercice
        return {
          stop_reason: "end_turn",
          parsed_output: makeChapterContent({
            explanation: `Explication suffisamment longue pour la leçon numéro ${chapterCallCount}, qui passe la validation.`,
            exercise: hasExercise ? { prompt: "Consigne.", solution: "Correction." } : null,
          }),
        };
      }
      if (systemIncludes(args.system, "résumé final d'une formation à partir de ses points clés")) {
        return { stop_reason: "end_turn", parsed_output: { summary: "Résumé final.", keyPoints: ["Point 1"] } };
      }
      if (systemIncludes(args.system, "validation des acquis pour UN SEUL module")) {
        return { stop_reason: "end_turn", parsed_output: { questions: [] } };
      }
      if (systemIncludes(args.system, "quiz FINAL d'une formation")) {
        return { stop_reason: "end_turn", parsed_output: { questions: [] } };
      }
      throw new Error(`system prompt inattendu dans ce test : ${args.system.slice(0, 60)}`);
    });

    vi.doMock("@/lib/anthropic/client", () => ({
      createAnthropicClient: () => ({ messages: { parse, create: vi.fn() } }),
    }));
    vi.resetModules();
    const { generateCourse: realGenerateCourse } = await import("@/lib/courses/generate");

    const course = await realGenerateCourse("Sujet multi-modules", () => {});

    expect(course.modules).toHaveLength(2);
    expect(course.chapters).toHaveLength(6);
    expect(chapterCallCount).toBe(6);

    const withExercise = course.chapters.filter((c) => c.exercise !== null);
    const withoutExercise = course.chapters.filter((c) => c.exercise === null);
    expect(withExercise.length).toBeGreaterThan(0);
    expect(withoutExercise.length).toBeGreaterThan(0);
    expect(withExercise[0].exercise).toEqual({ prompt: "Consigne.", solution: "Correction." });

    vi.doUnmock("@/lib/anthropic/client");
    vi.resetModules();
  });
});

// ---------------------------------------------------------------------
// generateCourse — rejet d'un contenu de leçon invalide (LOT D)
// ---------------------------------------------------------------------

describe("generateCourse (vrai code, client Anthropic mocké) — rejet d'un contenu de leçon invalide", () => {
  it("rejette avec CourseGenerationError si une leçon revient avec une explication anormalement vide, sans jamais appeler résumé ni quiz", async () => {
    const calls: string[] = [];

    const parse = vi.fn(async (args: { system: string }) => {
      if (systemIncludes(args.system, "ingénierie pédagogique")) {
        return {
          stop_reason: "end_turn",
          parsed_output: { ...ANALYSIS, moduleCount: 2, usesRealWorldExamples: false },
        };
      }
      if (systemIncludes(args.system, "plan détaillé d'une formation structurée en modules")) {
        return {
          stop_reason: "end_turn",
          parsed_output: {
            introduction: "Intro",
            objectives: ["Obj"],
            summaryAngle: "Angle",
            modules: [
              {
                title: "Module A",
                objective: "Objectif A",
                chapters: [
                  { title: "A1", summary: "SA1", exampleIndex: null },
                  { title: "A2", summary: "SA2", exampleIndex: null },
                  { title: "A3", summary: "SA3", exampleIndex: null },
                ],
              },
              {
                title: "Module B",
                objective: "Objectif B",
                chapters: [
                  { title: "B1", summary: "SB1", exampleIndex: null },
                  { title: "B2", summary: "SB2", exampleIndex: null },
                  { title: "B3", summary: "SB3", exampleIndex: null },
                ],
              },
            ],
          },
        };
      }
      if (systemIncludes(args.system, "rédiges une leçon COURTE")) {
        calls.push("chapitre");
        // Explication anormalement vide : doit être rejetée par
        // validateChapterContent, bien AVANT tout résumé/quiz.
        return {
          stop_reason: "end_turn",
          parsed_output: makeChapterContent({ explanation: "Trop court." }),
        };
      }
      if (systemIncludes(args.system, "résumé final d'une formation à partir de ses points clés")) {
        calls.push("resume");
        return { stop_reason: "end_turn", parsed_output: { summary: "x", keyPoints: [] } };
      }
      if (systemIncludes(args.system, "validation des acquis pour UN SEUL module")) {
        calls.push("quiz_module");
        return { stop_reason: "end_turn", parsed_output: { questions: [] } };
      }
      if (systemIncludes(args.system, "quiz FINAL d'une formation")) {
        calls.push("quiz_final");
        return { stop_reason: "end_turn", parsed_output: { questions: [] } };
      }
      throw new Error(`system prompt inattendu dans ce test : ${args.system.slice(0, 60)}`);
    });

    vi.doMock("@/lib/anthropic/client", () => ({
      createAnthropicClient: () => ({ messages: { parse, create: vi.fn() } }),
    }));
    vi.resetModules();
    const { generateCourse: realGenerateCourse, CourseGenerationError: RealError } = await import(
      "@/lib/courses/generate"
    );

    let caughtError: unknown;
    try {
      await realGenerateCourse("Sujet", () => {});
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(RealError);
    expect((caughtError as Error).message).toMatch(/leçon invalide|explication anormalement/);
    expect(calls.filter((c) => c === "resume")).toHaveLength(0);
    expect(calls.filter((c) => c === "quiz_module")).toHaveLength(0);
    expect(calls.filter((c) => c === "quiz_final")).toHaveLength(0);

    vi.doUnmock("@/lib/anthropic/client");
    vi.resetModules();
  });
});

// Ce test réimporte generate.ts normalement (sans mock actif) pour
// s'assurer que le mock ci-dessus n'a pas pollué les autres suites.
describe("generateCourse export sanity", () => {
  it("expose bien generateCourse et CourseGenerationError", () => {
    expect(typeof generateCourse).toBe("function");
    expect(CourseGenerationError).toBeDefined();
  });
});

describe("Prompt 06.40 : isTopicPlausible — heuristique zéro coût (aucun appel Claude)", () => {
  it("rejette le charabia clavier (sans aucune voyelle)", () => {
    expect(isTopicPlausible("hddkd")).toBe(false);
    expect(isTopicPlausible("xzcvbn")).toBe(false);
  });

  it("rejette les sujets-blagues courants (ex. signalé réellement par un utilisateur)", () => {
    expect(isTopicPlausible("caca")).toBe(false);
    expect(isTopicPlausible("lol")).toBe(false);
    expect(isTopicPlausible("asdf")).toBe(false);
  });

  it("accepte un vrai mot, même vague", () => {
    expect(isTopicPlausible("voiture")).toBe(true);
    expect(isTopicPlausible("ecommerce")).toBe(true);
    expect(isTopicPlausible("la bourse")).toBe(true);
    expect(isTopicPlausible("yoga")).toBe(true);
  });

  it("rejette une chaîne vide ou trop courte", () => {
    expect(isTopicPlausible("")).toBe(false);
    expect(isTopicPlausible("  ")).toBe(false);
    expect(isTopicPlausible("a")).toBe(false);
  });
});

describe("Prompt 06.40 : generateFreeDiagnosticQuestion — diagnostic figé par catégorie, zéro appel Claude (plan gratuit)", () => {
  it("pose toujours 'niveau' en 1ère question, avec le sujet exact dans le texte", () => {
    const question = generateFreeDiagnosticQuestion("La randonnée", []);
    expect(question?.id).toBe("niveau");
    expect(question?.question).toContain("La randonnée");
  });

  it("détecte la catégorie e-commerce et personnalise la question suivante selon la réponse précédente (effet d'écoute)", () => {
    const afterNiveau = [{ questionId: "niveau", question: "Où en es-tu ?", answer: "Je découvre tout juste le sujet" }];
    const q2 = generateFreeDiagnosticQuestion("Monter une boutique en ligne", afterNiveau);
    expect(q2?.id).toBe("ventes");

    const afterVentesNon = [
      ...afterNiveau,
      { questionId: "ventes", question: q2!.question, answer: "Non, jamais fait de vente" },
    ];
    const q3Non = generateFreeDiagnosticQuestion("Monter une boutique en ligne", afterVentesNon);
    expect(q3Non?.question).toContain("démarrer tes premières ventes");

    const afterVentesOui = [
      ...afterNiveau,
      { questionId: "ventes", question: q2!.question, answer: "Oui, régulièrement" },
    ];
    const q3Oui = generateFreeDiagnosticQuestion("Monter une boutique en ligne", afterVentesOui);
    expect(q3Oui?.question).toContain("quelle plateforme");
    expect(q3Oui?.question).toContain("Monter une boutique en ligne");
  });

  it("retombe sur la banque générique pour un sujet qui ne correspond à aucune catégorie connue, et s'arrête (longueur variable, jamais un nombre fixe)", () => {
    let previousAnswers: { questionId: string; question: string; answer: string }[] = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < MAX_DIAGNOSTIC_QUESTIONS; i++) {
      const question = generateFreeDiagnosticQuestion("Le sujet X", previousAnswers);
      if (!question) break;
      seenIds.add(question.id);
      previousAnswers = [...previousAnswers, { questionId: question.id, question: question.question, answer: "Non, jamais" }];
    }
    // Banque générique : niveau + 4 questions = 5, nettement moins que
    // MAX_DIAGNOSTIC_QUESTIONS — jamais un nombre fixe imposé à tous les sujets.
    expect(seenIds.size).toBe(5);
    expect(generateFreeDiagnosticQuestion("Le sujet X", previousAnswers)).toBeNull();
  });

  it("n'appelle jamais Claude : purement synchrone, aucune promesse réelle en vol", () => {
    const result = generateFreeDiagnosticQuestion("Autre sujet", []);
    expect(result).not.toBeInstanceOf(Promise);
    expect(result?.question).toContain("Autre sujet");
  });
});

describe("Prompt 06.40 : generateAdaptiveDiagnosticQuestion — diagnostic réellement adaptatif (plan Pro, vrai appel Claude mocké)", () => {
  function makeMockClient(parsedOutput: unknown) {
    return {
      messages: {
        parse: vi.fn(async () => ({ stop_reason: "end_turn", parsed_output: parsedOutput })),
      },
    };
  }

  it("signale unclear:true pour un sujet jugé incompréhensible par le modèle, sans jamais renvoyer de question", async () => {
    const mockClient = makeMockClient({ unclear: true, done: false, question: null });

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "hddkd", []);

    expect(result.unclear).toBe(true);
    expect(result.question).toBeNull();
  });

  it("transmet l'historique complet des réponses précédentes au modèle (pour une vraie personnalisation)", async () => {
    let capturedUser = "";
    const mockClient = {
      messages: {
        parse: vi.fn(async (args: { messages: { content: string }[] }) => {
          capturedUser = args.messages[0].content;
          return {
            stop_reason: "end_turn",
            parsed_output: {
              unclear: false,
              done: false,
              question: { id: "q2", question: "Sur quelle plateforme ?", type: "single_choice", choices: ["A", "B"] },
            },
          };
        }),
      },
    };
    const previousAnswers = [{ questionId: "ventes", question: "As-tu déjà vendu ?", answer: "Oui, régulièrement" }];

    await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le e-commerce", previousAnswers);

    expect(capturedUser).toContain("As-tu déjà vendu ?");
    expect(capturedUser).toContain("Oui, régulièrement");
  });

  it("renvoie question:null, unclear:false quand le modèle décide done:true (nombre de questions laissé libre)", async () => {
    const mockClient = makeMockClient({ unclear: false, done: true, question: null });

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le sujet", [
      ...Array.from({ length: 6 }, (_, i) => ({ questionId: `q${i}`, question: `Question ${i}`, answer: "Oui" })),
    ]);

    expect(result.unclear).toBe(false);
    expect(result.question).toBeNull();
  });

  it("sert la première question (niveau) instantanément, sans appeler Claude", async () => {
    const mockClient = makeMockClient({ unclear: false, done: true, question: null });

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le marketing digital", []);

    expect(result.unclear).toBe(false);
    expect(result.question?.id).toBe("niveau");
    expect(mockClient.messages.parse).not.toHaveBeenCalled();
  });

  it("s'arrête au plafond de sécurité MAX_DIAGNOSTIC_QUESTIONS SANS appeler Claude au-delà (garde-fou de coût même pour le plan Pro)", async () => {
    const mockClient = makeMockClient({ unclear: false, done: false, question: { id: "trop", question: "?", type: "single_choice", choices: ["A"] } });
    const previousAnswers = Array.from({ length: MAX_DIAGNOSTIC_QUESTIONS }, (_, i) => ({
      questionId: `q${i}`,
      question: `Question ${i}`,
      answer: "une réponse",
    }));

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le sujet", previousAnswers);

    expect(result.question).toBeNull();
    expect(mockClient.messages.parse).not.toHaveBeenCalled();
  });

  it("nombre de questions libre mais encadré : au moins MIN, au plus MAX", () => {
    expect(MIN_DIAGNOSTIC_QUESTIONS).toBe(4);
    expect(MAX_DIAGNOSTIC_QUESTIONS).toBe(12);
  });

  it("demande au modèle de cerner l'objectif, le point de départ et le contexte, avec juste assez de questions", async () => {
    let capturedSystem = "";
    let capturedUser = "";
    const mockClient = {
      messages: {
        parse: vi.fn(async (args: { system: string; messages: { content: string }[] }) => {
          capturedSystem = args.system;
          capturedUser = args.messages[0].content;
          return { stop_reason: "end_turn", parsed_output: { unclear: false, done: true, question: null } };
        }),
      },
    };

    await generateAdaptiveDiagnosticQuestion(
      mockClient as never,
      "Le piano",
      Array.from({ length: 5 }, (_, i) => ({ questionId: `q${i}`, question: `Question ${i}`, answer: "Oui" })),
    );

    expect(capturedSystem).toMatch(/objectif concret/);
    expect(capturedSystem).toMatch(/point de départ/);
    expect(capturedSystem).toMatch(/contexte précis/);
    expect(capturedSystem).toMatch(/juste assez de questions/);
    expect(capturedUser).toContain(`au moins ${MIN_DIAGNOSTIC_QUESTIONS} réponses`);
  });

  it("si le modèle s'arrête avant le minimum, complète avec la banque figée (jamais un diagnostic bâclé)", async () => {
    const mockClient = makeMockClient({ unclear: false, done: true, question: null });

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le sujet X", [
      { questionId: "niveau", question: "Où en es-tu ?", answer: "Je découvre tout juste le sujet" },
    ]);

    expect(result.unclear).toBe(false);
    expect(result.question).not.toBeNull();
    expect(result.question?.id).not.toBe("niveau");
  });

  it("transforme un choix multiple sans choix utilisables en question ouverte", async () => {
    const mockClient = makeMockClient({
      unclear: false,
      done: false,
      question: { id: "objectif", question: "Quel est ton objectif précis ?", type: "single_choice", choices: ["Seul choix"] },
    });

    const result = await generateAdaptiveDiagnosticQuestion(mockClient as never, "Le sujet", [
      { questionId: "niveau", question: "Où en es-tu ?", answer: "Débutant" },
    ]);

    expect(result.question?.type).toBe("text");
    expect(result.question?.choices).toBeNull();
  });
});
