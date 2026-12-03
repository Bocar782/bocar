// Vrais tests de la synchronisation directe Stripe → Supabase (filet de
// sécurité au retour du paiement, indépendant du webhook). Stripe et le
// client Supabase admin sont des doublures : aucun appel réseau, aucun
// paiement réel.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { syncUserSubscriptionFromStripe } from "@/lib/stripe/subscription-sync";

const USER = "11111111-2222-3333-4444-555555555555";
const OTHER_USER = "99999999-8888-7777-6666-555555555555";

function subscription(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_new",
    customer: "cus_1",
    status: "active",
    created: 200,
    cancel_at_period_end: false,
    metadata: { supabase_user_id: USER },
    items: { data: [{ current_period_start: 1700000000, current_period_end: 1702592000, price: { id: "price_pro" } }] },
    ...overrides,
  };
}

let storedCustomerId: string | null;
let rpcCalls: { fn: string; args: Record<string, unknown> }[];
const stripeMocks = {
  sessionsRetrieve: vi.fn(),
  subscriptionsRetrieve: vi.fn(),
  subscriptionsList: vi.fn(),
  subscriptionsSearch: vi.fn(),
};

function fakeStripe() {
  return {
    checkout: { sessions: { retrieve: stripeMocks.sessionsRetrieve } },
    subscriptions: {
      retrieve: stripeMocks.subscriptionsRetrieve,
      list: stripeMocks.subscriptionsList,
      search: stripeMocks.subscriptionsSearch,
    },
  } as unknown as Stripe;
}

function fakeAdmin() {
  return {
    rpc: (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return { single: async () => ({ data: { applied: true, duplicate: false, reason: "applied" }, error: null }) };
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { stripe_customer_id: storedCustomerId }, error: null }) }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  } as unknown as SupabaseClient;
}

function run(options: { sessionId?: string; allowSearch?: boolean } = {}) {
  return syncUserSubscriptionFromStripe({ stripe: fakeStripe(), admin: fakeAdmin(), userId: USER, ...options });
}

beforeEach(() => {
  storedCustomerId = null;
  rpcCalls = [];
  for (const mock of Object.values(stripeMocks)) mock.mockReset();
  stripeMocks.subscriptionsList.mockResolvedValue({ data: [] });
  stripeMocks.subscriptionsSearch.mockResolvedValue({ data: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("syncUserSubscriptionFromStripe", () => {
  it("débloque l'accès au retour du paiement : session à son nom, abonnement actif → écrit dans Supabase", async () => {
    stripeMocks.sessionsRetrieve.mockResolvedValue({ client_reference_id: USER, status: "complete", subscription: "sub_new" });
    stripeMocks.subscriptionsRetrieve.mockResolvedValue(subscription());

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "active", plan: "pro" });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0].fn).toBe("sync_stripe_subscription");
    expect(rpcCalls[0].args).toMatchObject({
      p_user_id: USER,
      p_subscription_id: "sub_new",
      p_status: "active",
      p_event_type: "direct_sync",
    });
  });

  it("ignore une session appartenant à un autre utilisateur (jamais d'accès offert sur le paiement d'un autre)", async () => {
    stripeMocks.sessionsRetrieve.mockResolvedValue({ client_reference_id: OTHER_USER, status: "complete", subscription: "sub_other" });

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "none" });
    expect(stripeMocks.subscriptionsRetrieve).not.toHaveBeenCalled();
    expect(rpcCalls).toHaveLength(0);
  });

  it("session non réglée → « not_paid », rien n'est écrit", async () => {
    stripeMocks.sessionsRetrieve.mockResolvedValue({ client_reference_id: USER, status: "open", subscription: null });

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "not_paid" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("n'écrit jamais un abonnement dont la metadata désigne un autre utilisateur", async () => {
    stripeMocks.sessionsRetrieve.mockResolvedValue({ client_reference_id: USER, status: "complete", subscription: "sub_new" });
    stripeMocks.subscriptionsRetrieve.mockResolvedValue(subscription({ metadata: { supabase_user_id: OTHER_USER } }));

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "none" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("paiement en cours de confirmation (incomplete) → « pending », rien n'est écrit (jamais de rétrogradation)", async () => {
    stripeMocks.sessionsRetrieve.mockResolvedValue({ client_reference_id: USER, status: "complete", subscription: "sub_new" });
    stripeMocks.subscriptionsRetrieve.mockResolvedValue(subscription({ status: "incomplete" }));

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "pending" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("sans session : retrouve l'abonnement actif le plus récent du client Stripe enregistré", async () => {
    storedCustomerId = "cus_1";
    stripeMocks.subscriptionsList.mockResolvedValue({
      data: [subscription({ id: "sub_old", status: "canceled", created: 100 }), subscription({ id: "sub_new", created: 200 })],
    });
    stripeMocks.subscriptionsRetrieve.mockResolvedValue(subscription());

    await expect(run()).resolves.toEqual({ status: "active", plan: "pro" });
    expect(stripeMocks.subscriptionsList).toHaveBeenCalledWith({ customer: "cus_1", status: "all", limit: 10 });
    expect(stripeMocks.subscriptionsRetrieve).toHaveBeenCalledWith("sub_new");
    expect(rpcCalls[0].args).toMatchObject({ p_user_id: USER, p_subscription_id: "sub_new" });
  });

  it("sans session ni client enregistré, et sans recherche autorisée : aucun appel à Stripe", async () => {
    await expect(run({ allowSearch: false })).resolves.toEqual({ status: "none" });
    expect(stripeMocks.subscriptionsList).not.toHaveBeenCalled();
    expect(stripeMocks.subscriptionsSearch).not.toHaveBeenCalled();
    expect(rpcCalls).toHaveLength(0);
  });

  it("sans client enregistré : retrouve un paiement par la metadata de l'utilisateur", async () => {
    stripeMocks.subscriptionsSearch.mockResolvedValue({ data: [subscription()] });
    stripeMocks.subscriptionsRetrieve.mockResolvedValue(subscription());

    await expect(run()).resolves.toEqual({ status: "active", plan: "pro" });
    expect(stripeMocks.subscriptionsSearch).toHaveBeenCalledWith({
      query: `metadata['supabase_user_id']:'${USER}'`,
      limit: 10,
    });
  });

  it("Stripe indisponible → « error » (la page de retour réessaie), sans exception", async () => {
    stripeMocks.sessionsRetrieve.mockRejectedValue(new Error("network down"));

    await expect(run({ sessionId: "cs_live_abc12345" })).resolves.toEqual({ status: "error" });
    expect(rpcCalls).toHaveLength(0);
  });
});
