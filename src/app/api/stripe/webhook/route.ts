import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeClient } from "@/lib/stripe/client";
import { getStripeWebhookSecret } from "@/lib/stripe/env";
import { applyStripeSubscription } from "@/lib/stripe/subscription-sync";

export const dynamic = "force-dynamic";

/** Écrit l'état d'un abonnement relu chez Stripe (logique partagée avec la synchronisation directe). */
function syncSubscriptionFromStripe(admin: SupabaseClient, event: Stripe.Event, subscription: Stripe.Subscription) {
  return applyStripeSubscription(admin, { id: event.id, type: event.type, created: event.created }, subscription);
}

// Synchronise le statut d'abonnement (table `subscriptions`) avec Stripe.
// Doit rester accessible sans authentification Supabase : Stripe appelle
// cette route directement, l'identité est garantie par la signature.
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
  }

  const stripe = createStripeClient();
  const body = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, getStripeWebhookSecret());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signature invalide.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const admin = createAdminClient();

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        if (session.mode === "subscription" && session.subscription) {
          const subscriptionId =
            typeof session.subscription === "string" ? session.subscription : session.subscription.id;
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const sync = await syncSubscriptionFromStripe(admin, event, subscription);
          if (!sync.ok) {
            return NextResponse.json({ error: "Échec de la synchronisation." }, { status: 500 });
          }
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        // Relit TOUJOURS l'état actuel depuis Stripe — jamais
        // `event.data.object` directement, qui peut être périmé en cas de
        // livraison dans le désordre (voir le commentaire de
        // syncSubscriptionFromStripe ci-dessus). Un abonnement supprimé
        // reste normalement récupérable chez Stripe (status 'canceled').
        const subscription = await stripe.subscriptions.retrieve(event.data.object.id);
        const sync = await syncSubscriptionFromStripe(admin, event, subscription);
        if (!sync.ok) {
          return NextResponse.json({ error: "Échec de la synchronisation." }, { status: 500 });
        }
        break;
      }
      case "invoice.payment_failed": {
        // L'accès Pro est déjà révoqué via customer.subscription.updated
        // (Stripe fait passer le statut à 'past_due'/'unpaid', jamais
        // accepté par isOnFreePlan/getActiveSubscription) : ce cas ne fait
        // qu'enregistrer un log exploitable, sans aucune donnée bancaire
        // ni personnelle — uniquement des identifiants Stripe opaques et
        // le nombre de tentatives.
        const invoice = event.data.object;
        const subscriptionRef = invoice.parent?.subscription_details?.subscription;
        console.error("Webhook Stripe : paiement échoué.", {
          eventId: event.id,
          invoiceId: invoice.id,
          customerId: typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id,
          subscriptionId: typeof subscriptionRef === "string" ? subscriptionRef : subscriptionRef?.id ?? null,
          attemptCount: invoice.attempt_count,
        });
        break;
      }
      default:
        break;
    }
  } catch (err) {
    // Erreur inattendue (ex. l'API Stripe elle-même est indisponible) :
    // mieux vaut laisser Stripe réessayer que de confirmer un événement
    // qu'on n'a pas réellement pu traiter.
    console.error("Webhook Stripe : erreur inattendue pendant le traitement.", {
      eventId: event.id,
      eventType: event.type,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: "Erreur inattendue." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
