import "server-only";

export function getStripeSecretKey(): string {
  const value = process.env.STRIPE_SECRET_KEY;
  if (!value) {
    throw new Error("Variable d'environnement manquante : STRIPE_SECRET_KEY");
  }
  return value;
}

export function getStripePriceId(): string {
  const value = process.env.STRIPE_PRICE_ID;
  if (!value) {
    throw new Error("Variable d'environnement manquante : STRIPE_PRICE_ID");
  }
  return value;
}

// Prompt 06.28 : lue côté serveur (page.tsx, Server Component) puis passée
// en prop au composant client — jamais lue directement côté navigateur via
// `NEXT_PUBLIC_`, pour éviter de dépendre d'une variable d'environnement
// supplémentaire à ajouter en production (la clé publique Stripe existe déjà
// ici, sous ce nom, sans préfixe NEXT_PUBLIC_).
export function getStripePublishableKey(): string {
  const value = process.env.STRIPE_PUBLISHABLE_KEY;
  if (!value) {
    throw new Error("Variable d'environnement manquante : STRIPE_PUBLISHABLE_KEY");
  }
  return value;
}

export function getStripeWebhookSecret(): string {
  const value = process.env.STRIPE_WEBHOOK_SECRET;
  if (!value) {
    throw new Error("Variable d'environnement manquante : STRIPE_WEBHOOK_SECRET");
  }
  return value;
}

// Plan Expert (24,99 €/mois) : prix mensuel créé dans le tableau de bord
// Stripe. Absent = l'offre Expert ne peut pas encore être souscrite (la
// route Checkout renvoie alors un message clair, rien d'autre n'est cassé).
export function getStripeExpertPriceId(): string | null {
  const value = process.env.STRIPE_EXPERT_PRICE_ID?.trim();
  return value ? value : null;
}
