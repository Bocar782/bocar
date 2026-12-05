// Plan Expert — vérifications serveur (vraies routes, dépendances mockées :
// aucun appel réel à Supabase, Stripe ni Anthropic).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let tier: "free" | "pro" | "expert" = "expert";
let quota: { ok: boolean; reason: string; used_count: number; limit_count: number } | null = {
  ok: true,
  reason: "ok",
  used_count: 1,
  limit_count: 10,
};
const rpcCalls: string[] = [];
const tables: Record<string, Record<string, unknown> | null> = {};
const inserts: { table: string; row: unknown }[] = [];
const updates: { table: string; row: Record<string, unknown> }[] = [];

vi.mock("@/lib/courses/plan", () => ({ getPlanTier: async () => tier }));

function query(table: string) {
  const q = {
    select: () => q,
    eq: () => q,
    is: () => q,
    maybeSingle: async () => ({ data: tables[table] ?? null }),
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1", email: "u@test.local" } } }) },
    from: (table: string) => query(table),
    rpc: (fn: string, args: { p_feature: string }) => {
      rpcCalls.push(`${fn}:${args.p_feature}`);
      return { single: async () => ({ data: quota, error: quota ? null : { message: "down" } }) };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      insert: (row: unknown) => {
        inserts.push({ table, row });
        const data = { id: "new-id", created_at: "2026-12-03T00:00:00Z", ...(Array.isArray(row) ? {} : (row as object)) };
        return { select: () => ({ single: async () => ({ data, error: null }) }) };
      },
      update: (row: Record<string, unknown>) => {
        updates.push({ table, row });
        const chain = {
          eq: () => chain,
          is: () => chain,
          select: () => ({
            single: async () => ({ data: { ...(tables[table] ?? {}), ...row }, error: null }),
            maybeSingle: async () => ({ data: { id: "x" }, error: null }),
          }),
        };
        return chain;
      },
    }),
  }),
}));

const askStructured = vi.fn();
vi.mock("@/lib/expert/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/expert/server")>();
  return { ...actual, askStructured: (...args: unknown[]) => askStructured(...args), askText: async () => "Réponse" };
});

function post(url: string, body: unknown) {
  return new Request(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  tier = "expert";
  quota = { ok: true, reason: "ok", used_count: 1, limit_count: 10 };
  rpcCalls.length = 0;
  inserts.length = 0;
  updates.length = 0;
  askStructured.mockReset();
  for (const k of Object.keys(tables)) delete tables[k];
});

describe("Permissions Expert (côté serveur)", () => {
  it("refuse un utilisateur Pro (403) sans consommer de quota ni appeler l'IA", async () => {
    tier = "pro";
    const { POST } = await import("@/app/api/expert/goals/route");
    const res = await POST(post("/api/expert/goals", { title: "Vendre en ligne", currentLevel: "débutant" }));
    expect(res.status).toBe(403);
    expect(rpcCalls).toEqual([]);
    expect(askStructured).not.toHaveBeenCalled();
  });

  it("refuse un utilisateur gratuit (403) sur le mentor", async () => {
    tier = "free";
    const { POST } = await import("@/app/api/expert/mentor/message/route");
    const res = await POST(post("/api/expert/mentor/message", { message: "Bonjour" }));
    expect(res.status).toBe(403);
  });

  it("renvoie 429 quand le quota est atteint, sans appel IA", async () => {
    quota = { ok: false, reason: "quota_exceeded", used_count: 6, limit_count: 6 };
    const { POST } = await import("@/app/api/expert/missions/route");
    const res = await POST(post("/api/expert/missions", { skill: "E-commerce" }));
    expect(res.status).toBe(429);
    expect(rpcCalls).toEqual(["consume_expert_quota:mission_generate"]);
    expect(askStructured).not.toHaveBeenCalled();
  });

  it("assistant vocal retiré : un ancien envoi « voice » est traité comme un message texte du mentor", async () => {
    const { POST } = await import("@/app/api/expert/mentor/message/route");
    quota = { ok: false, reason: "quota_exceeded", used_count: 300, limit_count: 300 };
    const res = await POST(post("/api/expert/mentor/message", { message: "Salut", channel: "voice" }));
    expect(res.status).toBe(429);
    expect(rpcCalls).toEqual(["consume_expert_quota:mentor_message"]);
  });
});

