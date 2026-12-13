// Vrais tests automatisés (Prompt 05.18.1, étendus en 06.40) : importent et
// exécutent le VRAI handler POST de route.ts. Seules les frontières
// externes (client Supabase, client Anthropic, les fonctions de
// generate.ts/plan.ts) sont mockées — aucun appel réel à Anthropic ni à
// Supabase. Vérifie en particulier que cette route n'appelle JAMAIS la
// moindre RPC de réservation de quota (`reserve_generation_slot`) : le
// diagnostic et la construction/l'ajustement du plan ne doivent jamais
// consommer une place de génération. Plan gratuit (migrations 0031/0032) :
// vérifie aussi que chaque appel d'IA passe par le plafond d'essais
// gratuits du jour, même par un appel direct à cette route (pas seulement
// via l'UI).
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Analysis, Programme, VerifiedExample } from "@/lib/courses/schemas";

const mockGenerateFreeDiagnosticQuestion = vi.fn();
const mockGenerateAdaptiveDiagnosticQuestion = vi.fn();
const mockIsTopicPlausible = vi.fn();
const mockBuildCoursePlan = vi.fn();

class FakeCourseGenerationError extends Error {}

vi.mock("@/lib/courses/generate", () => ({
  generateFreeDiagnosticQuestion: (...args: unknown[]) => mockGenerateFreeDiagnosticQuestion(...args),
  generateAdaptiveDiagnosticQuestion: (...args: unknown[]) => mockGenerateAdaptiveDiagnosticQuestion(...args),
  isTopicPlausible: (...args: unknown[]) => mockIsTopicPlausible(...args),
  buildCoursePlan: (...args: unknown[]) => mockBuildCoursePlan(...args),
  CourseGenerationError: FakeCourseGenerationError,
  MAX_DIAGNOSTIC_QUESTIONS: 12,
  MIN_DIAGNOSTIC_QUESTIONS: 4,
}));

const mockCreateAnthropicClient = vi.fn(() => ({ fakeClient: true }));
vi.mock("@/lib/anthropic/client", () => ({
  createAnthropicClient: () => mockCreateAnthropicClient(),
}));

const mockIsOnFreePlan = vi.fn();
vi.mock("@/lib/courses/plan", () => ({
  isOnFreePlan: (...args: unknown[]) => mockIsOnFreePlan(...args),
}));

// Plan gratuit (migration 0031) : essai gratuit et plafond du jour.
const mockConsumeFreeTrial = vi.fn(async () => ({ ok: true, reason: "ok" }));
const mockHasUsedFreeCourse = vi.fn(async () => false);
vi.mock("@/lib/courses/free-trial", () => ({
  consumeFreeTrial: (...args: unknown[]) => mockConsumeFreeTrial(...(args as [])),
  hasUsedFreeCourse: (...args: unknown[]) => mockHasUsedFreeCourse(...(args as [])),
  FREE_TRIAL_UNAVAILABLE: { code: "free_trial_unavailable", error: "Ta formation est prête à être créée : passe au plan Pro pour la débloquer." },
  FREE_COURSE_ALREADY_USED: { code: "free_course_used", error: "Tu as déjà utilisé ta formation gratuite." },
}));

type RpcCall = { fnName: string; args: unknown };

function makeSupabaseMock(authenticated: boolean) {
  const rpcCalls: RpcCall[] = [];
  return {
    auth: {
      getUser: vi.fn(async () =>
        authenticated ? { data: { user: { id: "user-1" } } } : { data: { user: null } },
      ),
    },
    rpc: vi.fn((fnName: string, args: unknown) => {
      rpcCalls.push({ fnName, args });
      return Promise.resolve({ data: null, error: null });
    }),
    rpcCalls,
  };
}

let currentSupabaseMock = makeSupabaseMock(true);

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => currentSupabaseMock,
}));

