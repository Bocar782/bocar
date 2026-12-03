// Vrais tests du rattachement aux liens d'influenceurs (côté serveur). Le
// client Supabase admin est une doublure en mémoire : aucun appel réseau.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  attributeReferral,
  fetchReferralStats,
  isAdminUser,
  resolveCheckoutReferral,
} from "@/lib/referrals/server";

const USER = "11111111-2222-3333-4444-555555555555";

type Upsert = { table: string; row: Record<string, unknown>; options: unknown };

let storedReferral: string | null;
let admins: Set<string>;
let upserts: Upsert[];
let upsertError: { message: string } | null;
let selectThrows: boolean;
let rpcResult: { data: unknown; error: { message: string } | null };

function fakeAdmin() {
  return {
    from: (table: string) => ({
      upsert: async (row: Record<string, unknown>, options: unknown) => {
        upserts.push({ table, row, options });
        if (!upsertError && table === "user_referrals" && storedReferral === null) {
          storedReferral = String(row.code);
        }
        return { error: upsertError };
      },
      select: () => ({
        eq: (_column: string, value: string) => ({
          maybeSingle: async () => {
            if (selectThrows) throw new Error("relation does not exist");
            if (table === "user_referrals") {
              return { data: storedReferral ? { code: storedReferral } : null, error: null };
            }
            if (table === "admin_users") {
              return { data: admins.has(value) ? { user_id: value } : null, error: null };
            }
            return { data: null, error: null };
          },
        }),
      }),
    }),
    rpc: async () => rpcResult,
  } as unknown as SupabaseClient;
}

beforeEach(() => {
  storedReferral = null;
  admins = new Set();
  upserts = [];
  upsertError = null;
  selectThrows = false;
  rpcResult = { data: [], error: null };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("attributeReferral", () => {
  it("rattache le compte au lien (premier rattachement définitif : ON CONFLICT DO NOTHING)", async () => {
    await expect(attributeReferral(fakeAdmin(), USER, "Lea", "signup")).resolves.toBe(true);
    expect(upserts).toEqual([
      {
        table: "user_referrals",
        row: { user_id: USER, code: "lea", source: "signup" },
        options: { onConflict: "user_id", ignoreDuplicates: true },
      },
    ]);
  });

  it("n'écrit rien pour un code absent ou invalide", async () => {
    await expect(attributeReferral(fakeAdmin(), USER, null, "signup")).resolves.toBe(false);
    await expect(attributeReferral(fakeAdmin(), USER, "<x>", "signup")).resolves.toBe(false);
    expect(upserts).toHaveLength(0);
  });

  it("ne lève jamais d'exception : une erreur base renvoie false (inscription/paiement jamais bloqués)", async () => {
    upsertError = { message: "relation \"user_referrals\" does not exist" };
    await expect(attributeReferral(fakeAdmin(), USER, "lea", "checkout")).resolves.toBe(false);
  });
});

describe("resolveCheckoutReferral", () => {
  it("garde le lien déjà rattaché au compte, sans tenir compte du cookie", async () => {
    storedReferral = "tom";
    await expect(resolveCheckoutReferral(fakeAdmin(), USER, "lea")).resolves.toBe("tom");
    expect(upserts).toHaveLength(0);
  });

  it("compte sans lien : rattache le lien du cookie (source « checkout »)", async () => {
    await expect(resolveCheckoutReferral(fakeAdmin(), USER, "lea")).resolves.toBe("lea");
    expect(upserts[0].row).toEqual({ user_id: USER, code: "lea", source: "checkout" });
  });

  it("ni lien ni cookie : null, rien n'est écrit", async () => {
    await expect(resolveCheckoutReferral(fakeAdmin(), USER, null)).resolves.toBeNull();
    expect(upserts).toHaveLength(0);
  });

  it("base indisponible : renvoie quand même le code du cookie (gardé dans la metadata Stripe)", async () => {
    selectThrows = true;
    upsertError = { message: "network down" };
    await expect(resolveCheckoutReferral(fakeAdmin(), USER, "lea")).resolves.toBe("lea");
  });
});

describe("isAdminUser", () => {
  it("vrai uniquement pour un compte présent dans admin_users", async () => {
    admins.add(USER);
    await expect(isAdminUser(fakeAdmin(), USER)).resolves.toBe(true);
    await expect(isAdminUser(fakeAdmin(), "99999999-8888-7777-6666-555555555555")).resolves.toBe(false);
  });

  it("faux si la table n'existe pas encore (0028 non appliquée)", async () => {
    selectThrows = true;
    await expect(isAdminUser(fakeAdmin(), USER)).resolves.toBe(false);
  });
});

describe("fetchReferralStats", () => {
  it("convertit les lignes du RPC (nombres éventuellement renvoyés en texte)", async () => {
    rpcResult = {
      data: [
        { code: "lea", visits: 12, signups: "3", paying_pro: 1, paying_expert: 1 },
        { code: null, visits: 0, signups: 7, paying_pro: 2, paying_expert: 0 },
      ],
      error: null,
    };
    await expect(fetchReferralStats(fakeAdmin())).resolves.toEqual({
      ok: true,
      rows: [
        { code: "lea", visits: 12, signups: 3, payingPro: 1, payingExpert: 1 },
        { code: null, visits: 0, signups: 7, payingPro: 2, payingExpert: 0 },
      ],
    });
  });

  it("RPC en erreur : { ok: false }", async () => {
    rpcResult = { data: null, error: { message: "function referral_stats() does not exist" } };
    await expect(fetchReferralStats(fakeAdmin())).resolves.toEqual({ ok: false });
  });
});
