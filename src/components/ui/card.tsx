import type { ReactNode } from "react";

export type CardVariant = "default" | "elevated" | "panel" | "accent-violet" | "accent-blue";
export type CardPadding = "sm" | "md";

const PADDING_CLASSES: Record<CardPadding, string> = {
  sm: "p-4 sm:p-5",
  md: "p-5 sm:p-6",
};

/**
 * Bloc de contenu partagé. Rendu volontairement sobre : surface pleine,
 * bordure fine, angles modérés (rounded-xl), aucune lueur.
 * - default : carte neutre (listes, grilles, panneaux) ;
 * - elevated / panel : grand panneau (quiz, résumé, états « quota atteint »…) ;
 * - accent-violet / accent-blue : encadré mis en avant (« à retenir »,
 *   exercice…), teinte d'accent discrète.
 */
export function Card({
  variant = "default",
  padding = "md",
  className = "",
  children,
}: {
  variant?: CardVariant;
  padding?: CardPadding;
  className?: string;
  children: ReactNode;
}) {
  if (variant === "elevated" || variant === "panel") {
    return (
      <div
        className={`rounded-xl border border-border-subtle bg-background-elevated ${PADDING_CLASSES[padding]} ${className}`}
      >
        {children}
      </div>
    );
  }

  if (variant === "accent-violet") {
    return (
      <div
        className={`rounded-lg border border-accent-violet/20 bg-accent-violet/[0.06] p-4 ${className}`}
      >
        {children}
      </div>
    );
  }

  if (variant === "accent-blue") {
    return (
      <div
        className={`rounded-lg border border-l-2 border-border-subtle border-l-accent-blue/60 bg-overlay/[0.02] p-4 ${className}`}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className={`surface-card rounded-xl border border-border-subtle bg-background-card ${PADDING_CLASSES[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
