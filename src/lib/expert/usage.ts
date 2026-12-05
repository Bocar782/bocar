import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type QuotaUsage = { feature: string; description: string; used: number; limit: number };

// Fonctionnalités retirées du SaaS : leur ligne reste dans
// expert_quota_limits (aucune migration nécessaire) mais n'est plus affichée.
const RETIRED_FEATURES = new Set(["voice_message"]);

/**
 * Consommation du mois en cours (période d'abonnement) par fonctionnalité
 * Expert — lecture seule, RLS : uniquement les lignes de l'utilisateur.
 * Renvoie [] si la migration 0027 n'est pas encore appliquée.
 */
export async function getExpertQuotaUsage(
  supabase: SupabaseClient,
  userId: string,
): Promise<QuotaUsage[]> {
  const [{ data: limits }, { data: sub }] = await Promise.all([
    supabase.from("expert_quota_limits").select("feature, monthly_limit, description"),
    supabase.from("subscriptions").select("current_period_start").eq("user_id", userId).maybeSingle(),
  ]);
  if (!limits) return [];
  const since = sub?.current_period_start ?? new Date(0).toISOString();
  const { data: usage } = await supabase
    .from("expert_usage")
    .select("feature")
    .eq("user_id", userId)
    .gte("created_at", since);
  const counts = new Map<string, number>();
  for (const row of usage ?? []) counts.set(row.feature, (counts.get(row.feature) ?? 0) + 1);
  return limits.filter((l) => !RETIRED_FEATURES.has(l.feature)).map((l) => ({
    feature: l.feature,
    description: l.description ?? l.feature,
    used: counts.get(l.feature) ?? 0,
    limit: l.monthly_limit,
  }));
}
