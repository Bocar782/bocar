import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { countTotalGenerations } from "./persist";

// Plan gratuit (migrations 0031/0032) : 1 formation offerte (son 1er
// chapitre, avec exercice et mini-quiz) et un diagnostic adaptatif par
// l'IA. Chaque essai coûte des appels d'IA (diagnostic, plan, début offert) :
// un plafond par jour, par compte ET pour tout le site, protège le budget
// en cas d'afflux (vidéo virale…). Au-delà, l'utilisateur gratuit voit
// l'écran d'abonnement habituel, sans génération.

export type FreeTrialKind = "plan" | "course" | "diagnostic";

/** Essais gratuits par jour pour tout le site (variable FREE_TRIAL_DAILY_LIMIT). */
export const DEFAULT_FREE_TRIAL_DAILY_LIMIT = 200;

/**
 * Essais par compte et par jour (relances après une erreur comprises).
 * "diagnostic" compte chaque question posée par l'IA (au plus 12 par
 * diagnostic) : environ 3 diagnostics complets par jour.
 */
const USER_DAILY_LIMIT: Record<FreeTrialKind, number> = { plan: 3, course: 3, diagnostic: 36 };

/** Plafond pour tout le site : une question de diagnostic coûte bien moins qu'une formation. */
const GLOBAL_MULTIPLIER: Record<FreeTrialKind, number> = { plan: 1, course: 1, diagnostic: 12 };

export function freeTrialDailyLimit(): number {
  const raw = process.env.FREE_TRIAL_DAILY_LIMIT;
  if (raw === undefined || raw.trim() === "") return DEFAULT_FREE_TRIAL_DAILY_LIMIT;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_FREE_TRIAL_DAILY_LIMIT;
}

/**
 * Consomme un essai gratuit (consume_free_trial, réservée au serveur).
 * En cas de doute (fonction absente tant que 0031 n'est pas appliquée,
 * panne), refuse : jamais d'appel d'IA gratuit non comptabilisé.
 */
export async function consumeFreeTrial(
  userId: string,
  kind: FreeTrialKind,
): Promise<{ ok: boolean; reason: string }> {
  try {
    const { data, error } = await createAdminClient()
      .rpc("consume_free_trial", {
        p_user_id: userId,
        p_kind: kind,
        p_user_daily_limit: USER_DAILY_LIMIT[kind],
        p_global_daily_limit: freeTrialDailyLimit() * GLOBAL_MULTIPLIER[kind],
      })
      .single<{ ok: boolean; reason: string }>();
    if (error || !data) {
      console.error("[essai gratuit] vérification impossible", error?.message ?? "réponse vide");
      return { ok: false, reason: "unavailable" };
    }
    return data;
  } catch (error) {
    console.error("[essai gratuit] vérification impossible", error instanceof Error ? error.message : error);
    return { ok: false, reason: "unavailable" };
  }
}

/** Un compte gratuit qui a déjà une formation a utilisé son essai (une seule à vie). */
export async function hasUsedFreeCourse(supabase: SupabaseClient, userId: string): Promise<boolean> {
  return (await countTotalGenerations(supabase, userId)) > 0;
}

/** Réponse quand l'essai gratuit n'est plus disponible : le client affiche l'écran d'abonnement. */
export const FREE_TRIAL_UNAVAILABLE = {
  code: "free_trial_unavailable",
  error: "Ta formation est prête à être créée : passe au plan Pro pour la débloquer.",
} as const;

export const FREE_COURSE_ALREADY_USED = {
  code: "free_course_used",
  error: "Tu as déjà utilisé ta formation gratuite. Passe au plan Pro pour en créer d'autres.",
} as const;