beforeEach(() => {
  currentSupabaseMock = makeSupabaseMock(true);
  mockGenerateFreeDiagnosticQuestion.mockReset();
  mockGenerateAdaptiveDiagnosticQuestion.mockReset();
  mockIsTopicPlausible.mockReset().mockReturnValue(true);
  mockBuildCoursePlan.mockReset();
  mockCreateAnthropicClient.mockClear();
  // Pro par défaut (comportement historique de ces tests, avant 06.40) —
  // les tests "plan gratuit" ci-dessous positionnent explicitement false.
  mockIsOnFreePlan.mockReset().mockResolvedValue(false);
});

const FAKE_ANALYSIS: Analysis = {
  title: "Formation test",
  domain: "Test",
  level: "débutant",
  angle: "pratique",
  usesRealWorldExamples: false,
  moduleCount: 2,
};

const FAKE_VERIFIED_EXAMPLES: VerifiedExample[] = [];

const FAKE_PROGRAMME: Programme = {
  introduction: "Introduction",
  objectives: ["Objectif"],
  summaryAngle: "Angle",
  modules: [
    {
      title: "Module 1",
      objective: "Objectif module 1",
      chapters: [
        { title: "Leçon 1", summary: "Résumé 1", exampleIndex: null },
        { title: "Leçon 2", summary: "Résumé 2", exampleIndex: null },
        { title: "Leçon 3", summary: "Résumé 3", exampleIndex: null },
      ],
    },
    {
      title: "Module 2",
      objective: "Objectif module 2",
      chapters: [
        { title: "Leçon 4", summary: "Résumé 4", exampleIndex: null },
        { title: "Leçon 5", summary: "Résumé 5", exampleIndex: null },
        { title: "Leçon 6", summary: "Résumé 6", exampleIndex: null },
      ],
    },
  ],
};

async function callRoute(body: unknown, origin?: string) {
  const { POST } = await import("@/app/api/courses/plan/route");
  const response = await POST(
    new Request("http://localhost/api/courses/plan", {
      method: "POST",
      headers: origin ? { origin, "Content-Type": "application/json" } : { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  const json = await response.json().catch(() => null);
  return { response, json };
}

describe("POST /api/courses/plan — vérification d'origine et d'authentification", () => {
  it("renvoie 403 pour une origine externe non autorisée, avant toute action", async () => {
    const { response } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: [] }, "https://evil.example");

    expect(response.status).toBe(403);
    expect(mockGenerateFreeDiagnosticQuestion).not.toHaveBeenCalled();
  });

  it("renvoie 401 si l'utilisateur n'est pas authentifié", async () => {
    currentSupabaseMock = makeSupabaseMock(false);

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: [] });

    expect(response.status).toBe(401);
    expect(json?.error).toBe("Non authentifié.");
    expect(mockGenerateFreeDiagnosticQuestion).not.toHaveBeenCalled();
  });
});

describe("POST /api/courses/plan — validation des entrées", () => {
  it("renvoie 400 pour un corps invalide (action inconnue)", async () => {
    const { response } = await callRoute({ action: "nope", topic: "Sujet" });

    expect(response.status).toBe(400);
  });

  it("renvoie 400 pour un sujet vide", async () => {
    const { response } = await callRoute({ action: "question", topic: "   ", previousAnswers: [] });

    expect(response.status).toBe(400);
  });

  it("renvoie 400 pour une action 'adjust' sans plan précédent fourni", async () => {
    const { response } = await callRoute({
      action: "adjust",
      topic: "Sujet",
      diagnosticAnswers: [],
      adjustmentRequest: "Plus d'exemples",
      // analysis/verifiedExamples/programme manquants.
    });

    expect(response.status).toBe(400);
  });
});

