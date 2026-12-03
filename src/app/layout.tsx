import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ReferralVisitTracker } from "@/components/referral-visit-tracker";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

// Typographie : Plus Jakarta Sans, sans-serif géométrique, moderne et
// légèrement arrondie (titres très épais, textes fins — voir la section
// "Typographie" à la fin de globals.css). Toute la plateforme l'utilise.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const TITLE = "Tavyra — Transforme n'importe quel sujet en formation sur mesure";
const DESCRIPTION =
  "Tavyra est une plateforme d'apprentissage assistée par IA : décris ce que tu veux apprendre, elle génère une formation complète, structurée et personnalisée, avec exemples, cas pratiques et quiz.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: TITLE, template: "%s · Tavyra" },
  description: DESCRIPTION,
  keywords: [
    "formation en ligne IA",
    "apprentissage personnalisé",
    "générateur de cours",
    "e-learning IA",
    "Tavyra",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    siteName: "Tavyra",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${jakarta.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
        <ReferralVisitTracker />
      </body>
    </html>
  );
}
