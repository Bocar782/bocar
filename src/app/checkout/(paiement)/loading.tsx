import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

// Affiché INSTANTANÉMENT au clic sur un bouton qui mène au paiement (Next.js
// précharge cet écran), pendant que le serveur vérifie le compte et que la
// session Stripe se prépare — avant, rien ne bougeait à l'écran pendant
// plusieurs secondes après le clic. Même cadre que page.tsx (fond blanc,
// en-tête, colonne du formulaire), pour que le formulaire Stripe prenne sa
// place sans saut de mise en page. Placé dans le groupe (paiement) pour ne
// jamais s'appliquer à /checkout/retour. `text-foreground` : sans lui, le
// texte héritait de la couleur du thème sombre du tableau de bord (titre
// presque invisible sur fond blanc après une navigation depuis l'app).
export default function CheckoutLoading() {
  return (
    <div data-theme="light" className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border-subtle px-6 py-4 sm:px-10">
        <Link href="/dashboard" className="flex items-center gap-2">
          <BrandMark size={32} />
          <span className="text-lg font-semibold tracking-tight">Tavyra</span>
        </Link>
        <Link
          href="/pricing"
          className="text-sm text-foreground-muted transition-colors hover:text-foreground"
        >
          Retour aux tarifs
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-4 pb-0 pt-6 sm:px-6 sm:pt-10 lg:max-w-5xl lg:flex-row lg:items-start lg:justify-between lg:gap-16 lg:px-10 lg:pb-16 lg:pt-16">
        <div className="w-full lg:max-w-md" role="status" aria-live="polite">
          <p className="text-center text-xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-left">
            Paiement sécurisé
          </p>
          <p className="mt-1 flex items-center justify-center gap-2 text-sm text-foreground-muted sm:mt-2 lg:justify-start">
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              aria-hidden
              className="text-accent-violet motion-safe:animate-spin"
            >
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
              <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            Préparation du formulaire de paiement…
          </p>

          <div aria-hidden className="mt-6 space-y-4 sm:mt-8 motion-safe:animate-pulse">
            <div className="h-11 rounded-lg bg-border-subtle" />
            <div className="space-y-2">
              <div className="h-3 w-24 rounded bg-border-subtle" />
              <div className="h-11 rounded-lg bg-border-subtle" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-border-subtle" />
              <div className="h-11 rounded-lg bg-border-subtle" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-11 rounded-lg bg-border-subtle" />
                <div className="h-11 rounded-lg bg-border-subtle" />
              </div>
            </div>
            <div className="h-12 rounded-lg bg-accent-violet/20" />
          </div>
          <p className="mt-4 text-center text-xs text-foreground-muted lg:text-left">
            Paiement sécurisé par Stripe · résiliable à tout moment
          </p>
        </div>

        <aside aria-hidden className="hidden w-full shrink-0 lg:block lg:w-[320px]">
          <div className="rounded-xl border border-border-subtle bg-background-elevated/60 p-6 motion-safe:animate-pulse">
            <div className="h-3 w-16 rounded bg-border-subtle" />
            <div className="mt-3 h-8 w-32 rounded bg-border-subtle" />
            <div className="mt-6 space-y-3">
              <div className="h-3 rounded bg-border-subtle" />
              <div className="h-3 w-5/6 rounded bg-border-subtle" />
              <div className="h-3 w-4/6 rounded bg-border-subtle" />
              <div className="h-3 w-5/6 rounded bg-border-subtle" />
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