describe("POST /api/courses/plan — action 'question', plan Pro (diagnostic adaptatif, Prompt 06.40)", () => {
  it("appelle createAnthropicClient puis generateAdaptiveDiagnosticQuestion avec le sujet et l'historique, sans jamais réserver de quota", async () => {
    mockGenerateAdaptiveDiagnosticQuestion.mockResolvedValue({
      question: { id: "q2", question: "Quel est ton objectif ?", type: "single_choice", choices: ["A", "B"] },
      unclear: false,
    });
    const previousAnswers = [{ questionId: "q1", question: "Niveau ?", answer: "Débutant" }];

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers });

    expect(response.status).toBe(200);
    expect(json.question).toEqual({
      id: "q2",
      question: "Quel est ton objectif ?",
      type: "single_choice",
      choices: ["A", "B"],
    });
    expect(json.unclear).toBe(false);
    expect(mockCreateAnthropicClient).toHaveBeenCalledTimes(1);
    expect(mockGenerateAdaptiveDiagnosticQuestion).toHaveBeenCalledWith({ fakeClient: true }, "Sujet", previousAnswers);
    expect(currentSupabaseMock.rpcCalls).toHaveLength(0);
  });

  it("renvoie unclear:true, question:null quand le modèle juge le sujet incompréhensible", async () => {
    mockGenerateAdaptiveDiagnosticQuestion.mockResolvedValue({ question: null, unclear: true });

    const { response, json } = await callRoute({ action: "question", topic: "hddkd", previousAnswers: [] });

    expect(response.status).toBe(200);
    expect(json.question).toBeNull();
    expect(json.unclear).toBe(true);
  });

  it("renvoie question:null quand le diagnostic est terminé (done décidé par le modèle), sans erreur", async () => {
    mockGenerateAdaptiveDiagnosticQuestion.mockResolvedValue({ question: null, unclear: false });

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: [] });

    expect(response.status).toBe(200);
    expect(json.question).toBeNull();
    expect(json.unclear).toBe(false);
  });
});

describe("POST /api/courses/plan — action 'question', plan gratuit (diagnostic adaptatif plafonné, migration 0032)", () => {
  const STATIC_QUESTION = {
    id: "objectif",
    question: "Quel est ton objectif avec Sujet ?",
    type: "single_choice",
    choices: ["A", "B"],
  };
  const answers = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ questionId: `q${i}`, question: `Question ${i}`, answer: "Réponse" }));

  beforeEach(() => {
    mockIsOnFreePlan.mockResolvedValue(true);
    mockConsumeFreeTrial.mockReset().mockResolvedValue({ ok: true, reason: "ok" });
    mockHasUsedFreeCourse.mockReset().mockResolvedValue(false);
  });

  it("1re question (niveau) servie instantanément par la banque figée, sans IA ni essai consommé", async () => {
    mockGenerateFreeDiagnosticQuestion.mockReturnValue({ ...STATIC_QUESTION, id: "niveau" });

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: [] });

    expect(response.status).toBe(200);
    expect(json.question.id).toBe("niveau");
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
    expect(mockConsumeFreeTrial).not.toHaveBeenCalled();
  });

  it("questions suivantes : construites par l'IA à partir des réponses, après avoir consommé un essai « diagnostic »", async () => {
    mockGenerateAdaptiveDiagnosticQuestion.mockResolvedValue({
      question: { id: "objectif", question: "Pour vendre quoi, précisément ?", type: "text", choices: null },
      unclear: false,
    });
    const previousAnswers = answers(1);

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers });

    expect(response.status).toBe(200);
    expect(json.question.question).toBe("Pour vendre quoi, précisément ?");
    expect(mockConsumeFreeTrial).toHaveBeenCalledWith("user-1", "diagnostic");
    expect(mockGenerateAdaptiveDiagnosticQuestion).toHaveBeenCalledWith({ fakeClient: true }, "Sujet", previousAnswers);
    expect(mockGenerateFreeDiagnosticQuestion).not.toHaveBeenCalled();
    // Jamais de réservation de quota de génération pour le diagnostic.
    expect(currentSupabaseMock.rpcCalls).toHaveLength(0);
  });

  it("plafond « diagnostic » du jour atteint : banque figée, jamais d'appel d'IA", async () => {
    mockConsumeFreeTrial.mockResolvedValue({ ok: false, reason: "user_limit" });
    mockGenerateFreeDiagnosticQuestion.mockReturnValue(STATIC_QUESTION);

    const { json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: answers(1) });

    expect(json.question).toEqual(STATIC_QUESTION);
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
    expect(mockGenerateAdaptiveDiagnosticQuestion).not.toHaveBeenCalled();
  });

  it("plafond atteint après le minimum de réponses : le diagnostic s'arrête (question:null)", async () => {
    mockConsumeFreeTrial.mockResolvedValue({ ok: false, reason: "global_limit" });

    const { json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: answers(4) });

    expect(json.question).toBeNull();
    expect(mockGenerateFreeDiagnosticQuestion).not.toHaveBeenCalled();
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });

  it("formation gratuite déjà utilisée : banque figée, sans IA ni essai consommé", async () => {
    mockHasUsedFreeCourse.mockResolvedValue(true);
    mockGenerateFreeDiagnosticQuestion.mockReturnValue(STATIC_QUESTION);

    const { json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: answers(1) });

    expect(json.question).toEqual(STATIC_QUESTION);
    expect(mockConsumeFreeTrial).not.toHaveBeenCalled();
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });

  it("panne de l'IA en plein diagnostic : la banque figée prend le relais au lieu d'une erreur", async () => {
    mockGenerateAdaptiveDiagnosticQuestion.mockRejectedValue(new Error("panne"));
    mockGenerateFreeDiagnosticQuestion.mockReturnValue(STATIC_QUESTION);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const { response, json } = await callRoute({ action: "question", topic: "Sujet", previousAnswers: answers(2) });

    expect(response.status).toBe(200);
    expect(json.question).toEqual(STATIC_QUESTION);
    consoleError.mockRestore();
  });

  it("renvoie unclear:true, question:null si l'heuristique juge le sujet implausible (sans IA ni banque figée)", async () => {
    mockIsTopicPlausible.mockReturnValue(false);

    const { response, json } = await callRoute({ action: "question", topic: "hddkd", previousAnswers: [] });

    expect(response.status).toBe(200);
    expect(json.question).toBeNull();
    expect(json.unclear).toBe(true);
    expect(mockGenerateFreeDiagnosticQuestion).not.toHaveBeenCalled();
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });

  it("refuse (400) une réponse trop longue", async () => {
    const { response } = await callRoute({
      action: "question",
      topic: "Sujet",
      previousAnswers: [{ questionId: "q", question: "Q ?", answer: "x".repeat(501) }],
    });

    expect(response.status).toBe(400);
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });
});

