"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    if (error.code !== "invalid_credentials") logAuthError("login", error);
    return { error: translateAuthError(error), email };
  }

  revalidatePath("/", "layout");
  redirect(createPathForTopic(sanitizeTopicParam(formData.get("sujet"))));
}
