import Link from "next/link";
import { BackgroundGlow } from "@/components/background-glow";
import { SiteHeader } from "@/components/site-header";
import { AudienceBenefits } from "@/components/marketing/audience-benefits";
import { Faq } from "@/components/marketing/faq";
import { SHORT_FAQ_ITEMS } from "@/components/marketing/faq-data";
import { FeatureBand } from "@/components/marketing/feature-band";
import { HeroDashboardPreview } from "@/components/marketing/hero-dashboard-preview";
import { HeroProof } from "@/components/marketing/hero-proof";
import { HeroTopicForm } from "@/components/marketing/hero-topic-form";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Reveal } from "@/components/marketing/reveal";
import { StickyMobileCta } from "@/components/marketing/sticky-mobile-cta";
import { Testimonials, UserCount } from "@/components/marketing/testimonials";
import { TrustStrip } from "@/components/marketing/trust-strip";
import { TopicMarquee } from "@/components/marketing/topic-marquee";
import { WowDemo } from "@/components/marketing/wow-demo";
import { BrandMark } from "@/components/brand-mark";
import { ThemeDots, ThemeScope } from "@/components/dashboard/theme-toggle";
import { getPlanTier } from "@/lib/courses/plan";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const SOFTWARE_APPLICATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Tavyra",
  url: getSiteUrl(),
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  description:
    "Tavyra est une plateforme d'apprentissage assistée par IA : décris ce que tu veux apprendre, elle génère une formation complète, structurée et personnalisée.",
  offers: [
    { "@type": "Offer", name: "Gratuit", price: "0", priceCurrency: "EUR" },
    { "@type": "Offer", name: "Pro", price: "9.99", priceCurrency: "EUR" },
  ],
};

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-medium text-accent-violet-light">{eyebrow}</p>
      <h2 className="mt-3 text-balance font-display text-3xl font-semibold tracking-tight text-foreground sm:text-[2.5rem]">
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-balance text-base leading-relaxed text-foreground-muted sm:text-lg">
          {description}
        </p>
      )}
    </div>
  );
}

