import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeReferralCode } from "./code";

// Liens d'influenceurs, côté serveur. Toutes ces fonctions utilisent le
// client admin (clé service) : les tables de 0028_influencer_referrals.sql
// sont fermées à anon/authenticated.
//
// Règle absolue : le suivi des liens ne doit JAMAIS bloquer une
// inscription ni un paiement. Chaque fonction attrape ses propres erreurs
// (table absente si 0028 n'est pas encore appliquée, réseau…) et se
// contente de les journaliser.

export type ReferralSource = "signup" | "checkout";

/**
 * Rattache un compte à un lien. Le premier rattachement est définitif :
 * un second appel (autre lien, plus tard) ne change rien.
 */
export async function attributeReferral(
  admin: SupabaseClient,
  userId: string,
  code: string | null | undefined,
  source: ReferralSource,
): Promise<boolean> {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return false;
  try {
    const { error } = await admin
      .from("user_referrals")
      .upsert({ user_id: userId, code: normalized, source }, { onConflict: "user_id", ignoreDuplicates: true });
    if (error) {
      console.error("Liens influenceurs : rattachement impossible.", { source, errorMessage: error.message });
      return false;
    }
    return true;
  } catch (error) {
    console.error("Liens influenceurs : rattachement impossible.", {
      source,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/** Lien auquel ce compte est rattaché, ou `null`. */
export async function getReferralCode(admin: SupabaseClient, userId: string): Promise<string | null> {
  try {
    const { data, error } = await admin
      .from("user_referrals")
      .select("code")
      .eq("user_id", userId)
      .maybeSingle<{ code: string }>();
    if (error) return null;
    return normalizeReferralCode(data?.code);
  } catch {
    return null;
  }
}

/**
 * Lien à associer à un paiement : celui du compte s'il en a déjà un, sinon
 * le dernier lien cliqué (cookie), qui devient alors définitif pour ce
 * compte. Si l'enregistrement en base échoue, le code du cookie est quand
 * même renvoyé pour figurer dans la metadata Stripe (trace conservée).
 */
export async function resolveCheckoutReferral(
  admin: SupabaseClient,
  userId: string,
  cookieCode: string | null,
): Promise<string | null> {
  const existing = await getReferralCode(admin, userId);
  if (existing) return existing;

  const code = normalizeReferralCode(cookieCode);
  if (!code) return null;

  await attributeReferral(admin, userId, code, "checkout");
  return (await getReferralCode(admin, userId)) ?? code;
}

/** Vrai si ce compte peut voir la page Influenceurs (table admin_users). */
export async function isAdminUser(admin: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const { data, error } = await admin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle<{ user_id: string }>();
    return !error && Boolean(data);
  } catch {
    return false;
  }
}

export type ReferralStatsRow = {
  /** `null` : comptes arrivés sans lien (direct, Google…). */
  code: string | null;
  visits: number;
  signups: number;
  payingPro: number;
  payingExpert: number;
};

type RawStatsRow = {
  code: string | null;
  visits: number | string | null;
  signups: number | string | null;
  paying_pro: number | string | null;
  paying_expert: number | string | null;
};

function toCount(value: number | string | null): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Chiffres par lien (RPC referral_stats, 0028). */
export async function fetchReferralStats(
  admin: SupabaseClient,
): Promise<{ ok: true; rows: ReferralStatsRow[] } | { ok: false }> {
  try {
    const { data, error } = await admin.rpc("referral_stats");
    if (error || !Array.isArray(data)) {
      if (error) console.error("Liens influenceurs : statistiques indisponibles.", { errorMessage: error.message });
      return { ok: false };
    }
    return {
      ok: true,
      rows: (data as RawStatsRow[]).map((row) => ({
        code: typeof row.code === "string" ? row.code : null,
        visits: toCount(row.visits),
        signups: toCount(row.signups),
        payingPro: toCount(row.paying_pro),
        payingExpert: toCount(row.paying_expert),
      })),
    };
  } catch (error) {
    console.error("Liens influenceurs : statistiques indisponibles.", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return { ok: false };
  }
}
