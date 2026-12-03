import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { IconMegaphone } from "@/components/marketing/icons";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { EXPERT_PLAN_PRICE_EUR, getPlanTier, PRO_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import { buildReferralLink } from "@/lib/referrals/code";
import { fetchReferralStats, isAdminUser, type ReferralStatsRow } from "@/lib/referrals/server";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { ReferralLinkBuilder } from "./referral-link-builder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Influenceurs",
  robots: { index: false, follow: false },
};

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const INT = new Intl.NumberFormat("fr-FR");

function revenue(row: Pick<ReferralStatsRow, "payingPro" | "payingExpert">): number {
  return row.payingPro * PRO_PLAN_PRICE_EUR + row.payingExpert * EXPERT_PLAN_PRICE_EUR;
}

function percent(part: number, whole: number): string | null {
  if (whole <= 0) return null;
  return `${Math.round((part / whole) * 100)} %`;
}

function siteHost(siteUrl: string): string {
  try {
    return new URL(siteUrl).host;
  } catch {
    return siteUrl;
  }
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="flex flex-col justify-between gap-2 p-4 sm:p-5">
      <p className="text-xs text-foreground-muted">{label}</p>
      <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value}</p>
      <p className="truncate text-xs text-foreground-muted">{detail}</p>
    </div>
  );
}

function Subscribers({ row }: { row: ReferralStatsRow }) {
  const total = row.payingPro + row.payingExpert;
  if (total === 0) return <span className="text-foreground-muted">0</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-medium text-foreground">{INT.format(total)}</span>
      {row.payingPro > 0 && <Badge tone="info">{row.payingPro} Pro</Badge>}
      {row.payingExpert > 0 && <Badge tone="accent">{row.payingExpert} Expert</Badge>}
    </span>
  );
}

