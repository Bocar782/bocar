// Vrais tests automatisés (Prompt 05.17.3, correction de la faille de
// double abonnement de l'audit 05.17) : importent et exécutent le VRAI
// handler POST de route.ts, y compris le VRAI `checkRequestOrigin`. Seules
// les frontières externes (Supabase, Stripe) sont mockées — aucun appel
// réel à Stripe. Le RPC `reserve_checkout_session` lui-même
// (0022_stripe_reliability.sql) est vérifié séparément par de vrais tests
// PostgreSQL (voir le rapport final), y compris sa protection de
// concurrence réelle (verrou avisoire) — ce fichier prouve uniquement que
// route.ts l'appelle correctement et respecte son résultat.
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockStripeCustomersCreate = vi.fn();
const mockStripeCheckoutSessionsCreate = vi.fn();
// Prompt 06.29 : deux mocks distincts pour deux usages réellement distincts
// de `stripe.checkout.sessions.list` dans route.ts — `tryResumeOpenSession`
// (status: "open", limit: 1, appelé à CHAQUE "checkout_in_progress", avant
// tout contrôle d'âge) et la pagination de `tryRecoverAbandonedLock`
// (jamais de `status`, appelée seulement après le contrôle d'âge). Un seul
// mock partagé ferait consommer par le premier les valeurs
// `mockResolvedValueOnce` prévues pour la seconde dans les tests déjà
// existants — le routage ci-dessous (sur la présence de `status`) reproduit
// exactement la distinction réelle du code.
const mockStripeResumeSessionsList = vi.fn();
const mockStripeCheckoutSessionsList = vi.fn();
const mockStripeSubscriptionsList = vi.fn();
vi.mock("@/lib/stripe/client", () => ({
  createStripeClient: () => ({
    customers: { create: (...args: unknown[]) => mockStripeCustomersCreate(...args) },
    checkout: {
      sessions: {
        create: (...args: unknown[]) => mockStripeCheckoutSessionsCreate(...args),
        list: (...args: unknown[]) => {
          const params = args[0] as { status?: string } | undefined;
          return params?.status === "open"
            ? mockStripeResumeSessionsList(...args)
            : mockStripeCheckoutSessionsList(...args);
        },
      },
    },
    subscriptions: { list: (...args: unknown[]) => mockStripeSubscriptionsList(...args) },
  }),
}));

vi.mock("@/lib/stripe/env", () => ({
  getStripePriceId: () => "price_test_123",
  getStripeExpertPriceId: () => mockExpertPriceId,
}));

// Plan Expert : prix Expert configuré ou non, selon le test.
let mockExpertPriceId: string | null = null;

type ReservationResult = { ok: boolean; reason: string; existing_customer_id: string | null };
type ReleaseResult = { released: boolean; reason: string };

let reservationResult: ReservationResult = { ok: true, reason: "ok", existing_customer_id: null };
let reservationError: Error | null = null;
// Prompt 06.19 : résultat de la RETENTATIVE de réservation après une
// libération de verrou abandonné réussie — par défaut identique au premier
// résultat (comportement inchangé pour tous les tests qui ne configurent
// pas explicitement de scénario de récupération).
let retryReservationResult: ReservationResult | null = null;

// Valeur renvoyée par la lecture directe de `pending_checkout_at` (hors
// RPC) que fait `tryRecoverAbandonedLock` avant toute vérification Stripe.
// `null` par défaut : aucun verrou à vérifier, donc aucune tentative de
// récupération ne se déclenche — préserve le comportement des tests
// existants qui ne configurent pas ce scénario.
let currentPendingCheckoutAt: string | null = null;
let pendingCheckoutAtReadError: Error | null = null;

let releaseResult: ReleaseResult = { released: false, reason: "no_pending_checkout" };
let releaseError: Error | null = null;

// Prompt 06.32 : séquence des valeurs renvoyées par les lectures successives
// de `stripe_customer_id` que fait `waitForPersistedCustomerId` (une entrée
// par appel ; `undefined` au-delà de la fin du tableau se traduit par
// `null`, c'est-à-dire "toujours pas persisté"). Vide par défaut : premier
// appel renvoie déjà `null`, comportement inchangé pour tous les tests
// existants qui ne configurent pas ce scénario.
let customerIdPollSequence: (string | null)[] = [];
let customerIdPollCallCount = 0;

