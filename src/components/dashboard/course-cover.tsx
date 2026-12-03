import type { ReactNode } from "react";

// Vignette de formation : une teinte douce déterministe (dérivée de l'id
// réel de la formation, jamais aléatoire ni une photo inventée) + une
// icône. Purement décoratif.
const TINTS = [
  { bg: "rgba(139, 92, 246, 0.14)", fg: "#a78bfa" },
  { bg: "rgba(99, 102, 241, 0.14)", fg: "#818cf8" },
  { bg: "rgba(20, 184, 166, 0.14)", fg: "#2dd4bf" },
  { bg: "rgba(245, 158, 11, 0.14)", fg: "#f59e0b" },
  { bg: "rgba(236, 72, 153, 0.13)", fg: "#f472b6" },
  { bg: "rgba(100, 116, 139, 0.16)", fg: "#94a3b8" },
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function CourseCover({
  seed,
  icon,
  className = "",
}: {
  seed: string;
  icon: ReactNode;
  className?: string;
}) {
  const tint = TINTS[hashSeed(seed) % TINTS.length];
  return (
    <div
      className={`flex items-center justify-center rounded-lg ${className}`}
      style={{ background: tint.bg, color: tint.fg }}
    >
      {icon}
    </div>
  );
}
