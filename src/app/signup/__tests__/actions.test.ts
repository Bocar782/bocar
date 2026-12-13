// Inscription : l'erreur Supabase est traduite, l'email est conservé dans le
// formulaire, et un email déjà inscrit est signalé au lieu d'un faux succès.
import { beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.fn();
const signInWithPassword = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp, signInWithPassword } }),
}));

const createAccountWithoutEmail = vi.fn();
vi.mock("@/lib/supabase/account-without-email", async () => {
  const actual = await vi.importActual<typeof import("@/lib/supabase/account-without-email")>(
    "@/lib/supabase/account-without-email",
  );
  return { ...actual, createAccountWithoutEmail: (...args: unknown[]) => createAccountWithoutEmail(...args) };
});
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
  signInWithPassword.mockReset();
  createAccountWithoutEmail.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const RATE_LIMIT = { code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" };

describe("signup — l'email de confirmation ne peut pas partir (limite d'envoi de Supabase)", () => {
  it("crée le compte sans email, connecte la personne et l'envoie vers le diagnostic", async () => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: RATE_LIMIT });
    createAccountWithoutEmail.mockResolvedValue("ready");
    signInWithPassword.mockResolvedValue({ error: null });

    await expect(signup(undefined, form({ ...valid, sujet: "Excel" }))).rejects.toThrow(/^REDIRECT:\//);
    expect(createAccountWithoutEmail).toHaveBeenCalledWith("nouveau@test.local", "motdepasse1");
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "nouveau@test.local", password: "motdepasse1" });
    expect(console.error).toHaveBeenCalledWith("[auth] signup", RATE_LIMIT);
  });

  it("même chose quand la personne renvoie le formulaire dans la minute", async () => {
    signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 42 seconds." },
    });
    createAccountWithoutEmail.mockResolvedValue("ready");
    signInWithPassword.mockResolvedValue({ error: null });

    await expect(signup(undefined, form(valid))).rejects.toThrow(/^REDIRECT:/);
  });

  it("compte déjà confirmé pour cet email : jamais modifié, la personne est invitée à se connecter", async () => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: RATE_LIMIT });
    createAccountWithoutEmail.mockResolvedValue("already_confirmed");

    const state = await signup(undefined, form(valid));
    expect(state?.error).toMatch(/existe déjà/);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("création impossible : message neutre, plus jamais « beaucoup d'inscriptions »", async () => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: RATE_LIMIT });
    createAccountWithoutEmail.mockResolvedValue("failed");

    const state = await signup(undefined, form(valid));
    expect(state).toEqual({ error: expect.stringMatching(/n'a pas pu être créé/), email: "nouveau@test.local" });
  });

  it("compte créé mais connexion refusée : invite à se connecter", async () => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: RATE_LIMIT });
    createAccountWithoutEmail.mockResolvedValue("ready");
    signInWithPassword.mockResolvedValue({ error: { code: "unexpected_failure", message: "boom" } });

    const state = await signup(undefined, form(valid));
    expect(state?.error).toMatch(/Ton compte est créé/);
  });
});

describe("signup", () => {
  it("traduit les autres erreurs Supabase et garde l'email, sans créer de compte en secours", async () => {
    signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "weak_password", message: "Password should contain...", reasons: ["characters"] },
    });
    const state = await signup(undefined, form(valid));
    expect(state).toEqual({ error: expect.stringMatching(/trop simple/), email: "nouveau@test.local" });
    expect(createAccountWithoutEmail).not.toHaveBeenCalled();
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