const rpcCalls: { fnName: string; args: unknown }[] = [];
const mockReserveRpc = vi.fn();
const mockReleaseRpc = vi.fn();

const mockUpdate = vi.fn(() => ({
  eq: () => ({
    select: async () => ({ data: [{ user_id: "user-1" }], error: null }),
    then: (resolve: (value: { data: null; error: null }) => void) =>
      resolve({ data: null, error: null }),
  }),
}));
// Prompt 06.32 : route selon la colonne demandée — `tryRecoverAbandonedLock`
// lit `pending_checkout_at`, `waitForPersistedCustomerId` lit
// `stripe_customer_id`. Un seul mock partagé (comme avant 06.32) ferait
// répondre la mauvaise valeur à l'un des deux appelants.
const mockSelect = vi.fn((columns: string) => ({
  eq: () => ({
    maybeSingle: async () => {
      if (columns === "stripe_customer_id") {
        const value = customerIdPollSequence[customerIdPollCallCount] ?? null;
        customerIdPollCallCount += 1;
        return { data: { stripe_customer_id: value }, error: null };
      }
      return {
        data: pendingCheckoutAtReadError ? null : { pending_checkout_at: currentPendingCheckoutAt },
        error: pendingCheckoutAtReadError,
      };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: (fnName: string, args: unknown) => {
      rpcCalls.push({ fnName, args });
      if (fnName === "release_abandoned_checkout_lock") {
        mockReleaseRpc(fnName, args);
        return { single: async () => ({ data: releaseError ? null : releaseResult, error: releaseError }) };
      }
      mockReserveRpc(fnName, args);
      const result = retryReservationResult && mockReserveRpc.mock.calls.length > 1
        ? retryReservationResult
        : reservationResult;
      return {
        single: async () => ({ data: reservationError ? null : result, error: reservationError }),
      };
    },
    // Liens d'influenceurs (0028) : table user_referrals simulée à part, pour
    // ne jamais perturber les compteurs des lectures existantes ci-dessus.
    from: (table: string) =>
      table === "user_referrals"
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: storedReferral ? { code: storedReferral } : null, error: null }),
              }),
            }),
            upsert: async (row: { code: string }) => {
              referralUpserts.push(row);
              if (storedReferral === null) storedReferral = row.code;
              return { error: null };
            },
          }
        : { update: mockUpdate, select: mockSelect },
  }),
}));

let storedReferral: string | null = null;
const referralUpserts: unknown[] = [];

let currentUser: { id: string; email: string } | null = { id: "user-1", email: "user@test.local" };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: currentUser } }) },
  }),
}));

function callRoute(origin?: string) {
  return import("@/app/api/stripe/checkout/route").then(({ POST }) =>
    POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: origin ? { origin } : undefined,
      }),
    ),
  );
}

beforeEach(() => {
  vi.resetModules();
  currentUser = { id: "user-1", email: "user@test.local" };
  reservationResult = { ok: true, reason: "ok", existing_customer_id: null };
  reservationError = null;
  retryReservationResult = null;
  currentPendingCheckoutAt = null;
  pendingCheckoutAtReadError = null;
  customerIdPollSequence = [];
  customerIdPollCallCount = 0;
  storedReferral = null;
  referralUpserts.length = 0;
  releaseResult = { released: false, reason: "no_pending_checkout" };
  releaseError = null;
  mockReserveRpc.mockClear();
  mockReleaseRpc.mockClear();
  mockSelect.mockClear();
  rpcCalls.length = 0;
  mockUpdate.mockClear();
  mockStripeCustomersCreate.mockReset();
  mockStripeCustomersCreate.mockResolvedValue({ id: "cus_new_123" });
  mockStripeCheckoutSessionsCreate.mockReset();
  mockStripeCheckoutSessionsCreate.mockResolvedValue({ id: "cs_test_abc", client_secret: "cs_test_abc_secret" });
  mockStripeCheckoutSessionsList.mockReset();
  mockStripeCheckoutSessionsList.mockResolvedValue({ data: [], has_more: false });
  // Par défaut : aucune session "open" trouvée — préserve le comportement
  // de tous les tests déjà existants, qui ne configurent pas ce scénario
  // (ils continuent de retomber sur tryRecoverAbandonedLock / 409 comme
  // avant 06.29).
  mockStripeResumeSessionsList.mockReset();
  mockStripeResumeSessionsList.mockResolvedValue({ data: [], has_more: false });
  mockStripeSubscriptionsList.mockReset();
  mockStripeSubscriptionsList.mockResolvedValue({ data: [], has_more: false });
});

