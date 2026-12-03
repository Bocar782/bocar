// Liens d'influenceurs : « tavyra.app/?ref=lea ».
//
// Module partagé navigateur/serveur (aucune dépendance serveur) : utilisé
// par proxy.ts (pose du cookie), la balise de visite, l'inscription, le
// paiement et le générateur de liens de la page Influenceurs.

/** Paramètre d'URL lu sur les liens d'influenceurs. */
export const REFERRAL_PARAM = "ref";

/** Cookie qui retient le dernier lien cliqué. */
export const REFERRAL_COOKIE = "tavyra_ref";

/** Durée de rattachement : 30 jours après le dernier clic sur un lien. */
export const REFERRAL_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

// Identique à la contrainte SQL de 0028_influencer_referrals.sql :
// minuscules, chiffres, « - » ou « _ », 2 à 32 caractères, commençant par
// une lettre ou un chiffre.
const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;

/**
 * Code de lien valide (mis en minuscules), ou `null`. N'essaie jamais de
 * « réparer » une valeur invalide : elle est simplement ignorée.
 */
export function normalizeReferralCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toLowerCase();
  return CODE_PATTERN.test(code) ? code : null;
}

/** Lit le code retenu dans un en-tête `Cookie` brut (ou `null`). */
export function readReferralFromCookieHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== REFERRAL_COOKIE) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      return normalizeReferralCode(decodeURIComponent(raw));
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Transforme un nom (« Léa Martin ») en code de lien (« lea-martin ») pour
 * le générateur de liens. Renvoie `""` si rien d'utilisable ne reste.
 */
export function slugifyReferralName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-_]+/, "")
    .slice(0, 32)
    .replace(/[-_]+$/, "");
  return normalizeReferralCode(slug) ?? "";
}

/** Lien complet à donner à un influenceur. */
export function buildReferralLink(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/?${REFERRAL_PARAM}=${encodeURIComponent(code)}`;
}
