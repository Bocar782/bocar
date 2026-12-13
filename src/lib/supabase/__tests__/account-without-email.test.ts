// Inscription / connexion sans email de confirmation (limite d'envoi de Supabase).
import { beforeEach, describe, expect, it, vi } from "vitest";

const createUser = vi.fn();
const updateUserById = vi.fn();
const listUsers = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { admin: { createUser, updateUserById, listUsers } } }),
}));
vi.mock("@/lib/supabase/env", () => ({
  getSupabaseUrl: () => "https://projet.supabase.co",
  getSupabaseSecretKey: () => "sb_secret_test",
}));

const {
  confirmAccountWithoutEmail,
  createAccountWithoutEmail,
  isConfirmationEmailFailure,
  isEmailNotConfirmed,
} = await import("@/lib/supabase/account-without-email");

const fetchMock = vi.fn();
beforeEach(() => {
  createUser.mockReset();
  updateUserById.mockReset();
  listUsers.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const usersResponse = (users: unknown[]) =>
  new Response(JSON.stringify({ users }), { status: 200, headers: { "Content-Type": "application/json" } });

describe("détection des erreurs", () => {
  it("reconnaît les échecs d'envoi de l'email de confirmation", () => {
    expect(isConfirmationEmailFailure({ code: "over_email_send_rate_limit", message: "email rate limit exceeded" })).toBe(true);
    expect(isConfirmationEmailFailure({ message: "Email rate limit exceeded" })).toBe(true);
    expect(isConfirmationEmailFailure({ message: "Error sending confirmation email" })).toBe(true);
    expect(isConfirmationEmailFailure({ code: "email_address_not_authorized" })).toBe(true);
    expect(isConfirmationEmailFailure({ code: "weak_password", message: "Password should be..." })).toBe(false);
    expect(isConfirmationEmailFailure({ code: "over_request_rate_limit", message: "Request rate limit reached" })).toBe(false);
  });

  it("reconnaît un email non confirmé", () => {
    expect(isEmailNotConfirmed({ code: "email_not_confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ message: "Email not confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ code: "invalid_credentials" })).toBe(false);
  });
});

describe("createAccountWithoutEmail", () => {
  it("crée le compte déjà confirmé, sans email", async () => {
    createUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    await expect(createAccountWithoutEmail("a@test.local", "motdepasse1")).resolves.toBe("ready");
    expect(createUser).toHaveBeenCalledWith({ email: "a@test.local", password: "motdepasse1", email_confirm: true });
  });

  it("compte existant jamais confirmé : confirmé avec le mot de passe choisi", async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists", message: "already registered" } });
    fetchMock.mockResolvedValue(usersResponse([{ id: "u9", email: "A@test.local", email_confirmed_at: null }]));
    updateUserById.mockResolvedValue({ data: {}, error: null });

    await expect(createAccountWithoutEmail("a@test.local", "nouveau-mdp")).resolves.toBe("ready");
    expect(updateUserById).toHaveBeenCalledWith("u9", { password: "nouveau-mdp", email_confirm: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("filter=a%40test.local");
    expect(init.headers).toEqual({ apikey: "sb_secret_test" });
  });

  it("compte existant déjà confirmé : jamais modifié", async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists", message: "already registered" } });
    fetchMock.mockResolvedValue(usersResponse([{ id: "u9", email: "a@test.local", email_confirmed_at: "2026-12-01T00:00:00Z" }]));

    await expect(createAccountWithoutEmail("a@test.local", "x")).resolves.toBe("already_confirmed");
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("recherche directe indisponible : retrouve le compte page par page", async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists", message: "already registered" } });
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    listUsers.mockResolvedValue({ data: { users: [{ id: "u3", email: "a@test.local", email_confirmed_at: null }] }, error: null });
    updateUserById.mockResolvedValue({ data: {}, error: null });

    await expect(createAccountWithoutEmail("a@test.local", "x")).resolves.toBe("ready");
    expect(listUsers).toHaveBeenCalledWith({ page: 1, perPage: 1000 });
  });

  it("autre erreur à la création : échec propre, jamais d'exception", async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "unexpected_failure", message: "boom" } });
    await expect(createAccountWithoutEmail("a@test.local", "x")).resolves.toBe("failed");
  });
});

describe("confirmAccountWithoutEmail", () => {
  it("confirme un compte jamais confirmé", async () => {
    fetchMock.mockResolvedValue(usersResponse([{ id: "u5", email: "a@test.local", email_confirmed_at: null }]));
    updateUserById.mockResolvedValue({ data: {}, error: null });
    await expect(confirmAccountWithoutEmail("a@test.local")).resolves.toBe(true);
    expect(updateUserById).toHaveBeenCalledWith("u5", { email_confirm: true });
  });

  it("ne touche pas à un compte introuvable", async () => {
    fetchMock.mockResolvedValue(usersResponse([{ id: "u5", email: "autre@test.local", email_confirmed_at: null }]));
    listUsers.mockResolvedValue({ data: { users: [] }, error: null });
    await expect(confirmAccountWithoutEmail("a@test.local")).resolves.toBe(false);
    expect(updateUserById).not.toHaveBeenCalled();
  });
});
