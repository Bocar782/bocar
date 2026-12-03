// Changement de formule Pro ⇄ Expert (vraie route, Stripe/Supabase mockés).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let expertPrice: string | null = "price_expert";
vi.mock("@/lib/stripe/env", () => ({
  getStripePriceId: () => "price_pro",
  getStripeExpertPriceId: () => expertPrice,
}));

let subscriptionRow: { stripe_subscription_id: string | null; status: string } | null = null;
const planUpdates: unknown[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: subscriptionRow }) }) }),
      update: (row: unknown) => {
        planUpdates.push(row);
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) } }),
}));

const sub = (price: string, extra: Record<string, unknown> = {}) => ({
  id: "sub_1",
  metadata: { supabase_user_id: "user-1" },
  items: { data: [{ id: "si_1", price: { id: price } }] },
  pending_update: null,
  ...extra,
});
const retrieve = vi.fn();
const update = vi.fn();
vi.mock("@/lib/stripe/client", () => ({
  createStripeClient: () => ({ subscriptions: { retrieve: (...a: unknown[]) => retrieve(...a), update: (...a: unknown[]) => update(...a) } }),
}));

async function call(plan: string) {
  const { POST } = await import("@/app/api/stripe/change-plan/route");
  return POST(new Request("http://localhost/api/stripe/change-plan", { method: "POST", body: JSON.stringify({ plan }) }));
}

beforeEach(() => {
  expertPrice = "price_expert";
  subscriptionRow = { stripe_subscription_id: "sub_1", status: "active" };
  planUpdates.length = 0;
  retrieve.mockReset();
  update.mockReset();
});

describe("POST /api/stripe/change-plan", () => {
  it("refuse sans abonnement actif (jamais de second abonnement créé ici)", async () => {
    subscriptionRow = null;
    const res = await call("expert");
    expect(res.status).toBe(409);
    expect(update).not.toHaveBeenCalled();
  });

  it("Pro → Expert : remplace le prix, facture le prorata, n'applique que si le paiement réussit", async () => {
    retrieve.mockResolvedValue(sub("price_pro"));
    update.mockResolvedValue(sub("price_expert"));
    const res = await call("expert");
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", price: "price_expert" }],
      proration_behavior: "always_invoice",
      payment_behavior: "pending_if_incomplete",
    });
    expect(planUpdates).toEqual([{ plan: "expert" }]);
  });

  it("paiement non confirmé (mise à jour en attente) : reste Pro et renvoie 402", async () => {
    retrieve.mockResolvedValue(sub("price_pro"));
    update.mockResolvedValue(sub("price_pro", { pending_update: { expires_at: 1 } }));
    const res = await call("expert");
    expect(res.status).toBe(402);
    expect(planUpdates).toEqual([{ plan: "pro" }]);
  });

  it("Expert → Pro : prorata crédité", async () => {
    retrieve.mockResolvedValue(sub("price_expert"));
    update.mockResolvedValue(sub("price_pro"));
    const res = await call("pro");
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][1]).toEqual({ items: [{ id: "si_1", price: "price_pro" }], proration_behavior: "create_prorations" });
  });

  it("refuse un abonnement appartenant à un autre utilisateur", async () => {
    retrieve.mockResolvedValue({ ...sub("price_pro"), metadata: { supabase_user_id: "someone-else" } });
    const res = await call("expert");
    expect(res.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
  });

  it("503 si le prix Expert n'est pas configuré", async () => {
    expertPrice = null;
    const res = await call("expert");
    expect(res.status).toBe(503);
  });
});
