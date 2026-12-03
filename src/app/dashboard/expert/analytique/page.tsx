import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { getExpertAnalytics, type ScorePoint } from "@/lib/expert/analytics";
import { getExpertFeature } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border-subtle bg-background-card p-4">
      <p className="text-xs text-foreground-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-foreground-muted">{sub}</p>}
    </div>
  );
}

const KIND_COLOR: Record<ScorePoint["kind"], string> = {
  Examen: "var(--accent-violet)",
  Simulation: "var(--success)",
  Mission: "var(--warning)",
};

function ScoreChart({ points }: { points: ScorePoint[] }) {
  const w = 640;
  const h = 200;
  const pad = 24;
  const x = (i: number) => pad + (points.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (points.length - 1));
  const y = (p: number) => h - pad - (p / 100) * (h - 2 * pad);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.percent)}`).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Évolution de tes résultats">
        {[0, 50, 70, 100].map((g) => (
          <g key={g}>
            <line x1={pad} x2={w - pad} y1={y(g)} y2={y(g)} stroke="var(--border-subtle)" strokeDasharray={g === 70 ? "4 4" : undefined} />
            <text x={2} y={y(g) + 4} fontSize="10" fill="var(--foreground-muted)">{g}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--foreground-muted)" strokeOpacity="0.4" strokeWidth="1.5" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.percent)} r="5" fill={KIND_COLOR[p.kind]}>
            <title>{`${p.kind} — ${p.label} : ${p.percent} %`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-foreground-muted">
        {(Object.keys(KIND_COLOR) as ScorePoint["kind"][]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[k] }} />
            {k}
          </span>
        ))}
        <span>Pointillés : seuil de réussite (70)</span>
      </div>
    </div>
  );
}

export default async function AnalyticsPage() {
  const feature = getExpertFeature("analytique");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const a = await getExpertAnalytics(supabase, user.id);
  const empty = a.courses.total + a.exams.taken + a.missions.total + a.simulations.done + a.goals.active + a.goals.completed === 0;

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Tableau de bord intelligent</h1>
        <p className="mt-1 text-sm text-foreground-muted">Tout est calculé à partir de tes activités réelles sur Tavyra.</p>

        {empty ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border-subtle bg-background-card p-8 text-center">
            <p className="text-sm font-medium text-foreground">Pas encore assez d&apos;activité à analyser.</p>
            <p className="mt-1 text-sm text-foreground-muted">Termine une formation, passe un examen ou lance une mission : tes statistiques apparaîtront ici.</p>
          </div>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat label="Formations" value={`${a.courses.completed}/${a.courses.total}`} sub={`${a.courses.inProgress} en cours`} />
              <Stat label="Examens réussis" value={`${a.exams.passed}/${a.exams.taken}`} sub={a.exams.avgPercent !== null ? `Moyenne ${a.exams.avgPercent} %` : "Aucun examen"} />
              <Stat label="Certificats" value={String(a.exams.certificates)} />
              <Stat label="Missions" value={`${a.missions.completed}/${a.missions.total}`} sub={a.missions.avgScore !== null ? `Note moyenne ${a.missions.avgScore}/100` : `${a.missions.avgProgress} % moyen`} />
              <Stat label="Simulations" value={String(a.simulations.done)} sub={a.simulations.avgScore !== null ? `Note moyenne ${a.simulations.avgScore}/100` : undefined} />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
              <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Évolution de tes résultats</h2>
                <div className="mt-4">
                  {a.timeline.length > 0 ? <ScoreChart points={a.timeline} /> : <p className="text-sm text-foreground-muted">Tes notes d&apos;examens, de missions et de simulations s&apos;afficheront ici.</p>}
                </div>
              </div>
              <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Objectifs</h2>
                <p className="mt-3 text-3xl font-semibold text-foreground">{a.goals.avgProgress} %</p>
                <p className="text-xs text-foreground-muted">avancement moyen · {a.goals.active} actif{a.goals.active > 1 ? "s" : ""}, {a.goals.completed} atteint{a.goals.completed > 1 ? "s" : ""}</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-overlay/[0.08]">
                  <div className="h-full rounded-full bg-brand-via" style={{ width: `${a.goals.avgProgress}%` }} />
                </div>
                <Link href="/dashboard/expert/objectifs" className="mt-4 inline-block text-xs font-medium text-accent-violet-light">Voir mes objectifs →</Link>
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Compétences acquises</h2>
                {a.acquired.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {a.acquired.map((s) => <li key={s} className="rounded-full bg-success/12 px-3 py-1 text-xs text-success-light">✓ {s}</li>)}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-foreground-muted">Réussis un examen, une mission ou une formation pour valider une compétence.</p>
                )}
              </div>
              <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
                <h2 className="text-sm font-semibold text-foreground">À améliorer</h2>
                {a.toImprove.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-sm text-foreground-muted">{a.toImprove.map((s) => <li key={s}>• {s}</li>)}</ul>
                ) : (
                  <p className="mt-2 text-sm text-foreground-muted">Aucun point faible repéré pour l&apos;instant.</p>
                )}
              </div>
            </div>

            {a.recommendations.length > 0 && (
              <div className="mt-4 rounded-2xl border border-border-subtle bg-background-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Recommandations pour toi</h2>
                <ul className="mt-3 space-y-2">
                  {a.recommendations.map((r) => (
                    <li key={r.text}>
                      <Link href={r.href} className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle px-4 py-3 text-sm text-foreground transition-colors hover:border-accent-violet/40">
                        {r.text}
                        <span className="shrink-0 text-accent-violet-light">→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardShell>
  );
}