describe("POST /api/courses/plan — plan gratuit, actions 'build'/'adjust' (migration 0031)", () => {
  beforeEach(() => {
    mockIsOnFreePlan.mockResolvedValue(true);
    mockConsumeFreeTrial.mockReset().mockResolvedValue({ ok: true, reason: "ok" });
    mockHasUsedFreeCourse.mockReset().mockResolvedValue(false);
  });

  it("construit le plan de la formation gratuite après avoir consommé un essai gratuit", async () => {
    mockBuildCoursePlan.mockResolvedValue({ analysis: FAKE_ANALYSIS, verifiedExamples: FAKE_VERIFIED_EXAMPLES, programme: FAKE_PROGRAMME, estimatedMinutes: 120 });

    const { response } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers: [] });

    expect(response.status).toBe(200);
    expect(mockConsumeFreeTrial).toHaveBeenCalledWith("user-1", "plan");
    expect(mockBuildCoursePlan).toHaveBeenCalledTimes(1);
  });

  it("formation gratuite déjà utilisée : 403 'free_course_used' sans appel d'IA ni essai consommé", async () => {
    mockHasUsedFreeCourse.mockResolvedValue(true);

    const { response, json } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers: [] });

    expect(response.status).toBe(403);
    expect(json?.code).toBe("free_course_used");
    expect(mockConsumeFreeTrial).not.toHaveBeenCalled();
    expect(mockBuildCoursePlan).not.toHaveBeenCalled();
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });

  it("plafond d'essais gratuits atteint : 403 'free_trial_unavailable' sans jamais appeler buildCoursePlan ni createAnthropicClient", async () => {
    mockConsumeFreeTrial.mockResolvedValue({ ok: false, reason: "global_limit" });

    const { response, json } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers: [] });

    expect(response.status).toBe(403);
    expect(json?.code).toBe("free_trial_unavailable");
    expect(mockBuildCoursePlan).not.toHaveBeenCalled();
    expect(mockCreateAnthropicClient).not.toHaveBeenCalled();
  });

  it("renvoie 403 pour 'adjust' sans jamais appeler buildCoursePlan", async () => {
    const { response, json } = await callRoute({
      action: "adjust",
      topic: "Sujet",
      diagnosticAnswers: [],
      adjustmentRequest: "Plus d'exemples",
      analysis: FAKE_ANALYSIS,
      verifiedExamples: FAKE_VERIFIED_EXAMPLES,
      programme: FAKE_PROGRAMME,
    });

    expect(response.status).toBe(403);
    expect(json?.error).toContain("plan gratuit");
    expect(mockBuildCoursePlan).not.toHaveBeenCalled();
  });
});

