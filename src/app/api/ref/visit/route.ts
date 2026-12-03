import { NextResponse } from "next/server";
import { normalizeReferralCode } from "@/lib/referrals/code";
import { checkRequestOrigin } from "@/lib/security/origin-check";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const VISITOR_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Compte une visite arrivée par un lien d'influenceur (envoyée par la
 * balise ReferralVisitTracker). Un même visiteur ne compte qu'une fois par
 * lien et par jour (clé primaire de referral_visits, 0028).
 *
 * Ne renvoie jamais d'erreur serveur au navigateur : ces chiffres servent
 * uniquement aux statistiques, jamais à un calcul d'accès ou d'argent.
 */
export async function POST(request: Request) {
  const originError = checkRequestOrigin(request);
  if (originError) return originError;

  let body: { code?: unknown; visitorId?: unknown } | null = null;
  try {
    body = (await request.json()) as { code?: unknown; visitorId?: unknown } | null;
  } catch {
    body = null;
  }

  const code = normalizeReferralCode(body?.code);
  const visitorId =
    typeof body?.visitorId === "string" && VISITOR_ID_RE.test(body.visitorId) ? body.visitorId.toLowerCase() : null;
  if (!code || !visitorId) {
    return NextResponse.json({ error: "Visite invalide." }, { status: 400 });
  }

  try {
    const { error } = await createAdminClient()
      .from("referral_visits")
      .upsert({ code, visitor_id: visitorId }, { onConflict: "code,visitor_id,visit_date", ignoreDuplicates: true });
    if (error) {
      console.error("Liens influenceurs : visite non enregistrée.", { errorMessage: error.message });
    }
  } catch (error) {
    console.error("Liens influenceurs : visite non enregistrée.", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }

  return new NextResponse(null, { status: 204 });
}
