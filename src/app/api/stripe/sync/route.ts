import { NextResponse } from "next/server";
import { getPlanTier } from "@/lib/courses/plan";
import { checkRequestOrigin } from "@/lib/security/origin-check";
import { createStripeClient } from "@/lib/stripe/client";
import { syncUserSubscriptionFromStripe } from "@/lib/stripe/subscription-sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Identifiant de session Checkout Stripe (cs_live_… / cs_test_…).
const SESSION_ID_RE = /^cs_(live|test)_[A-Za-z0-9]{8,240}$/;

/**
 * Synchronisation directe de l'abonnement de l'utilisateur connecté avec
 * Stripe, appelée par la page de retour du paiement : débloque l'accès payé
 * sans dépendre du webhook. Ne peut jamais retirer un accès ni toucher au
 * compte d'un autre utilisateur (voir syncUserSubscriptionFromStripe).
 */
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

  // Déjà actif : rien à demander à Stripe.
  const tier = await getPlanTier(supabase, user.id);
  if (tier !== "free") {
    return NextResponse.json({ status: "active", plan: tier });
  }

  const body = (await request.json().catch(() => null)) as { sessionId?: unknown } | null;
  const sessionId =
    typeof body?.sessionId === "string" && SESSION_ID_RE.test(body.sessionId) ? body.sessionId : undefined;

  const outcome = await syncUserSubscriptionFromStripe({
    stripe: createStripeClient(),
    admin: createAdminClient(),
    userId: user.id,
    sessionId,
  });

  return NextResponse.json(outcome, { status: outcome.status === "error" ? 502 : 200 });
}