export default async function Home() {
  // Prompt 05.31 : la landing affiche désormais une section Tarifs réelle
  // (auth-aware, via PricingCards partagé avec /pricing) — nécessite de
  // savoir si un visiteur est connecté et son statut d'abonnement, comme
  // /pricing/page.tsx.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tier = user ? await getPlanTier(supabase, user.id) : "free";
  const onFreePlan = tier === "free";
  // Date du jour (heure de Paris) pour l'aperçu du tableau de bord du hero,
  // calculée ici pour que serveur et navigateur affichent la même.
  const todayInParis = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

  return (
    <ThemeScope className="theme-landing-light relative isolate flex-1 overflow-x-clip bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SOFTWARE_APPLICATION_JSON_LD) }}
      />
      <BackgroundGlow variant="light" />
      <SiteHeader variant="light" />

      <main className="relative z-10 w-full pb-32 pt-7 sm:pt-20">
        {/* Hero */}
        <section className="relative">
          <div aria-hidden className="hero-grid -top-20" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-6 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-12">
            <div className="relative z-10">
              <h1
                className="hero-title rise max-w-xl text-balance font-display text-[2.15rem] leading-[1.06] text-foreground sm:text-[3rem] lg:text-[2.85rem] xl:text-[3.2rem]"
                style={{ ["--d" as string]: "0ms" }}
              >
                Transforme n&apos;importe quel sujet en une formation interactive, claire et personnalisée
              </h1>

              <p
                className="rise mt-4 max-w-lg text-balance text-base leading-relaxed text-foreground-muted sm:mt-6 sm:text-lg"
                style={{ ["--d" as string]: "200ms" }}
              >
                Décris ce que tu veux apprendre. Tavyra construit une vraie formation structurée,
                avec des chapitres progressifs, des exemples concrets, des exercices et des quiz,
                en quelques minutes.
              </p>

              <p
                className="rise mt-2.5 max-w-md text-[13px] leading-snug text-foreground-muted/90 sm:mt-3 sm:text-sm sm:leading-normal"
                style={{ ["--d" as string]: "260ms" }}
              >
                Pensé pour les <span className="font-medium text-foreground">entrepreneurs</span> qui
                veulent comprendre vite, et les{" "}
                <span className="font-medium text-foreground">étudiants</span> qui veulent vraiment
                maîtriser leur sujet.
              </p>

              <div className="rise mt-5 sm:mt-8" style={{ ["--d" as string]: "340ms" }}>
                <HeroTopicForm isLoggedIn={Boolean(user)} />
              </div>

              <div className="rise mt-6" style={{ ["--d" as string]: "360ms" }}>
                <HeroProof />
              </div>

              <p className="rise mt-4 max-w-md text-xs leading-relaxed text-foreground-muted" style={{ ["--d" as string]: "380ms" }}>
                Gratuit : ton diagnostic et 1 formation offerte (1er chapitre, exercice et
                mini-quiz). La suite est incluse dans le plan Pro.
              </p>

              <div className="rise" style={{ ["--d" as string]: "420ms" }}>
                <TrustStrip className="mt-6" />
              </div>
            </div>

            <div className="rise relative z-10 lg:pt-3 xl:-mr-8" style={{ ["--d" as string]: "250ms" }}>
              <HeroDashboardPreview today={todayInParis} />
            </div>
          </div>

          <div className="relative mx-auto mt-16 max-w-6xl px-6 sm:mt-20">
            <p className="mb-4 text-center text-sm text-foreground-muted">
              Apprends vraiment n&apos;importe quel sujet
            </p>
            <TopicMarquee />
          </div>
        </section>

        {/* Comment ça marche — Prompt 06.13, reprend le déroulé réel
            (diagnostic → plan → formation) avant la démo, pour que le
            visiteur sache à quoi s'attendre avant de la voir à l'œuvre. */}
        <section className="relative mx-auto mt-24 max-w-6xl px-6 sm:mt-28">
          <SectionHeading
            eyebrow="Comment ça marche"
            title="Trois étapes, pas plus"
            description="Pas de prompt à deviner : un déroulé guidé, du sujet à la formation finie."
          />
          <div className="mt-12">
            <Reveal>
              <HowItWorks />
            </Reveal>
          </div>
        </section>

        {/* Démonstration interactive — bande teintée (Prompt 05.28, rupture
            visuelle entre les sections) ; intégrée à la suite du hero, pas
            un bloc isolé avec légende flottante */}
        <section className="relative mt-24 w-full py-16 sm:mt-28 sm:py-20">
          <div aria-hidden className="glow-divider absolute inset-x-0 top-0" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-white/[0.015]" />
          <div className="mx-auto max-w-6xl px-6">
            <SectionHeading
              eyebrow="En direct"
              title="Regarde Tavyra construire une formation"
              description="Avec ton propre sujet : tape-le, et suis les vraies étapes de génération."
            />
            <div className="mt-12">
              <Reveal>
                <WowDemo />
              </Reveal>
            </div>
          </div>
        </section>

        {/* Fonctionnalités — bandeau à filets, pas de cartes répétées */}
        <section
          id="fonctionnalites"
          className="relative mx-auto mt-24 max-w-6xl scroll-mt-20 px-6 sm:mt-28"
        >
          <SectionHeading
            eyebrow="Fonctionnalités"
            title="Une vraie pédagogie, pas une réponse générée à la va-vite"
          />
          <div className="mt-12">
            <Reveal>
              <FeatureBand />
            </Reveal>
          </div>
        </section>

        {/* Pour qui — bande teintée */}
        <section className="relative mt-24 w-full py-16 sm:mt-28 sm:py-20">
          <div aria-hidden className="glow-divider absolute inset-x-0 top-0" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-white/[0.015]" />
          <div aria-hidden className="glow-divider absolute inset-x-0 bottom-0" />
          <div className="mx-auto max-w-6xl px-6">
            <SectionHeading
              eyebrow="Pour qui"
              title="Une solution pensée pour tous"
              description="Que tu apprennes pour toi ou pour ton business, Tavyra s'adapte à ton objectif."
            />
            <div className="mt-12">
              <Reveal>
                <AudienceBenefits />
              </Reveal>
            </div>
          </div>
        </section>

        {/* Pourquoi nous — Prompt 05.31, résumé réel (même texte que
            /pourquoi-nous) avec lien vers la page complète, pas une
            duplication intégrale. */}
        <section className="relative mx-auto mt-24 max-w-6xl px-6 sm:mt-28">
          <div className="relative mx-auto max-w-3xl border-l-2 border-accent-violet/60 py-2 pl-6 sm:pl-10">
            <p className="text-sm font-medium text-accent-violet-light">Pourquoi nous</p>
            <h2 className="mt-3 text-balance font-display text-3xl font-semibold tracking-tight text-foreground sm:text-[2.5rem]">
              Pourquoi nous existons
            </h2>
            <p className="mt-5 text-balance text-base leading-relaxed text-foreground-muted sm:text-lg">
              Tavyra n&apos;est pas né d&apos;une envie de faire « encore un outil IA ». Il est né
              d&apos;un constat simple : apprendre un nouveau sujet aujourd&apos;hui est
              inutilement difficile — pas par manque d&apos;information, mais par excès.
            </p>
            <Link
              href="/pourquoi-nous"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline decoration-border-subtle underline-offset-4 transition-colors hover:decoration-foreground"
            >
              En savoir plus →
            </Link>
          </div>
        </section>

        {/* Avis — Prompt 06.11, vrais avis d'utilisateurs (texte + photo
            fournis directement, jamais inventés — voir Prompt 05.22 qui
            avait retiré les précédents témoignages fictifs). */}
        <section className="relative mt-24 w-full py-16 sm:mt-28 sm:py-20">
          <div aria-hidden className="glow-divider absolute inset-x-0 top-0" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-white/[0.015]" />
          <div aria-hidden className="glow-divider absolute inset-x-0 bottom-0" />
          <div className="mx-auto max-w-6xl px-6">
            <SectionHeading
              eyebrow="Avis"
              title="Ce qu'ils en disent"
              description="Des retours réels d'utilisateurs de Tavyra, dans des contextes très différents."
            />
            <div className="mt-12">
              <Reveal>
                <Testimonials />
              </Reveal>
            </div>
            <div className="mt-10">
              <UserCount />
            </div>
          </div>
        </section>

        {/* Tarifs — Prompt 05.31, mêmes offres que /pricing (PricingCards
            partagé, jamais de divergence) */}
        <section id="tarifs" className="relative mx-auto mt-24 max-w-6xl scroll-mt-20 px-6 sm:mt-28">
          <SectionHeading
            eyebrow="Tarifs"
            title="Des tarifs simples"
            description="Commence gratuitement, débloque la suite quand tu es prêt à aller plus loin."
          />
          <div className="mt-12">
            <Reveal>
              <PricingCards user={user} onFreePlan={onFreePlan} tier={tier} />
            </Reveal>
          </div>
          <TrustStrip className="mt-10 justify-center" />
        </section>

        {/* FAQ — Prompt 05.31, bande teintée, sous-ensemble court partagé
            avec /pricing */}
        <section className="relative mt-24 w-full py-16 sm:mt-28 sm:py-20">
          <div aria-hidden className="glow-divider absolute inset-x-0 top-0" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-white/[0.015]" />
          <div aria-hidden className="glow-divider absolute inset-x-0 bottom-0" />
          <div className="mx-auto max-w-6xl px-6">
            <SectionHeading eyebrow="FAQ" title="Questions fréquentes" />
            <div className="mt-10">
              <Reveal>
                <Faq items={SHORT_FAQ_ITEMS} />
              </Reveal>
            </div>
          </div>
        </section>

        {/* CTA final — bloc teinté, avec le même champ que le hero : le
            visiteur arrivé en bas de page écrit son sujet sans remonter. */}
        <section className="relative mx-auto mt-24 max-w-6xl px-6 sm:mt-28">
          <Reveal>
            <div className="relative overflow-hidden rounded-xl border border-accent-violet/30 bg-accent-violet/[0.06] px-6 py-14 sm:px-12 sm:py-16">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-28 left-1/2 h-56 w-[min(40rem,90%)] -translate-x-1/2 rounded-full bg-accent-violet/20 blur-3xl"
              />
              <div className="relative mx-auto flex max-w-2xl flex-col items-center text-center">
                <BrandMark size={36} />
                <p className="mt-5 text-balance font-display text-3xl font-semibold tracking-tight text-foreground sm:text-[2.5rem] sm:leading-[1.1]">
                  Prêt à apprendre autrement ?
                </p>
                <p className="mt-3 max-w-lg text-balance text-base text-foreground-muted">
                  Écris ton sujet : ton diagnostic et 1 formation offerte, sans carte
                  bancaire. Avec Pro, ta formation complète est prête en quelques minutes.
                </p>
                <div className="mt-8 w-full max-w-xl text-left">
                  <HeroTopicForm isLoggedIn={Boolean(user)} inputId="final-topic" showIdeas={false} />
                </div>
                <TrustStrip className="mt-6 justify-center" />
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="relative z-10 mt-8">
        <div aria-hidden className="glow-divider" />
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-6 py-10 sm:flex-row">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <Link href="/" className="flex items-center gap-2">
              <BrandMark size={28} />
              <span className="text-base font-semibold tracking-tight text-foreground">Tavyra</span>
            </Link>
            <span className="text-xs text-foreground-muted">
              © {new Date().getFullYear()} Tavyra. Tous droits réservés.
            </span>
            <ThemeDots className="mt-1" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-foreground-muted">
            <Link href="/pricing" className="transition-colors hover:text-foreground">
              Tarifs
            </Link>
            <Link href="/pourquoi-nous" className="transition-colors hover:text-foreground">
              Pourquoi nous existons
            </Link>
            <Link href="/confidentialite" className="transition-colors hover:text-foreground">
              Confidentialité
            </Link>
            <Link href="/conditions-utilisation" className="transition-colors hover:text-foreground">
              Conditions d&apos;utilisation
            </Link>
          </div>
        </div>
      </footer>

      <StickyMobileCta />
    </ThemeScope>
  );
}
