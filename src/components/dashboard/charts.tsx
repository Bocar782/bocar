// Petits graphiques maison en SVG/CSS (aucune dépendance de charting) —
// rendu sobre : traits fins, couleurs neutres, l'accent ne marque que les
// valeurs réelles.

/** Petite courbe de tendance tracée à partir d'une série réelle. Rend
 * `null` en dessous de 2 points (une courbe à 0 ou 1 point n'a aucun sens). */
export function Sparkline({
  data,
  stroke = "var(--foreground-muted)",
  className = "",
  width = 64,
  height = 22,
}: {
  data: number[];
  stroke?: string;
  className?: string;
  width?: number;
  height?: number;
}) {
  if (data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" className={className} aria-hidden>
      <polyline points={points} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const WEEKDAY_LABELS = ["D", "L", "M", "M", "J", "V", "S"];

/** Activité par jour (barres) — une barre par jour réel de la fenêtre. */
export function ActivityBarChart({ data }: { data: { date: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const lastIndex = data.length - 1;
  return (
    <div>
      <div className="flex h-28 items-end gap-1">
        {data.map((d, i) => {
          const heightPercent = d.count === 0 ? 3 : Math.max(8, (d.count / max) * 100);
          const label = new Date(`${d.date}T00:00:00`).toLocaleDateString("fr-FR", {
            weekday: "short",
            day: "numeric",
            month: "short",
          });
          return (
            <div key={d.date} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              <div
                className={`w-full max-w-[22px] rounded-[3px] transition-opacity group-hover:opacity-80 ${
                  d.count === 0
                    ? "bg-overlay/[0.07]"
                    : i === lastIndex
                      ? "bg-accent-violet"
                      : "bg-accent-violet/55"
                }`}
                style={{ height: `${heightPercent}%` }}
              />
              <span className="pointer-events-none absolute -top-7 z-10 whitespace-nowrap rounded-md border border-border-subtle bg-background-elevated px-1.5 py-0.5 text-[11px] text-foreground opacity-0 transition-opacity group-hover:opacity-100">
                {label} · {d.count}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1 text-center text-[10px] text-foreground-muted">
        {data.map((d) => (
          <span key={d.date} className="flex-1">
            {WEEKDAY_LABELS[new Date(`${d.date}T00:00:00`).getDay()]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Barre de progression fine. */
export function ProgressBar({ percent, className = "" }: { percent: number; className?: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className={`h-1 overflow-hidden rounded-full bg-overlay/[0.08] ${className}`}>
      <div
        className={`h-full rounded-full ${clamped >= 100 ? "bg-success" : "bg-accent-violet"}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
