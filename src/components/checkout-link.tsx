"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import {
  checkoutHref,
  startCheckoutSessionEarly,
  type CheckoutPlan,
} from "@/lib/stripe/checkout-session-client";

type CheckoutLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  /** Offre payée sur /checkout (Pro par défaut). */
  plan?: CheckoutPlan;
};

/** Clic gauche simple : pas d'ouverture dans un nouvel onglet ou une nouvelle fenêtre. */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Lien vers la page de paiement : la session Stripe est demandée dès le
 * clic, pendant le changement de page (voir checkout-session-client.ts).
 */
export function CheckoutLink({ plan = "pro", onClick, ...props }: CheckoutLinkProps) {
  return (
    <Link
      {...props}
      href={checkoutHref(plan)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && isPlainClick(event)) startCheckoutSessionEarly(plan);
      }}
    />
  );
}

/** Même lien, avec l'apparence du composant `Button`. */
export function CheckoutButton({
  variant = "primary",
  size = "md",
  fullWidth,
  className = "",
  ...props
}: Omit<CheckoutLinkProps, "className"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}) {
  return <CheckoutLink {...props} className={buttonClassName(variant, size, fullWidth, className)} />;
}
