// Connexion : un compte dont l'email de confirmation n'est jamais arrivé
// (limite d'envoi de Supabase) est confirmé quand le mot de passe est bon.
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword } }),
}));

const confirmAccountWithoutEmail = vi.fn();
vi.mock("@/lib/supabase/account-without-email", async () => {
  const actual = await vi.importActual<typeof import("@/lib/supabase/account-without-email")>(
    "@/lib/supabase/account-without-email",
  );
  return { ...actual, confirmAccountWithoutEmail: (...args: unknown[]) => confirmAccountWithoutEmail(...args) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

const { login } = await import("@/app/login/actions");

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const valid = { email: "eleve@test.local", password: "motdepasse1" };
const NOT_CONFIRMED = { code: "email_not_confirmed", status: 400, message: "Email not confirmed" };

beforeEach(() => {
  signInWithPassword.mockReset();
  confirmAccountWithoutEmail.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("login", () => {
  it("email jamais confirmé + bon mot de passe : le compte est confirmé et la personne connectée", async () => {
    signInWithPassword.mockResolvedValueOnce({ error: NOT_CONFIRMED }).mockResolvedValueOnce({ error: null });
    confirmAccountWithoutEmail.mockResolvedValue(true);

    await expect(login(undefined, form(valid))).rejects.toThrow(/^REDIRECT:/);
    expect(confirmAccountWithoutEmail).toHaveBeenCalledWith("eleve@test.local");
    expect(signInWithPassword).toHaveBeenCalledTimes(2);
  });

  it("confirmation impossible : message habituel", async () => {
    signInWithPassword.mockResolvedValue({ error: NOT_CONFIRMED });
    confirmAccountWithoutEmail.mockResolvedValue(false);

    const state = await login(undefined, form(valid));
    expect(state?.error).toMatch(/pas encore confirmé/);
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("mauvais mot de passe : aucune confirmation tentée", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login credentials" } });

    const state = await login(undefined, form(valid));
    expect(state?.error).toMatch(/incorrect/);
    expect(confirmAccountWithoutEmail).not.toHaveBeenCalled();
  });
});
