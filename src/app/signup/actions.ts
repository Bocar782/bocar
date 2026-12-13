"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAccountWithoutEmail, isConfirmationEmailFailure } from "@/lib/supabase/account-without-email";
import { logAuthError, translateAuthError } from "@/lib/supabase/errors";
import { getSiteUrl } from "@/lib/site-url";
import { createPathForTopic, sanitizeTopicParam } from "@/lib/topic-param";

// `email` est renvoyé avec l'erreur pour que le formulaire le garde affiché
// (React vide le formulaire après chaque envoi).
export type SignupState =
  | { error: string; email?: string; success?: undefined }
  | { success: true; error?: undefined; email?: undefined }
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
    return { error: "Renseigne ton email et ton mot de passe.", email };
  }

  if (password.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères.", email };
  }

  if (password !== confirmPassword) {
    return { error: "Les mots de passe ne correspondent pas.", email };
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
    logAuthError("signup", error);

    // L'email de confirmation n'a pas pu partir (limite d'envoi de Supabase
    // quand beaucoup de monde s'inscrit) : le compte est créé directement,
    // déjà confirmé, et la personne est connectée. Voir
    // account-without-email.ts.
    if (isConfirmationEmailFailure(error)) {
      const outcome = await createAccountWithoutEmail(email, password);
      if (outcome === "ready") {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (!signInError) {
          revalidatePath("/", "layout");
          redirect(nextPath);
        }
        logAuthError("connexion après inscription sans email", signInError);
        return { error: "Ton compte est créé : connecte-toi avec ton email et ton mot de passe.", email };
      }
      if (outcome === "already_confirmed") {
        return { error: translateAuthError({ code: "user_already_exists" }), email };
      }
      return { error: translateAuthError("database error saving new user"), email };
    }

    return { error: translateAuthError(error), email };
  }

  // Email déjà inscrit : quand la confirmation par email est activée,
  // Supabase ne renvoie pas d'erreur (protection anti-énumération) mais un
  // utilisateur sans identité, et aucun email ne part. Sans ce test, la
  // personne attendrait un email de confirmation qui n'arrivera jamais.
  if (data.user && data.user.identities?.length === 0) {
    return { error: translateAuthError({ code: "user_already_exists" }), email };
  }

  // Si la confirmation par email est désactivée côté Supabase, une session
  // est immédiatement disponible : on connecte l'utilisateur directement.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect(nextPath);
  }

  return { success: true };
}
