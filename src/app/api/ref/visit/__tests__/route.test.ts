// Vrai handler POST /api/ref/visit : visite comptée une fois par visiteur,
// lien et jour ; entrée validée ; origine étrangère refusée ; jamais
// d'erreur serveur renvoyée. Client Supabase admin mocké (frontière).
import { beforeEach, describe, expect, it, vi } from "vitest";

const upserts: { table: string; row: unknown; options: unknown }[] = [];
let upsertError: { message: string } | null = null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      upsert: async (row: unknown, options: unknown) => {
        upserts.push({ table, row, options });
        return { error: upsertError };
      },
    }),
  }),
}));

const VISITOR = "8f14e45f-ceea-467a-9575-4f1d2b4c5a6e";

async function call(body: unknown, origin?: string) {
  const { POST } = await import("@/app/api/ref/visit/route");
  return POST(
    new Request("http://localhost/api/ref/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(origin ? { origin } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  upserts.length = 0;
  upsertError = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/ref/visit", () => {
  it("enregistre la visite (code en minuscules, doublon du jour ignoré par la base)", async () => {
    const response = await call({ code: "Lea", visitorId: VISITOR });
    expect(response.status).toBe(204);
    expect(upserts).toEqual([
      {
        table: "referral_visits",
        row: { code: "lea", visitor_id: VISITOR },
        options: { onConflict: "code,visitor_id,visit_date", ignoreDuplicates: true },
      },
    ]);
  });

  it("refuse un code ou un identifiant de visiteur invalide (400), sans rien écrire", async () => {
    expect((await call({ code: "<script>", visitorId: VISITOR })).status).toBe(400);
    expect((await call({ code: "lea", visitorId: "pas-un-uuid" })).status).toBe(400);
    expect((await call("pas du json")).status).toBe(400);
    expect(upserts).toHaveLength(0);
  });

  it("refuse une origine étrangère (403)", async () => {
    const response = await call({ code: "lea", visitorId: VISITOR }, "https://evil.example");
    expect(response.status).toBe(403);
    expect(upserts).toHaveLength(0);
  });

  it("base indisponible : répond quand même 204 (simple statistique, jamais bloquant)", async () => {
    upsertError = { message: "relation \"referral_visits\" does not exist" };
    const response = await call({ code: "lea", visitorId: VISITOR });
    expect(response.status).toBe(204);
  });
});
