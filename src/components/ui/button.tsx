import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md";

// - primary : aplat de la couleur de marque (voir .btn-brand dans globals.css).
// - secondary : surface neutre bordée (action secondaire).
// - ghost : texte seul, sans fond ni bordure (action discrète).
// Angles légèrement arrondis (rounded-lg) plutôt qu'en pilule : rendu
// d'outil de travail, plus sobre.
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "btn-brand text-white",
  secondary:
    "border border-border-subtle bg-background-card text-foreground hover:border-overlay/[0.18] hover:bg-overlay/[0.04]",
  ghost: "text-foreground-muted hover:bg-overlay/[0.05] hover:text-foreground",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
};

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-violet/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-40";

export function buttonClassName(variant: ButtonVariant, size: ButtonSize, fullWidth?: boolean, className = "") {
  return [
    BASE,
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
};

type ButtonAsLink = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "href"> & {
    href: string;
    pending?: undefined;
  };

type ButtonAsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
    href?: undefined;
    /** Affiche "Chargement…" et désactive le bouton (ex. soumission de formulaire). */
    pending?: boolean;
  };

/**
 * Bouton partagé (Prompt 05.14) : un seul endroit pour les 3 styles déjà
 * utilisés partout dans l'app. `href` fait rendre un `next/link` (CTA de
 * navigation) ; son absence rend un vrai `<button>` (action/soumission).
 */
export function Button(props: ButtonAsLink | ButtonAsButton) {
  const { variant = "primary", size = "md", fullWidth, className = "", children, ...rest } = props;
  const classes = buttonClassName(variant, size, fullWidth, className);

  if ("href" in rest && typeof rest.href === "string") {
    const { href, ...anchorRest } = rest as ButtonAsLink;
    return (
      <Link href={href} className={classes} {...anchorRest}>
        {children}
      </Link>
    );
  }

  const { pending, disabled, type = "button", ...buttonRest } = rest as ButtonAsButton;
  return (
    <button type={type} disabled={disabled || pending} className={classes} {...buttonRest}>
      {pending ? "Chargement…" : children}
    </button>
  );
}
