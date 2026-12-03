// Vrai handler POST /api/stripe/sync : authentification obligatoire, aucun
// appel à Stripe pour un compte déjà actif, identifiant de session validé
// avant d'être transmis. Frontières externes (Supabase, Stripe) mockées.
import { beforeEach, describe, expect, it, vi } from "vitest";

let currentUser: { id: string } | null = { id: "user-1" };
let currentTier: "free" | "pro" | "expert" = "free";
const mockSync = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: currentUser } }) } }),
}));
vi.mock("@/lib/courses/plan", () => ({ getPlanTier: async () => currentTier }));
vi.mock("@/lib/stripe/client", () => ({ createStripeClient: () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/stripe/subscription-sync", () => ({
  syncUserSubscriptionFromStripe: (...args: unknown[]) => mockSync(...args),
}));

async function call(body: unknown) {
  const { POST } = await import("@/app/api/stripe/sync/route");
  return POST(
    new Request("http://localhost/api/stripe/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  currentUser = { id: "user-1" };
  currentTier = "free";
  mockSync.mockReset();
  mockSync.mockResolvedValue({ status: "active", plan: "pro" });
});

describe("POST /api/stripe/sync", () => {
  it("refuse un visiteur non connecté (401), sans interroger Stripe", async () => {
    currentUser = null;
    const response = await call({});
    expect(response.status).toBe(401);
    expect(mockSync).not.toHaveBeenCalled();
  });

  it("compte déjà actif : répond « active » sans interroger Stripe", async () => {
    currentTier = "pro";
    const response = await call({ sessionId: "cs_live_abc12345" });
    await expect(response.json()).resolves.toEqual({ status: "active", plan: "pro" });
    expect(mockSync).not.toHaveBeenCalled();
  });

  it("transmet un identifiant de session valide et renvoie le résultat de la synchronisation", async () => {
    const response = await call({ sessionId: "cs_live_abc12345" });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "active", plan: "pro" });
    expect(mockSync).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", sessionId: "cs_live_abc12345" }));
  });

  it("ignore un identifiant de session malformé (jamais transmis à Stripe tel quel)", async () => {
    await call({ sessionId: "../../etc/passwd" });
    expect(mockSync).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", sessionId: undefined }));
  });

  it("Stripe indisponible → 502 avec « error », pour que la page réessaie", async () => {
    mockSync.mockResolvedValue({ status: "error" });
    const response = await call({});
    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ status: "error" });
  });
});
