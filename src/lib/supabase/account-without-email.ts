import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createAdminClient } from "./admin";
import { getSupabaseSecretKey, getSupabaseUrl } from "./env";
import { logAuthError } from "./errors";

// Inscription sans email de confirmation, en secours.
//
// L'envoi d'emails de Supabase est limité à quelques emails par heure.
// Quand beaucoup de personnes s'inscrivent en même temps (vidéo
// d'influenceur…), l'email de confirmation ne part plus et Supabase REFUSE
// l'inscription (« email rate limit exceeded ») : la personne repartait avec
// un message d'erreur rouge. Dans ce cas précis, le compte est créé
// directement côté serveur, déjà confirmé, puis la personne est connectée :
// l'inscription n'échoue plus jamais à cause de l'email.
//
// Même logique à la connexion : un compte créé avant ce correctif dont
// l'email de confirmation n'est jamais arrivé est confirmé dès que la
// personne se connecte avec le bon mot de passe.

type AuthErrorLike = { code?: string; message?: string };

/** L'email de confirmation n'a pas pu partir (limite d'envoi, envoi refusé ou en panne). */
export function isConfirmationEmailFailure(error: AuthErrorLike): boolean {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "over_email_send_rate_limit" ||
    error.code === "email_address_not_authorized" ||
    message.includes("email rate limit") ||
    message.includes("only request this after") ||
    message.includes("error sending")
  );
}

/** Connexion refusée uniquement parce que l'email n'a jamais été confirmé. */
export function isEmailNotConfirmed(error: AuthErrorLike): boolean {
  return error.code === "email_not_confirmed" || (error.message ?? "").toLowerCase().includes("email not confirmed");
}

const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

async function findUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const target = email.trim().toLowerCase();
  const matches = (users: User[] | undefined) => users?.find((user) => user.email?.toLowerCase() === target) ?? null;

  // Recherche directe (filtre de l'API d'administration de Supabase Auth).
  try {
    const key = getSupabaseSecretKey();
    const url = new URL("/auth/v1/admin/users", getSupabaseUrl());
    url.searchParams.set("filter", target);
    url.searchParams.set("per_page", "50");
    const headers: Record<string, string> = { apikey: key };
    // Les nouvelles clés (sb_secret_…) ne passent que par `apikey`.
    if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
    const response = await fetch(url, { headers, cache: "no-store" });
    if (response.ok) {
      const found = matches(((await response.json()) as { users?: User[] }).users);
      if (found) return found;
    }
  } catch {
    // On passe à la recherche page par page.
  }

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
    if (error) return null;
    const found = matches(data.users);
    if (found) return found;
    if (data.users.length < PAGE_SIZE) return null;
  }
  return null;
}

export type AccountWithoutEmailResult = "ready" | "already_confirmed" | "failed";

/**
 * Inscription quand l'email de confirmation ne peut pas partir : crée le
 * compte déjà confirmé (aucun email envoyé). Si un compte jamais confirmé
 * existe déjà pour cet email (inscription précédente restée bloquée), il est
 * confirmé avec le mot de passe choisi maintenant. Un compte déjà confirmé
 * n'est jamais modifié.
 */
export async function createAccountWithoutEmail(email: string, password: string): Promise<AccountWithoutEmailResult> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (!error) return "ready";

    const exists =
      error.code === "email_exists" || /already (been )?registered|already exists/i.test(error.message ?? "");
    if (!exists) {
      logAuthError("inscription sans email", error);
      return "failed";
    }

    const user = await findUserByEmail(admin, email);
    if (!user) return "failed";
    if (user.email_confirmed_at) return "already_confirmed";

    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
    });
    if (updateError) {
      logAuthError("inscription sans email (compte existant)", updateError);
      return "failed";
    }
    return "ready";
  } catch (error) {
    console.error("[auth] inscription sans email impossible", error instanceof Error ? error.message : error);
    return "failed";
  }
}

/**
 * Connexion d'un compte jamais confirmé : Supabase ne répond « email non
 * confirmé » qu'après avoir vérifié le mot de passe. Le compte est confirmé
 * ici, puis l'appelant refait la connexion (qui revérifie le mot de passe).
 */
export async function confirmAccountWithoutEmail(email: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const user = await findUserByEmail(admin, email);
    if (!user || user.email_confirmed_at) return false;
    const { error } = await admin.auth.admin.updateUserById(user.id, { email_confirm: true });
    if (error) {
      logAuthError("confirmation sans email", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[auth] confirmation sans email impossible", error instanceof Error ? error.message : error);
    return false;
  }
}
