import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { createClient } from "@/lib/supabase/server";
import { createPathForTopic, sanitizeTopicParam } from "@/lib/topic-param";
import { SignupForm } from "./signup-form";

export default async function SignupPage(props: PageProps<"/signup">) {
  const topic = sanitizeTopicParam((await props.searchParams)?.sujet);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect(createPathForTopic(topic));
  }

  return (
    <AuthShell
      title={topic ? "Dernière étape avant ton diagnostic" : "Crée ton compte"}
      subtitle={
        topic
          ? `Crée ton compte pour lancer ton diagnostic gratuit sur « ${topic} ». Ton sujet est déjà prêt.`
          : "Un email, un mot de passe, et ton diagnostic gratuit démarre."
      }
      footer={
        <>
          Déjà un compte ?{" "}
          <Link
            href={topic ? `/login?sujet=${encodeURIComponent(topic)}` : "/login"}
            className="font-medium text-foreground transition-colors hover:text-accent-violet-light"
          >
            Se connecter
          </Link>
        </>
      }
    >
      <SignupForm topic={topic} />
    </AuthShell>
  );
}