describe("POST /api/stripe/checkout (vrai route.ts + vraie vérification d'origine)", () => {
  it("renvoie 403 pour une origine externe non autorisée, sans jamais appeler Stripe ni réserver de session", async () => {
    const response = await callRoute("https://evil.example");

    expect(response.status).toBe(403);
    expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    expect(mockReserveRpc).not.toHaveBeenCalled();
  });

  it("laisse passer une requête sans en-tête Origin (pas de blocage injustifié)", async () => {
    const response = await callRoute(undefined);

    expect(response.status).toBe(200);
    expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
  });

  it("06.28 : laisse passer l'origine légitime configurée (NEXT_PUBLIC_SITE_URL de test) et renvoie le client_secret en JSON — plus de redirection HTTP", async () => {
    const response = await callRoute("http://localhost:3000");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ clientSecret: "cs_test_abc_secret", sessionId: "cs_test_abc" });
    expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    const [[sessionArgs]] = mockStripeCheckoutSessionsCreate.mock.calls;
    expect(sessionArgs.ui_mode).toBe("embedded_page");
    expect(sessionArgs.return_url).toBe("http://localhost:3000/checkout/retour?session_id={CHECKOUT_SESSION_ID}");
    expect(sessionArgs.redirect_on_completion).toBe("if_required");
    expect(sessionArgs.success_url).toBeUndefined();
    expect(sessionArgs.cancel_url).toBeUndefined();
  });

  it("renvoie 401 si non authentifié (non-régression, inchangé par la vérification d'origine)", async () => {
    currentUser = null;

    const response = await callRoute("http://localhost:3000");

    expect(response.status).toBe(401);
    expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("réutilise le customer Stripe existant renvoyé par la réservation plutôt que d'en créer un nouveau (non-régression)", async () => {
    reservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };

    await callRoute("http://localhost:3000");

    expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
    const [[sessionArgs]] = mockStripeCheckoutSessionsCreate.mock.calls;
    expect(sessionArgs.customer).toBe("cus_existing_456");
  });

  describe("correction 05.17.3 : empêche les doubles abonnements", () => {
    it("appelle reserve_checkout_session AVANT tout appel à Stripe, avec l'id du vrai utilisateur connecté", async () => {
      await callRoute("http://localhost:3000");

      expect(mockReserveRpc).toHaveBeenCalledWith("reserve_checkout_session", { p_user_id: "user-1" });
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("refuse (409) un utilisateur déjà Pro, sans jamais appeler Stripe", async () => {
      reservationResult = { ok: false, reason: "already_pro", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(409);
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    });

    it("06.33 : une deuxième requête Checkout concurrente obtient quand même l'accès (nouvelle session créée), par choix explicite et répété de l'utilisateur — l'ancienne protection anti-double-abonnement par refus est volontairement retirée", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: null };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("renvoie 503 sans jamais appeler Stripe si la réservation échoue techniquement (jamais de fallback silencieux)", async () => {
      reservationError = new Error("RPC indisponible");

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(503);
      expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    });

    it("06.27 : ne crée JAMAIS un customer Stripe séparément pour un nouveau compte — laisse Checkout le créer en un seul appel (via customer_email), puis persiste l'id lu sur la session", async () => {
      reservationResult = { ok: true, reason: "ok", existing_customer_id: null };
      mockStripeCheckoutSessionsCreate.mockResolvedValueOnce({
        id: "cs_test_abc",
        client_secret: "cs_test_abc_secret",
        customer: "cus_new_123",
      });

      await callRoute("http://localhost:3000");

      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
      const [[sessionArgs]] = mockStripeCheckoutSessionsCreate.mock.calls;
      expect(sessionArgs.customer).toBeUndefined();
      expect(sessionArgs.customer_email).toBe("user@test.local");
      expect(mockUpdate).toHaveBeenCalledWith({ stripe_customer_id: "cus_new_123" });
    });
  });

  describe("correctif 06.17 : se rétablit si le customer Stripe persisté est orphelin", () => {
    it("retente une fois (via customer_email, sans appel séparé à customers.create, 06.27) si checkout.sessions.create() échoue avec 'No such customer'", async () => {
      reservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_orphan_old" };
      mockStripeCheckoutSessionsCreate.mockReset();
      mockStripeCheckoutSessionsCreate
        .mockRejectedValueOnce(
          Object.assign(new Error("No such customer: 'cus_orphan_old'"), {
            type: "StripeInvalidRequestError",
            code: "resource_missing",
            param: "customer",
          }),
        )
        .mockResolvedValueOnce({
          id: "cs_test_retry",
          client_secret: "cs_test_retry_secret",
          customer: "cus_fresh_new",
        });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ clientSecret: "cs_test_retry_secret", sessionId: "cs_test_retry" });
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledWith({ stripe_customer_id: "cus_fresh_new" });
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(2);
      const [[retryArgs]] = mockStripeCheckoutSessionsCreate.mock.calls.slice(1);
      expect(retryArgs.customer).toBeUndefined();
      expect(retryArgs.customer_email).toBe("user@test.local");
    });

    it("ne masque pas une autre erreur Stripe sous prétexte de 'customer' manquant", async () => {
      reservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };
      mockStripeCheckoutSessionsCreate.mockReset();
      mockStripeCheckoutSessionsCreate.mockRejectedValueOnce(
        Object.assign(new Error("No such price"), {
          type: "StripeInvalidRequestError",
          code: "resource_missing",
          param: "price",
        }),
      );

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(502);
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });
  });

  describe("correctif 06.15 : ne laisse jamais le verrou bloqué après un échec Stripe", () => {
    it("relâche le verrou et renvoie 502 si stripe.checkout.sessions.create() échoue", async () => {
      reservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };
      mockStripeCheckoutSessionsCreate.mockRejectedValueOnce(
        Object.assign(new Error("No such price"), { type: "StripeInvalidRequestError", code: "resource_missing" }),
      );

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(502);
      expect(mockUpdate).toHaveBeenCalledWith({ pending_checkout_at: null });
    });

    it("06.27 : relâche le verrou et renvoie 502 si checkout.sessions.create() échoue pour un nouveau compte (plus d'appel customers.create() séparé)", async () => {
      reservationResult = { ok: true, reason: "ok", existing_customer_id: null };
      mockStripeCheckoutSessionsCreate.mockRejectedValueOnce(new Error("Invalid API key"));

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(502);
      expect(mockUpdate).toHaveBeenCalledWith({ pending_checkout_at: null });
      expect(mockStripeCustomersCreate).not.toHaveBeenCalled();
    });
  });

  describe("correctif 06.30 : aucune limite de temps — la récupération se décide UNIQUEMENT par vérification en direct auprès de Stripe, jamais par l'âge du verrou (suite à une demande explicite et répétée de l'utilisateur)", () => {
    it("récupère immédiatement un verrou vieux de 0 seconde (tout juste posé) si Stripe confirme un état sûr — aucune attente, même minime", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      // Verrou posé "maintenant" : avant 06.30, ceci aurait été refusé
      // sans même interroger Stripe. Désormais, seul l'état réel compte.
      currentPendingCheckoutAt = new Date().toISOString();
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_paid_old", status: "complete", payment_status: "paid" }],
        has_more: false,
      });
      mockStripeSubscriptionsList.mockResolvedValue({
        data: [{ id: "sub_old", status: "canceled" }],
        has_more: false,
      });
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsList).toHaveBeenCalledTimes(1);
      expect(mockReleaseRpc).toHaveBeenCalledTimes(1);
    });

    it("06.33 : ne libère JAMAIS via la RPC si Stripe montre une session 'open' ou un abonnement non sûr, même pour un verrou vieux (l'âge n'a jamais été la vraie protection) — mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_still_open", status: "open", payment_status: "unpaid" }],
        has_more: false,
      });
      mockStripeSubscriptionsList.mockResolvedValue({ data: [], has_more: false });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });
  });

  describe("correctif 06.29 : réaffiche une session Stripe 'open' déjà existante (paiement intégré) au lieu de refuser — ne crée/libère jamais rien", () => {
    it("renvoie directement le client_secret de la session déjà ouverte, sans jamais appeler reserve_checkout_session une seconde fois ni créer de nouvelle session", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      mockStripeResumeSessionsList.mockResolvedValueOnce({
        data: [{ id: "cs_open_existing", client_secret: "cs_open_existing_secret" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ clientSecret: "cs_open_existing_secret", sessionId: "cs_open_existing" });
      expect(mockStripeResumeSessionsList).toHaveBeenCalledWith({
        customer: "cus_existing_456",
        status: "open",
        limit: 1,
      });
      expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
      expect(mockReserveRpc).toHaveBeenCalledTimes(1);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
    });

    it("fonctionne MÊME pour un verrou tout juste posé (aucun contrôle d'âge requis — on réaffiche, on ne libère rien)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = new Date().toISOString();
      mockStripeResumeSessionsList.mockResolvedValueOnce({
        data: [{ id: "cs_open_fresh", client_secret: "cs_open_fresh_secret" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ clientSecret: "cs_open_fresh_secret", sessionId: "cs_open_fresh" });
      // N'a jamais eu besoin de lire pending_checkout_at ni d'appeler la RPC
      // de libération : aucun verrou n'est touché, seule une lecture Stripe.
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockReleaseRpc).not.toHaveBeenCalled();
    });

    it("06.33 : ne tente aucune réutilisation si existing_customer_id reste null même après l'attente bornée (06.32) — compte neuf, rien à retrouver côté Stripe — mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: null };
      customerIdPollSequence = [];

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeResumeSessionsList).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : si aucune session 'open' n'est trouvée, retombe sur la récupération vérifiée puis, à défaut, sur l'accès forcé (jamais un refus)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      mockStripeResumeSessionsList.mockResolvedValueOnce({ data: [], has_more: false });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeResumeSessionsList).toHaveBeenCalledTimes(1);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : comportement fail-safe — si la recherche de session ouverte échoue (réseau, clé API...), retombe sur l'accès forcé sans jamais planter ni refuser", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      mockStripeResumeSessionsList.mockRejectedValueOnce(new Error("Stripe API indisponible"));

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : ignore une session 'open' sans client_secret (ne devrait jamais arriver en pratique, mais ne doit jamais planter) et retombe sur l'accès forcé", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      mockStripeResumeSessionsList.mockResolvedValueOnce({
        data: [{ id: "cs_sans_secret", client_secret: null }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });
  });

  describe("correctif 06.32 : plusieurs onglets ouverts en même temps sur /checkout, avec un compte tout juste créé (existing_customer_id pas encore persisté) — attend brièvement sa persistance plutôt que de refuser immédiatement", () => {
    it("n'attend rien du tout si existing_customer_id est déjà connu (chemin inchangé, aucune latence ajoutée)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      mockStripeResumeSessionsList.mockResolvedValueOnce({
        data: [{ id: "cs_open_existing", client_secret: "cs_open_existing_secret" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      // Jamais interrogé : aucune attente du client Stripe persisté n'était
      // nécessaire, puisqu'il était déjà connu dès la réservation.
      expect(customerIdPollCallCount).toBe(0);
    });

    it("réaffiche la session existante dès que le client Stripe persisté apparaît, après une brève attente (deuxième onglet ouvert juste après le premier, compte tout juste créé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: null };
      // Absent à la première lecture (la toute première requête n'a pas
      // encore fini de le persister), présent à la deuxième.
      customerIdPollSequence = [null, "cus_brand_new_789"];
      mockStripeResumeSessionsList.mockResolvedValueOnce({
        data: [{ id: "cs_open_brand_new", client_secret: "cs_open_brand_new_secret" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ clientSecret: "cs_open_brand_new_secret", sessionId: "cs_open_brand_new" });
      expect(mockStripeResumeSessionsList).toHaveBeenCalledWith({
        customer: "cus_brand_new_789",
        status: "open",
        limit: 1,
      });
    }, 10_000);

    it("06.33 : si le client Stripe persisté n'apparaît jamais (abandonne après un nombre borné de tentatives), crée quand même une NOUVELLE session plutôt que de refuser", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: null };
      customerIdPollSequence = [];

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeResumeSessionsList).not.toHaveBeenCalled();
      expect(customerIdPollCallCount).toBeGreaterThan(1);
      // Toujours aucun client Stripe connu : la nouvelle session est créée
      // via customer_email, exactement comme pour un compte neuf ordinaire.
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ customer_email: "user@test.local" }),
      );
    }, 10_000);
  });

  describe("correctif 06.19/06.20 : récupération sécurisée d'un verrou abandonné, vérifiée contre Stripe (en cas de doute, le verrou est conservé)", () => {
    it("ne tente aucune récupération si la réservation est refusée pour 'already_pro' (abonnement actif jamais touché)", async () => {
      reservationResult = { ok: false, reason: "already_pro", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(409);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsList).not.toHaveBeenCalled();
    });

    it("06.20/06.32/06.33 : si le customer Stripe reste introuvable même après l'attente bornée (existing_customer_id toujours null), la RPC de libération n'est jamais appelée, mais une NOUVELLE session est quand même créée (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: null };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      // Prompt 06.32 : jamais trouvé, même après l'attente bornée — ce
      // test documente désormais ce cas précis (customer Stripe
      // définitivement absent), distinct du cas "pas encore persisté"
      // couvert par le describe 06.32 plus haut.
      customerIdPollSequence = [];
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: true, reason: "ok", existing_customer_id: null };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      // Lecture tentée (06.32) pour voir si le client Stripe est apparu
      // entre-temps — mais jamais la lecture de pending_checkout_at
      // (tryRecoverAbandonedLock n'est jamais atteint sans customer id).
      expect(customerIdPollCallCount).toBeGreaterThan(0);
      expect(mockStripeCheckoutSessionsList).not.toHaveBeenCalled();
      expect(mockStripeSubscriptionsList).not.toHaveBeenCalled();
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockReserveRpc).toHaveBeenCalledTimes(1);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    }, 10_000);

    it("vérifie Stripe (toutes les sessions, sans filtre de statut côté appel), ne trouve rien en cours, libère le verrou et retente avec succès", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_paid_old", status: "complete", payment_status: "paid" }],
        has_more: false,
      });
      mockStripeSubscriptionsList.mockResolvedValue({
        data: [{ id: "sub_old", status: "canceled" }],
        has_more: false,
      });
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsList).toHaveBeenCalledWith({
        customer: "cus_existing_456",
        limit: 100,
        starting_after: undefined,
      });
      expect(mockStripeSubscriptionsList).toHaveBeenCalledWith({
        customer: "cus_existing_456",
        status: "all",
        limit: 100,
        starting_after: undefined,
      });
      expect(mockReleaseRpc).toHaveBeenCalledTimes(1);
      expect(mockReserveRpc).toHaveBeenCalledTimes(2);
    });

    it("06.33 : ne libère JAMAIS via la RPC si Stripe signale une session Checkout encore ouverte, mais crée quand même une NOUVELLE session (accès forcé, demande explicite de l'utilisateur)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_open_1", status: "open", payment_status: "unpaid" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockReserveRpc).toHaveBeenCalledTimes(1);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ customer: "cus_existing_456" }),
      );
    });

    it("06.33 : ne libère JAMAIS via la RPC une session 'complete' dont le paiement est encore 'unpaid' (moyen de paiement asynchrone, ex. virement SEPA), mais crée quand même une NOUVELLE session", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_async_pending", status: "complete", payment_status: "unpaid" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.20 : libère normalement une session 'complete' avec 'no_payment_required' (ex. essai gratuit sans carte)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList.mockResolvedValue({
        data: [{ id: "cs_free", status: "complete", payment_status: "no_payment_required" }],
        has_more: false,
      });
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).toHaveBeenCalledTimes(1);
    });

    it("06.33 : ne libère JAMAIS via la RPC si Stripe signale un abonnement actif non encore synchronisé par le webhook, mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeSubscriptionsList.mockResolvedValue({
        data: [{ id: "sub_live", status: "active" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it.each(["incomplete", "past_due", "unpaid"])(
      "06.33 : ne libère JAMAIS via la RPC si un abonnement Stripe est '%s', mais crée quand même une NOUVELLE session (accès forcé)",
      async (status) => {
        reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
        currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
        mockStripeSubscriptionsList.mockResolvedValue({
          data: [{ id: "sub_pending", status }],
          has_more: false,
        });

        const response = await callRoute("http://localhost:3000");

        expect(response.status).toBe(200);
        expect(mockReleaseRpc).not.toHaveBeenCalled();
        expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
      },
    );

    it("06.20 : libère normalement si l'abonnement est 'incomplete_expired' (premier paiement jamais abouti, définitivement abandonné)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeSubscriptionsList.mockResolvedValue({
        data: [{ id: "sub_expired", status: "incomplete_expired" }],
        has_more: false,
      });
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: true, reason: "ok", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).toHaveBeenCalledTimes(1);
    });

    it("06.33 : traite un statut d'abonnement INCONNU (futur, non prévu par ce code) comme bloquant pour la RPC de libération, mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeSubscriptionsList.mockResolvedValue({
        data: [{ id: "sub_futur", status: "un_statut_que_stripe_ajoutera_plus_tard" }],
        has_more: false,
      });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : pagination Stripe — parcourt toutes les pages avant de conclure (une session bloquante en page 2 est bien détectée), mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList
        .mockResolvedValueOnce({
          data: [{ id: "cs_page1_paid", status: "complete", payment_status: "paid" }],
          has_more: true,
        })
        .mockResolvedValueOnce({
          data: [{ id: "cs_page2_open", status: "open", payment_status: "unpaid" }],
          has_more: false,
        });

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsList).toHaveBeenCalledTimes(2);
      expect(mockStripeCheckoutSessionsList).toHaveBeenNthCalledWith(2, {
        customer: "cus_existing_456",
        limit: 100,
        starting_after: "cs_page1_paid",
      });
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : pagination incomplète (limite de sécurité atteinte) reste traitée comme une INCERTITUDE pour la RPC de libération, mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      // Toujours has_more: true -> la pagination atteint sa limite de
      // sécurité (10 pages) sans jamais voir la dernière page.
      mockStripeCheckoutSessionsList.mockImplementation((args: { starting_after?: string }) =>
        Promise.resolve({
          data: [{ id: `cs_${args.starting_after ?? "first"}`, status: "complete", payment_status: "paid" }],
          has_more: true,
        }),
      );

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      // S'arrête bien à la limite de sécurité plutôt que de boucler indéfiniment.
      expect(mockStripeCheckoutSessionsList.mock.calls.length).toBeLessThanOrEqual(10);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : comportement fail closed pour la RPC si la vérification des sessions Stripe échoue (réseau, clé API...), mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeCheckoutSessionsList.mockRejectedValueOnce(new Error("Stripe API indisponible"));

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : comportement fail closed pour la RPC si la vérification des abonnements Stripe échoue, mais crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      mockStripeSubscriptionsList.mockRejectedValueOnce(
        Object.assign(new Error("Stripe API timeout"), { type: "StripeConnectionError" }),
      );

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : même si la lecture du verrou échoue techniquement, crée quand même une NOUVELLE session (accès forcé) plutôt que de refuser", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      pendingCheckoutAtReadError = new Error("connexion Supabase perdue");

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockStripeCheckoutSessionsList).not.toHaveBeenCalled();
      expect(mockReleaseRpc).not.toHaveBeenCalled();
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("06.33 : même si release_abandoned_checkout_lock refuse (verrou changé entre-temps), crée quand même une NOUVELLE session (accès forcé)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      releaseResult = { released: false, reason: "lock_changed_since_verification" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(200);
      expect(mockReleaseRpc).toHaveBeenCalledTimes(1);
      expect(mockReserveRpc).toHaveBeenCalledTimes(1);
      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledTimes(1);
    });

    it("reflète le résultat de la RETENTATIVE si elle échoue à nouveau après une libération réussie (ex. devenu already_pro entre-temps)", async () => {
      reservationResult = { ok: false, reason: "checkout_in_progress", existing_customer_id: "cus_existing_456" };
      currentPendingCheckoutAt = "2026-01-01T00:00:00.000Z";
      releaseResult = { released: true, reason: "released" };
      retryReservationResult = { ok: false, reason: "already_pro", existing_customer_id: "cus_existing_456" };

      const response = await callRoute("http://localhost:3000");

      expect(response.status).toBe(409);
      const body = await response.json();
      expect(body.error).toBe("Tu as déjà un abonnement Pro actif.");
      expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    });
  });
});