describe("Missions : la validation est décidée par le serveur", () => {
  const mission = {
    id: "m1",
    user_id: "user-1",
    skill: "E-commerce",
    title: "Ma boutique",
    objective: "Lancer",
    status: "in_progress",
    created_at: "2026-12-01",
    completed_at: null,
    steps: [
      { title: "Produit", brief: "b", objectives: ["o"], deliverable: "d", criteria: ["c"], isFinal: false, status: "available", bestScore: null },
      { title: "Final", brief: "b", objectives: ["o"], deliverable: "d", criteria: ["c"], isFinal: true, status: "locked", bestScore: null },
    ],
  };
  const submit = async (stepIndex: number) => {
    const { POST } = await import("@/app/api/expert/missions/[id]/submit/route");
    return POST(post("/api/expert/missions/m1/submit", { stepIndex, content: "x".repeat(60) }), {
      params: Promise.resolve({ id: "m1" }),
    } as never);
  };

  it("refuse de soumettre une mission encore verrouillée", async () => {
    tables.missions = mission;
    const res = await submit(1);
    expect(res.status).toBe(409);
    expect(askStructured).not.toHaveBeenCalled();
  });

  it("ne valide pas une étape si l'IA juge que les exigences ne sont pas remplies, même avec une bonne note", async () => {
    tables.missions = mission;
    askStructured.mockResolvedValue({ score: 85, meets_requirements: false, verdict: "v", strengths: [], issues: ["hors sujet"], corrections: "c", recommendations: [] });
    const res = await submit(0);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.submission.validated).toBe(false);
    expect(body.mission.steps[1].status).toBe("locked");
  });

  it("valide et débloque l'étape suivante si note ≥ 70 et exigences remplies", async () => {
    tables.missions = mission;
    askStructured.mockResolvedValue({ score: 82, meets_requirements: true, verdict: "v", strengths: ["s"], issues: [], corrections: "c", recommendations: [] });
    const res = await submit(0);
    const body = await res.json();
    expect(body.submission.validated).toBe(true);
    expect(body.mission.steps[0].status).toBe("validated");
    expect(body.mission.steps[1].status).toBe("available");
  });
});

describe("Examens : correction côté serveur, soumission unique", () => {
  const exam = {
    id: "e1",
    user_id: "user-1",
    title: "Marketing",
    difficulty: "intermediaire",
    submitted_at: null,
    questions: {
      mcq: [
        { question: "q1", choices: ["a", "b", "c", "d"], answerIndex: 1, explanation: "" },
        { question: "q2", choices: ["a", "b", "c", "d"], answerIndex: 2, explanation: "" },
      ],
      open: [],
    },
  };
  const submit = async (mcq: number[]) => {
    const { POST } = await import("@/app/api/expert/exams/[id]/submit/route");
    return POST(post("/api/expert/exams/e1/submit", { mcq, open: [] }), { params: Promise.resolve({ id: "e1" }) } as never);
  };

  it("note les QCM avec les réponses stockées côté serveur et délivre un certificat à 100 %", async () => {
    tables.exams = exam;
    const res = await submit([1, 2]);
    const body = await res.json();
    expect(body.score).toBe(2);
    expect(body.percent).toBe(100);
    expect(body.passed).toBe(true);
    expect(inserts.some((i) => i.table === "certificates")).toBe(true);
  });

  it("pas de certificat sous 70 %", async () => {
    tables.exams = exam;
    const res = await submit([0, 2]);
    const body = await res.json();
    expect(body.percent).toBe(50);
    expect(body.passed).toBe(false);
    expect(inserts.some((i) => i.table === "certificates")).toBe(false);
  });

  it("refuse une deuxième soumission", async () => {
    tables.exams = { ...exam, submitted_at: "2026-12-02" };
    const res = await submit([1, 2]);
    expect(res.status).toBe(409);
  });
});
