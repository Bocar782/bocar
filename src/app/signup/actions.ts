"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeReferralCode, REFERRAL_COOKIE } from "@/lib/referrals/code";
import { attributeReferral } from "@/lib/referrals/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSiteUrl } from "@/lib/site-url";
import { createPathForTopic, sanitizeTopicParam } from "@/lib/topic-param";

// Jamais bloquant : une erreur ici (0028 pas encore appliquée, clé service
// absente…) est journalisée et l'inscription continue normalement.
async function attributeSignupReferral(userId: string) {
  try {
    const code = normalizeReferralCode((await cookies()).get(REFERRAL_COOKIE)?.value);
    if (!code) return;
    await attributeReferral(createAdminClient(), userId, code, "signup");
  } catch (error) {
    console.error("Liens influenceurs : inscription non rattachée.", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }
}

export type SignupState =
  | { error: string; success?: undefined }
  | { success: true; error?: undefined }
  | undefined;

export async function signup(
  _prevState: SignupState,
  formData: FormData,
): Promise<SignupState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  // Sujet tapé sur la landing : le diagnostic démarrera avec lui.
  const nextPath = createPathForTopic(sanitizeTopicParam(formData.get("sujet")));

  if (!email || !password) {
    return { error: "Renseigne ton email et ton mot de passe." };
  }

  if (password.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères." };
  }

  if (password !== confirmPassword) {
    return { error: "Les mots de passe ne correspondent pas." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback?next=${encodeURIComponent(nextPath)}`,
    },
  });

  if (error) {
    return { error: translateAuthError(error.message) };
  }

  // Lien d'influenceur : rattache le NOUVEAU compte au dernier lien cliqué
  // (cookie posé par proxy.ts). `identities` vide = email déjà inscrit
  // (Supabase ne crée alors aucun compte) : rien à rattacher.
  if (data.user && (data.user.identities?.length ?? 0) > 0) {
    await attributeSignupReferral(data.user.id);
  }

  // Si la confirmation par email est désactivée côté Supabase, une session
  // est immédiatement disponible : on connecte l'utilisateur directement.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect(nextPath);
  }

  return { success: true };
}