describe("Liens d'influenceurs : `ref` dans la metadata Stripe", () => {
  function callWithCookie(cookie?: string) {
    return import("@/app/api/stripe/checkout/route").then(({ POST }) =>
      POST(
        new Request("http://localhost/api/stripe/checkout", {
          method: "POST",
          headers: cookie ? { cookie } : undefined,
        }),
      ),
    );
  }

  beforeEach(() => {
    storedReferral = null;
    referralUpserts.length = 0;
  });

  it("sans lien ni cookie : aucune metadata `ref` (comportement historique inchangé)", async () => {
    const response = await callWithCookie();
    expect(response.status).toBe(200);
    const params = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
    expect(params.metadata).toEqual({ supabase_user_id: "user-1", plan: "pro" });
    expect(params.subscription_data.metadata).toEqual({ supabase_user_id: "user-1" });
    expect(referralUpserts).toHaveLength(0);
  });

  it("compte sans lien venu d'un lien (cookie) : rattaché au paiement, `ref` sur la session ET l'abonnement", async () => {
    const response = await callWithCookie("sb-token=abc; tavyra_ref=lea");
    expect(response.status).toBe(200);
    const params = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
    expect(params.metadata).toEqual({ supabase_user_id: "user-1", plan: "pro", ref: "lea" });
    expect(params.subscription_data.metadata).toEqual({ supabase_user_id: "user-1", ref: "lea" });
    expect(referralUpserts).toEqual([{ user_id: "user-1", code: "lea", source: "checkout" }]);
  });

  it("compte déjà rattaché à l'inscription : garde son lien, même si un autre lien a été cliqué depuis", async () => {
    storedReferral = "tom";
    const response = await callWithCookie("tavyra_ref=lea");
    expect(response.status).toBe(200);
    const params = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
    expect(params.metadata.ref).toBe("tom");
    expect(params.subscription_data.metadata.ref).toBe("tom");
    expect(referralUpserts).toHaveLength(0);
  });
});

