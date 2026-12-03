import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { createClient } from "@/lib/supabase/server";
import { createPathForTopic, sanitizeTopicParam } from "@/lib/topic-param";
import { LoginForm } from "./login-form";

export default async function LoginPage(props: PageProps<"/login">) {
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
      title="Content de te revoir"
      subtitle="Connecte-toi pour reprendre tes formations là où tu les as laissées."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link
            href={topic ? `/signup?sujet=${encodeURIComponent(topic)}` : "/signup"}
            className="font-medium text-foreground transition-colors hover:text-accent-violet-light"
          >
            Créer un compte
          </Link>
        </>
      }
    >
      <LoginForm topic={topic} />
    </AuthShell>
  );
}