function MobileRow({
  row,
  title,
  subtitle,
  muted = false,
}: {
  row: ReferralStatsRow;
  title: string;
  subtitle: string;
  muted?: boolean;
}) {
  const paying = row.payingPro + row.payingExpert;
  const cells: { label: string; value: string }[] = [
    { label: "Visites", value: muted ? "—" : INT.format(row.visits) },
    { label: "Inscrits", value: INT.format(row.signups) },
    { label: "Abonnés", value: INT.format(paying) },
  ];
  return (
    <li className={`border-b border-border-subtle/70 px-1 py-3.5 last:border-b-0 ${muted ? "opacity-80" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={`min-w-0 truncate font-medium ${muted ? "text-foreground-muted" : "text-foreground"}`}>{title}</p>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
          {EUR.format(revenue(row))}
          <span className="font-normal text-foreground-muted"> /mois</span>
        </p>
      </div>
      <p className={`mt-0.5 truncate text-[11px] text-foreground-muted ${muted ? "" : "font-mono"}`}>{subtitle}</p>
      <dl className="mt-2.5 grid grid-cols-3 gap-1.5">
        {cells.map((cell) => (
          <div key={cell.label} className="rounded-lg bg-overlay/[0.04] px-2 py-1.5">
            <dt className="text-[11px] text-foreground-muted">{cell.label}</dt>
            <dd className="text-sm font-medium tabular-nums text-foreground">{cell.value}</dd>
          </div>
        ))}
      </dl>
      {paying > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {row.payingPro > 0 && <Badge tone="info">{row.payingPro} Pro</Badge>}
          {row.payingExpert > 0 && <Badge tone="accent">{row.payingExpert} Expert</Badge>}
        </div>
      )}
    </li>
  );
}

export default async function InfluencersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Réservée aux administrateurs (table admin_users, 0028). Pour tout autre
  // compte, la page n'existe pas.
  const admin = createAdminClient();
  if (!(await isAdminUser(admin, user.id))) {
    notFound();
  }

  const [tier, stats] = await Promise.all([
    getPlanTier(supabase, user.id).catch(() => "free" as const),
    fetchReferralStats(admin),
  ]);

  const siteUrl = getSiteUrl();
  const host = siteHost(siteUrl);
  const rows = stats.ok ? stats.rows : [];
  const linkRows = rows
    .filter((row): row is ReferralStatsRow & { code: string } => row.code !== null)
    .sort((a, b) => revenue(b) - revenue(a) || b.signups - a.signups || b.visits - a.visits);
  const organic = rows.find((row) => row.code === null) ?? null;

  const totals = linkRows.reduce(
    (acc, row) => ({
      visits: acc.visits + row.visits,
      signups: acc.signups + row.signups,
      paying: acc.paying + row.payingPro + row.payingExpert,
      revenue: acc.revenue + revenue(row),
    }),
    { visits: 0, signups: 0, paying: 0, revenue: 0 },
  );

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro={tier !== "free"} isExpert={tier === "expert"} onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Influenceurs</h1>
          <Badge tone="neutral">Visible par toi seul</Badge>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-foreground-muted">
          Donne un lien perso à chaque influenceur. Tu vois ici ce que chacun t&apos;apporte : visites,
          inscriptions et abonnés payants.
        </p>

        {/* Créer un lien */}
        <Card className="mt-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-violet-tint text-accent-violet">
              <IconMegaphone width={18} height={18} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">Créer un lien</h2>
              <p className="mt-0.5 text-xs text-foreground-muted">
                Tape le nom de l&apos;influenceur, copie le lien et donne-le-lui pour sa bio. Rien d&apos;autre à
                faire : il commence à compter dès le premier clic.
              </p>
            </div>
          </div>
          <div className="mt-5">
            <ReferralLinkBuilder siteUrl={siteUrl} />
          </div>
        </Card>

        {!stats.ok ? (
          <Callout tone="warning" className="mt-6" role="status">
            Les chiffres sont indisponibles pour le moment. Recharge la page dans un instant.
          </Callout>
        ) : (
          <>
            {/* Totaux des liens d'influenceurs */}
            <div className="surface-card mt-6 overflow-hidden rounded-xl border border-border-subtle">
              <div className="grid grid-cols-2 gap-px bg-border-subtle lg:grid-cols-4 [&>*]:bg-background-card">
                <Kpi label="Visites" value={INT.format(totals.visits)} detail="via les liens" />
                <Kpi
                  label="Inscrits"
                  value={INT.format(totals.signups)}
                  detail={percent(totals.signups, totals.visits) ? `${percent(totals.signups, totals.visits)} des visites` : "emails confirmés"}
                />
                <Kpi
                  label="Abonnés payants"
                  value={INT.format(totals.paying)}
                  detail={percent(totals.paying, totals.signups) ? `${percent(totals.paying, totals.signups)} des inscrits` : "abonnements actifs"}
                />
                <Kpi label="Revenu mensuel" value={EUR.format(totals.revenue)} detail="estimé, via les liens" />
              </div>
            </div>

            {/* Détail par lien */}
            <Card className="mt-6" padding="sm">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h2 className="text-sm font-semibold text-foreground">Par lien</h2>
                <p className="text-xs text-foreground-muted">
                  {linkRows.length} {linkRows.length > 1 ? "liens utilisés" : "lien utilisé"}
                </p>
              </div>

              {linkRows.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-border-subtle px-4 py-6 text-center text-sm text-foreground-muted">
                  Aucun lien n&apos;a encore été utilisé. Crée un lien ci-dessus et donne-le à ton premier
                  influenceur : ses visites apparaîtront ici.
                </p>
              ) : null}

              {/* Téléphone : une carte par lien (pas de tableau à faire défiler) */}
              <ul className="mt-2 sm:hidden">
                {linkRows.map((row) => (
                  <MobileRow key={row.code} row={row} title={row.code} subtitle={buildReferralLink(host, row.code)} />
                ))}
                {organic && (
                  <MobileRow row={organic} title="Sans lien" subtitle="Direct, Google, bouche-à-oreille…" muted />
                )}
              </ul>

              <div className="mt-3 hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-foreground-muted">
                      <th scope="col" className="px-2 py-2 font-medium">Lien</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Visites</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Inscrits</th>
                      <th scope="col" className="px-2 py-2 font-medium">Abonnés</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">Revenu / mois</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linkRows.map((row) => (
                      <tr key={row.code} className="border-b border-border-subtle/70 last:border-b-0">
                        <td className="px-2 py-3">
                          <p className="font-medium text-foreground">{row.code}</p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-foreground-muted">
                            {buildReferralLink(host, row.code)}
                          </p>
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums text-foreground">{INT.format(row.visits)}</td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <p className="text-foreground">{INT.format(row.signups)}</p>
                          {percent(row.signups, row.visits) && (
                            <p className="text-[11px] text-foreground-muted">{percent(row.signups, row.visits)}</p>
                          )}
                        </td>
                        <td className="px-2 py-3 tabular-nums">
                          <Subscribers row={row} />
                        </td>
                        <td className="px-2 py-3 text-right font-medium tabular-nums text-foreground">
                          {EUR.format(revenue(row))}
                        </td>
                      </tr>
                    ))}
                    {organic && (
                      <tr className="border-t border-border-subtle bg-overlay/[0.02]">
                        <td className="px-2 py-3">
                          <p className="font-medium text-foreground-muted">Sans lien</p>
                          <p className="mt-0.5 text-[11px] text-foreground-muted">Direct, Google, bouche-à-oreille…</p>
                        </td>
                        <td className="px-2 py-3 text-right text-foreground-muted">—</td>
                        <td className="px-2 py-3 text-right tabular-nums text-foreground-muted">
                          {INT.format(organic.signups)}
                        </td>
                        <td className="px-2 py-3 tabular-nums">
                          <Subscribers row={organic} />
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums text-foreground-muted">
                          {EUR.format(revenue(organic))}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        {/* Règles de rattachement */}
        <div className="mt-6 rounded-xl border border-border-subtle px-5 py-4 text-xs leading-relaxed text-foreground-muted">
          <p className="font-medium text-foreground">Comment c&apos;est compté</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Un visiteur est rattaché au dernier lien sur lequel il a cliqué, pendant 30 jours.</li>
            <li>
              Une fois inscrit, son compte reste rattaché à ce lien pour toujours, même s&apos;il paie plusieurs
              mois plus tard.
            </li>
            <li>Un compte inscrit sans lien est rattaché au lien cliqué juste avant son premier paiement.</li>
            <li>
              Inscrits : emails confirmés. Abonnés : abonnements actifs aujourd&apos;hui. Revenu estimé :{" "}
              {EUR.format(PRO_PLAN_PRICE_EUR)} par Pro et {EUR.format(EXPERT_PLAN_PRICE_EUR)} par Expert, hors
              promotions.
            </li>
            <li>Dans Stripe, chaque abonnement venu d&apos;un lien porte aussi la mention « ref » avec le nom du lien.</li>
          </ul>
        </div>
      </div>
    </DashboardShell>
  );
}