describe("Plan Expert (?plan=expert)", () => {
  function callExpert() {
    return import("@/app/api/stripe/checkout/route").then(({ POST }) =>
      POST(new Request("http://localhost/api/stripe/checkout?plan=expert", { method: "POST" })),
    );
  }

  it("refuse proprement (503) si le prix Expert n'est pas encore configuré, sans appeler Stripe", async () => {
    mockExpertPriceId = null;
    const response = await callExpert();
    expect(response.status).toBe(503);
    expect(mockStripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    expect(mockReserveRpc).not.toHaveBeenCalled();
  });

  it("crée la session au prix Expert quand il est configuré", async () => {
    mockExpertPriceId = "price_expert_456";
    const response = await callExpert();
    expect(response.status).toBe(200);
    const params = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
    expect(params.line_items).toEqual([{ price: "price_expert_456", quantity: 1 }]);
    expect(params.metadata.plan).toBe("expert");
    mockExpertPriceId = null;
  });

  it("sans paramètre, garde le prix Pro historique", async () => {
    mockExpertPriceId = "price_expert_456";
    const response = await callRoute();
    expect(response.status).toBe(200);
    const params = mockStripeCheckoutSessionsCreate.mock.calls[0][0];
    expect(params.line_items).toEqual([{ price: "price_test_123", quantity: 1 }]);
    mockExpertPriceId = null;
  });
});
