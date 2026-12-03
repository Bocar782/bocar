import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { getPlanTier } from "@/lib/courses/plan";
import { createStripeClient } from "@/lib/stripe/client";
import { syncUserSubscriptionWithin } from "@/lib/stripe/subscription-sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CheckoutReturnClient } from "./checkout-return-client";

export const dynamic = "force-dynamic";

// Identifiant de session Checkout Stripe (cs_live_… / cs_test_…).
const SESSION_ID_RE = /^cs_(live|test)_[A-Za-z0-9]{8,240}$/;

/**
 * Retour du paiement : vérifie le paiement directement auprès de Stripe et
 * débloque l'accès tout de suite, sans attendre le webhook (qui reste la
 * source principale pour les renouvellements, résiliations et impayés).
 * Si l'activation n'est pas immédiate, la page réessaie seule quelques
 * secondes puis affiche un message clair — jamais un écran figé.
 */
export default async function CheckoutReturnPage(props: PageProps<"/checkout/retour">) {
  const searchParams = await props.searchParams;
  const rawSessionId = Array.isArray(searchParams?.session_id)
    ? searchParams.session_id[0]
    : searchParams?.session_id;
  const sessionId =
    typeof rawSessionId === "string" && SESSION_ID_RE.test(rawSessionId) ? rawSessionId : undefined;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const tier = await getPlanTier(supabase, user.id).catch(() => "free" as const);
  if (tier !== "free") {
    redirect("/dashboard?abonnement=actif");
  }

  const outcome = await syncUserSubscriptionWithin(8000, {
    stripe: createStripeClient(),
    admin: createAdminClient(),
    userId: user.id,
    sessionId,
  });
  if (outcome.status === "active") {
    redirect("/dashboard?abonnement=actif");
  }

  return (
    <div data-theme="light" className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center border-b border-border-subtle px-6 py-4 sm:px-10">
        <Link href="/dashboard" className="flex items-center gap-2">
          <BrandMark size={32} />
          <span className="text-lg font-semibold tracking-tight">Tavyra</span>
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <CheckoutReturnClient sessionId={sessionId ?? null} initialStatus={outcome.status} />
      </main>
    </div>
  );
}
