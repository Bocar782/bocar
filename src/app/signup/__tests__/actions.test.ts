// Inscription : l'erreur Supabase est traduite, l'email est conservé dans le
// formulaire, et un email déjà inscrit est signalé au lieu d'un faux succès.
import { beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

const { signup } = await import("@/app/signup/actions");

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const valid = { email: "  nouveau@test.local ", password: "motdepasse1", confirmPassword: "motdepasse1" };

beforeEach(() => {
  signUp.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("signup", () => {
  it("traduit une erreur Supabase non prévue jusqu'ici et garde l'email", async () => {
    signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" },
    });
    const state = await signup(undefined, form(valid));
    expect(state).toEqual({
      error: expect.stringMatching(/l'email de confirmation n'a pas pu partir/),
      email: "nouveau@test.local",
    });
    expect(console.error).toHaveBeenCalledWith("[auth] signup", {
      code: "over_email_send_rate_limit",
      status: 429,
      message: "email rate limit exceeded",
    });
  });

  it("signale un email déjà inscrit (Supabase renvoie un utilisateur sans identité)", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    const state = await signup(undefined, form(valid));
    expect(state?.error).toMatch(/existe déjà/);
    expect(state?.email).toBe("nouveau@test.local");
  });

  it("confirmation par email active : succès, la personne doit confirmer", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "x", identities: [{ id: "i" }] }, session: null }, error: null });
    expect(await signup(undefined, form(valid))).toEqual({ success: true });
  });

  it("confirmation désactivée : connexion directe vers le diagnostic", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "x", identities: [{ id: "i" }] }, session: { access_token: "t" } }, error: null });
    await expect(signup(undefined, form({ ...valid, sujet: "Excel" }))).rejects.toThrow(/^REDIRECT:\//);
  });

  it("garde l'email quand les mots de passe ne correspondent pas, sans appeler Supabase", async () => {
    const state = await signup(undefined, form({ ...valid, confirmPassword: "autre-chose" }));
    expect(state).toEqual({ error: "Les mots de passe ne correspondent pas.", email: "nouveau@test.local" });
    expect(signUp).not.toHaveBeenCalled();
  });
});
