"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { confirmAccountWithoutEmail, isEmailNotConfirmed } from "@/lib/supabase/account-without-email";
import { logAuthError, translateAuthError } from "@/lib/supabase/errors";
import { createPathForTopic, sanitizeTopicParam } from "@/lib/topic-param";

// `email` est renvoyé avec l'erreur pour que le formulaire le garde affiché.
export type LoginState = { error: string; email?: string } | undefined;

export async function login(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Renseigne ton email et ton mot de passe.", email };
  }

  const supabase = await createClient();
  let { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  // Compte dont l'email de confirmation n'est jamais arrivé (limite d'envoi
  // de Supabase) : bon mot de passe, donc le compte est confirmé et la
  // connexion refaite. Voir account-without-email.ts.
  if (error && isEmailNotConfirmed(error) && (await confirmAccountWithoutEmail(email))) {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  }

  if (error) {
    if (error.code !== "invalid_credentials") logAuthError("login", error);
    return { error: translateAuthError(error), email };
  }

  revalidatePath("/", "layout");
  redirect(createPathForTopic(sanitizeTopicParam(formData.get("sujet"))));
}
