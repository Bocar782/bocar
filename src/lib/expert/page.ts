import "server-only";
import { redirect } from "next/navigation";
import { getPlanTier, type PlanTier } from "@/lib/courses/plan";
import { createClient } from "@/lib/supabase/server";

/**
 * Charge l'utilisateur connecté pour une page Expert. Toute personne qui
 * n'a pas un abonnement Expert actif (gratuit OU Pro) est renvoyée vers
 * les offres : aucune page Expert ne s'affiche sans paiement.
 */
export async function loadExpertPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const tier: PlanTier = await getPlanTier(supabase, user.id).catch(() => "free" as const);
  if (tier !== "expert") redirect("/pricing");
  return { supabase, user, tier };
}
