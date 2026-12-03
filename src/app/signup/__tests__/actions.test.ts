// Vraie action d'inscription : un NOUVEAU compte est rattaché au lien
// d'influenceur retenu dans le cookie, sans jamais bloquer l'inscription.
// Frontières externes mockées : Supabase (auth + admin), cookies, navigation.
import { beforeEach, describe, expect, it, vi } from "vitest";

let referralCookie: string | undefined;
let adminThrows = false;
const referralUpserts: unknown[] = [];
const mockSignUp = vi.fn();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "tavyra_ref" && referralCookie ? { name, value: referralCookie } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp: mockSignUp } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (adminThrows) throw new Error("Variable d'environnement manquante : SUPABASE_SERVICE_ROLE_KEY");
    return {
      from: () => ({
        upsert: async (row: unknown) => {
          referralUpserts.push(row);
          return { error: null };
        },
      }),
    };
  },
}));

const NEW_USER = { id: "11111111-2222-3333-4444-555555555555", identities: [{ id: "identity-1" }] };

function form() {
  const data = new FormData();
  data.set("email", "nouveau@exemple.com");
  data.set("password", "motdepasse123");
  data.set("confirmPassword", "motdepasse123");
  return data;
}

async function submit() {
  const { signup } = await import("@/app/signup/actions");
  return signup(undefined, form());
}

beforeEach(() => {
  referralCookie = undefined;
  adminThrows = false;
  referralUpserts.length = 0;
  mockSignUp.mockReset();
  mockSignUp.mockResolvedValue({ data: { user: NEW_USER, session: null }, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("signup : rattachement au lien d'influenceur", () => {
  it("nouveau compte venu d'un lien : rattaché au lien (source « signup »)", async () => {
    referralCookie = "lea";
    await expect(submit()).resolves.toEqual({ success: true });
    expect(referralUpserts).toEqual([{ user_id: NEW_USER.id, code: "lea", source: "signup" }]);
  });

  it("sans cookie : aucun rattachement", async () => {
    await expect(submit()).resolves.toEqual({ success: true });
    expect(referralUpserts).toHaveLength(0);
  });

  it("email déjà inscrit (identities vide) : aucun rattachement", async () => {
    referralCookie = "lea";
    mockSignUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    await expect(submit()).resolves.toEqual({ success: true });
    expect(referralUpserts).toHaveLength(0);
  });

  it("erreur d'inscription : rien n'est rattaché", async () => {
    referralCookie = "lea";
    mockSignUp.mockResolvedValue({ data: { user: null, session: null }, error: { message: "Signup failed" } });
    const result = await submit();
    expect(result?.error).toBeTruthy();
    expect(referralUpserts).toHaveLength(0);
  });

  it("suivi en panne (clé service absente) : l'inscription réussit quand même", async () => {
    referralCookie = "lea";
    adminThrows = true;
    await expect(submit()).resolves.toEqual({ success: true });
  });
});
