import "server-only";
import type Stripe from "stripe";
import { getStripeExpertPriceId } from "./env";

export type PaidPlan = "pro" | "expert";

/** Palier correspondant au prix réellement facturé par l'abonnement Stripe. */
export function planFromSubscription(subscription: Stripe.Subscription): PaidPlan {
  const expertPriceId = getStripeExpertPriceId();
  const priceId = subscription.items.data[0]?.price?.id;
  return expertPriceId && priceId === expertPriceId ? "expert" : "pro";
}

export function parsePaidPlan(value: unknown): PaidPlan {
  return value === "expert" ? "expert" : "pro";
}
