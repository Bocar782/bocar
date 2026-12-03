import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { planFromSubscription, type PaidPlan } from "./plan";

// Écriture de l'état d'un abonnement Stripe dans Supabase, partagée par :
// - le webhook Stripe (/api/stripe/webhook), source principale ;
// - la synchronisation directe au retour du paiement (/checkout/retour,
//   /api/stripe/sync), filet de sécurité : l'accès payé se débloque même si
//   le webhook n'arrive pas, arrive en retard ou est mal configuré.

export type SyncResult = { applied: boolean; duplicate: boolean; reason: string };

/** Origine d'une écriture : un événement webhook, ou une synchronisation directe. */
export type SyncSource = { id: string; type: string; created: number };

const ACTIVE_STATUSES = new Set(["active", "trialing"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function customerIdOf(subscription: Stripe.Subscription): string | null {
  return typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id ?? null;
}

/**
 * Écrit dans Supabase l'état ACTUEL d'un abonnement Stripe.
 *
 * `subscription` doit TOUJOURS provenir d'un `stripe.subscriptions.retrieve()`
 * fait juste avant cet appel — jamais de l'objet embarqué dans un événement
 * webhook, qui peut être périmé si Stripe livre les événements dans le
 * désordre. Le RPC `sync_stripe_subscription` (0022_stripe_reliability.sql)
 * applique en plus un verrou de version atomique basé sur `source.created`.
 *
 * `expectedUserId` (synchronisation directe uniquement) : utilisateur dont la
 * propriété de l'abonnement a déjà été vérifiée autrement (session Checkout
 * à son nom, ou client Stripe enregistré pour lui). Un abonnement dont la
 * metadata désigne un AUTRE utilisateur n'est jamais écrit.
 */
export async function applyStripeSubscription(
  admin: SupabaseClient,
  source: SyncSource,
  subscription: Stripe.Subscription,
  expectedUserId?: string,
): Promise<{ ok: true; result: SyncResult } | { ok: false }> {
  const metadataUserId = subscription.metadata?.supabase_user_id;

  if (expectedUserId && metadataUserId && metadataUserId !== expectedUserId) {
    console.error("Stripe : abonnement rattaché à un autre utilisateur — ignoré.", {
      source: source.type,
      stripeSubscriptionId: subscription.id,
    });
    return { ok: true, result: { applied: false, duplicate: false, reason: "user_mismatch" } };
  }

  const userId = metadataUserId ?? expectedUserId;
  if (!userId) {
    // Ne jamais associer arbitrairement cet abonnement à un utilisateur, et
    // ne jamais ignorer silencieusement ce cas : il signale un problème réel
    // côté création de l'abonnement (metadata manquante). Aucune donnée
    // sensible dans ce log : uniquement des identifiants Stripe opaques.
    console.error(
      "Stripe : abonnement sans metadata.supabase_user_id — ignoré, aucune association arbitraire.",
      {
        sourceId: source.id,
        sourceType: source.type,
        stripeCustomerId: customerIdOf(subscription),
        stripeSubscriptionId: subscription.id,
      },
    );
    return { ok: true, result: { applied: false, duplicate: false, reason: "missing_user_id" } };
  }

  const item = subscription.items.data[0];
  const currentPeriodStart = item?.current_period_start;
  const currentPeriodEnd = item?.current_period_end;

  const { data, error } = await admin
    .rpc("sync_stripe_subscription", {
      p_event_id: source.id,
      p_event_type: source.type,
      p_event_created: source.created,
      p_user_id: userId,
      p_customer_id: customerIdOf(subscription),
      p_subscription_id: subscription.id,
      p_status: subscription.status,
      p_current_period_start: currentPeriodStart ? new Date(currentPeriodStart * 1000).toISOString() : null,
      p_current_period_end: currentPeriodEnd ? new Date(currentPeriodEnd * 1000).toISOString() : null,
      p_cancel_at_period_end: subscription.cancel_at_period_end,
    })
    .single<SyncResult>();

  if (error || !data) {
    // Échec réel de l'écriture Supabase : ne jamais confirmer comme traité.
    console.error("Stripe : échec de la synchronisation Supabase.", {
      sourceId: source.id,
      sourceType: source.type,
      errorMessage: error?.message,
    });
    return { ok: false };
  }

  // Plan Expert (migration 0027) : palier déduit du prix réellement facturé,
  // relu depuis Stripe juste avant. Best-effort : si la colonne n'existe pas
  // encore, l'abonné garde ses droits Pro et l'erreur est seulement journalisée.
  try {
    const { error: planError } = await admin
      .from("subscriptions")
      .update({ plan: planFromSubscription(subscription) })
      .eq("user_id", userId);
    if (planError) throw new Error(planError.message);
  } catch (planError) {
    console.error("Stripe : palier non mis à jour.", {
      sourceId: source.id,
      errorMessage: planError instanceof Error ? planError.message : String(planError),
    });
  }

  return { ok: true, result: data };
}

export type UserSyncOutcome =
  /** Abonnement payé et actif : l'accès est débloqué. */
  | { status: "active"; plan: PaidPlan }
  /** Paiement en cours de confirmation chez Stripe (ex. authentification bancaire). */
  | { status: "pending" }
  /** La session de paiement n'a pas été réglée. */
  | { status: "not_paid" }
  /** Aucun abonnement payé trouvé pour cet utilisateur. */
  | { status: "none" }
  /** Stripe ou Supabase indisponible : à réessayer. */
  | { status: "error" };

/**
 * Cherche, parmi les abonnements Stripe de cet utilisateur, le plus récent
 * qui donne accès (actif ou en essai). Uniquement par le client Stripe
 * enregistré pour lui et, si permis, par la metadata `supabase_user_id`.
 */
async function findActiveSubscriptionId(
  stripe: Stripe,
  admin: SupabaseClient,
  userId: string,
  allowSearch: boolean,
): Promise<string | null> {
  const { data: row } = await admin
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle<{ stripe_customer_id: string | null }>();
  const customerId = row?.stripe_customer_id ?? null;

  const candidates: Stripe.Subscription[] = [];
  if (customerId) {
    const list = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
    candidates.push(...list.data);
  }

  if (allowSearch && !candidates.some((s) => ACTIVE_STATUSES.has(s.status)) && UUID_RE.test(userId)) {
    try {
      const found = await stripe.subscriptions.search({
        query: `metadata['supabase_user_id']:'${userId}'`,
        limit: 10,
      });
      candidates.push(...found.data);
    } catch (error) {
      // Recherche Stripe indisponible pour ce compte : on s'en passe.
      console.error("Stripe : recherche d'abonnement impossible.", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const owned = candidates.filter((s) => {
    const metadataUserId = s.metadata?.supabase_user_id;
    if (metadataUserId) return metadataUserId === userId;
    return Boolean(customerId) && customerIdOf(s) === customerId;
  });
  const active = owned
    .filter((s) => ACTIVE_STATUSES.has(s.status))
    .sort((a, b) => b.created - a.created);
  return active[0]?.id ?? null;
}

/**
 * Synchronisation directe (sans attendre le webhook) de l'abonnement d'un
 * utilisateur connecté. N'écrit JAMAIS qu'un abonnement actif lui
 * appartenant : ce chemin ne peut que débloquer un accès payé, jamais en
 * retirer un (les résiliations et impayés restent l'affaire du webhook).
 *
 * - `sessionId` : session Checkout dont on revient (vérifiée au nom de
 *   l'utilisateur) — chemin le plus fiable juste après un paiement.
 * - sans session : recherche par client Stripe enregistré (et par metadata
 *   si `allowSearch`), pour un paiement fait plus tôt mais jamais activé.
 */
export async function syncUserSubscriptionFromStripe({
  stripe,
  admin,
  userId,
  sessionId,
  allowSearch = true,
}: {
  stripe: Stripe;
  admin: SupabaseClient;
  userId: string;
  sessionId?: string;
  allowSearch?: boolean;
}): Promise<UserSyncOutcome> {
  try {
    let subscriptionId: string | null = null;

    if (sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const owner = session.client_reference_id ?? session.metadata?.supabase_user_id ?? null;
      if (owner === userId) {
        if (session.status === "open") return { status: "not_paid" };
        if (session.subscription) {
          subscriptionId =
            typeof session.subscription === "string" ? session.subscription : session.subscription.id;
        }
      }
    }

    if (!subscriptionId) {
      subscriptionId = await findActiveSubscriptionId(stripe, admin, userId, allowSearch);
    }
    if (!subscriptionId) return { status: "none" };

    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    if (subscription.status === "incomplete") return { status: "pending" };
    if (!ACTIVE_STATUSES.has(subscription.status)) return { status: "none" };

    const now = Date.now();
    const applied = await applyStripeSubscription(
      admin,
      { id: `direct_sync_${subscription.id}_${now}`, type: "direct_sync", created: Math.floor(now / 1000) },
      subscription,
      userId,
    );
    if (!applied.ok) return { status: "error" };
    if (applied.result.reason === "user_mismatch" || applied.result.reason === "missing_user_id") {
      return { status: "none" };
    }
    return { status: "active", plan: planFromSubscription(subscription) };
  } catch (error) {
    const stripeError = error as { message?: string; type?: string; code?: string };
    console.error("Stripe : synchronisation directe impossible.", {
      message: stripeError.message,
      type: stripeError.type,
      code: stripeError.code,
    });
    return { status: "error" };
  }
}

/**
 * Même synchronisation, bornée dans le temps pour un rendu de page : si
 * Stripe tarde, la page s'affiche quand même (la page de retour réessaie
 * ensuite côté navigateur). L'appel en cours peut se terminer en arrière-
 * plan sans risque : l'écriture est idempotente.
 */
export function syncUserSubscriptionWithin(
  ms: number,
  params: Parameters<typeof syncUserSubscriptionFromStripe>[0],
): Promise<UserSyncOutcome> {
  return Promise.race([
    syncUserSubscriptionFromStripe(params),
    new Promise<UserSyncOutcome>((resolve) => setTimeout(() => resolve({ status: "error" }), ms)),
  ]);
}