describe("POST /api/courses/plan — action 'build' (plan Pro)", () => {
  it("construit le plan à partir du sujet et des réponses du diagnostic, sans jamais réserver de quota", async () => {
    const fakePlan = {
      analysis: FAKE_ANALYSIS,
      verifiedExamples: FAKE_VERIFIED_EXAMPLES,
      programme: FAKE_PROGRAMME,
      estimatedMinutes: 120,
    };
    mockBuildCoursePlan.mockResolvedValue(fakePlan);
    const diagnosticAnswers = [{ questionId: "q1", question: "Niveau ?", answer: "Débutant" }];

    const { response, json } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers });

    expect(response.status).toBe(200);
    expect(json).toEqual(fakePlan);
    expect(mockBuildCoursePlan).toHaveBeenCalledWith({ fakeClient: true }, "Sujet", {
      diagnosticAnswers,
    });
    expect(currentSupabaseMock.rpcCalls).toHaveLength(0);
  });
});

describe("POST /api/courses/plan — action 'adjust' (plan Pro)", () => {
  it("transmet le plan précédent complet et la demande d'ajustement à buildCoursePlan, sans jamais réserver de quota", async () => {
    const adjustedPlan = {
      analysis: FAKE_ANALYSIS,
      verifiedExamples: FAKE_VERIFIED_EXAMPLES,
      programme: { ...FAKE_PROGRAMME, introduction: "Introduction ajustée" },
      estimatedMinutes: 130,
    };
    mockBuildCoursePlan.mockResolvedValue(adjustedPlan);

    const { response, json } = await callRoute({
      action: "adjust",
      topic: "Sujet",
      diagnosticAnswers: [],
      adjustmentRequest: "Ajoute plus d'exercices pratiques",
      analysis: FAKE_ANALYSIS,
      verifiedExamples: FAKE_VERIFIED_EXAMPLES,
      programme: FAKE_PROGRAMME,
    });

    expect(response.status).toBe(200);
    expect(json).toEqual(adjustedPlan);
    expect(mockBuildCoursePlan).toHaveBeenCalledWith({ fakeClient: true }, "Sujet", {
      diagnosticAnswers: [],
      adjustmentRequest: "Ajoute plus d'exercices pratiques",
      previousAnalysis: FAKE_ANALYSIS,
      previousVerifiedExamples: FAKE_VERIFIED_EXAMPLES,
      previousProgramme: FAKE_PROGRAMME,
    });
    expect(currentSupabaseMock.rpcCalls).toHaveLength(0);
  });
});

describe("POST /api/courses/plan — gestion des erreurs", () => {
  it("conserve le message d'une CourseGenerationError (erreur métier conçue pour être affichée) sur l'action 'build'", async () => {
    mockBuildCoursePlan.mockRejectedValue(
      new FakeCourseGenerationError("Impossible de construire un plan cohérent pour ce sujet."),
    );

    const { response, json } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers: [] });

    expect(response.status).toBe(502);
    expect(json?.error).toBe("Impossible de construire un plan cohérent pour ce sujet.");
  });

  it("ne révèle jamais le détail d'une erreur inattendue (non métier)", async () => {
    const sensitiveDetail = 'relation "public.secret_table" does not exist';
    mockBuildCoursePlan.mockRejectedValue(new Error(sensitiveDetail));
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { response, json } = await callRoute({ action: "build", topic: "Sujet", diagnosticAnswers: [] });

    expect(response.status).toBe(502);
    expect(json?.error).toBe("Une erreur est survenue. Réessaie dans un instant.");
    expect(JSON.stringify(json)).not.toContain("secret_table");
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
