import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRequestOrigin } from "@/lib/security/origin-check";
import { createStripeClient } from "@/lib/stripe/client";
import { getStripeExpertPriceId, getStripePriceId } from "@/lib/stripe/env";
import { planFromSubscription } from "@/lib/stripe/plan";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ plan: z.enum(["pro", "expert"]) });

// Changement de formule pour un abonné existant (Pro → Expert ou Expert →
// Pro), sans créer de second abonnement : on remplace le prix de l'unique
// abonnement Stripe. Le palier en base est ensuite mis à jour par le webhook
// (customer.subscription.updated), et ici aussi à partir de l'état renvoyé
// par Stripe — jamais à partir de la demande du navigateur.
//
// - Passage à Expert : facturation immédiate du prorata, et le changement
//   n'est appliqué QUE si ce paiement réussit (payment_behavior
//   "pending_if_incomplete") — aucun accès Expert sans paiement.
// - Retour à Pro : prorata crédité sur la prochaine facture.
export async function POST(request: Request) {
  const originError = checkRequestOrigin(request);
  if (originError) return originError;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const target = parsed.data.plan;

  const expertPriceId = getStripeExpertPriceId();
  if (!expertPriceId) {
    return NextResponse.json(
      { error: "L'offre Expert n'est pas encore disponible. Réessaie un peu plus tard." },
      { status: 503 },
    );
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row?.stripe_subscription_id || !["active", "trialing"].includes(row.status)) {
    return NextResponse.json(
      { error: "Aucun abonnement actif à modifier. Choisis d'abord une formule.", code: "no_subscription" },
      { status: 409 },
    );
  }

  const stripe = createStripeClient();
  try {
    const subscription = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
    if (subscription.metadata?.supabase_user_id !== user.id) {
      return NextResponse.json({ error: "Abonnement introuvable." }, { status: 404 });
    }
    const item = subscription.items.data[0];
    if (!item) {
      return NextResponse.json({ error: "Abonnement invalide." }, { status: 409 });
    }
    if (planFromSubscription(subscription) === target) {
      return NextResponse.json({ ok: true, plan: target, unchanged: true });
    }

    const updated = await stripe.subscriptions.update(subscription.id, {
      items: [{ id: item.id, price: target === "expert" ? expertPriceId : getStripePriceId() }],
      ...(target === "expert"
        ? { proration_behavior: "always_invoice" as const, payment_behavior: "pending_if_incomplete" as const }
        : { proration_behavior: "create_prorations" as const }),
    });

    const appliedPlan = updated.pending_update ? planFromSubscription(subscription) : planFromSubscription(updated);
    await admin.from("subscriptions").update({ plan: appliedPlan }).eq("user_id", user.id);

    if (appliedPlan !== target) {
      return NextResponse.json(
        {
          error:
            "Le paiement du changement de formule n'a pas pu être confirmé. Vérifie ton moyen de paiement dans Paramètres, puis réessaie.",
        },
        { status: 402 },
      );
    }
    return NextResponse.json({ ok: true, plan: appliedPlan });
  } catch (error) {
    const stripeError = error as { message?: string; code?: string };
    console.error("[stripe/change-plan] échec", { code: stripeError.code, message: stripeError.message });
    return NextResponse.json(
      { error: "Le changement de formule a échoué. Réessaie dans un instant ou contacte le support si le problème persiste." },
      { status: 502 },
    );
  }
}
