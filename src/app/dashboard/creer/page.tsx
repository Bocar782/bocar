import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getUsageStatuses, type UsageStatus } from "@/lib/courses/plan";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { GeneratorTabs } from "../generator-tabs";

const DEFAULT_USAGE: UsageStatus = { isPro: false, used: 0, limit: 1, remaining: 1, resetsAt: null };

function formatResetDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

function UsageMeter({ label, usage }: { label: string; usage: UsageStatus }) {
  const limit = usage.limit; // null = illimité (formations Expert)
  const percent = limit === null ? 100 : limit > 0 ? Math.round((usage.remaining / limit) * 100) : 0;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-foreground-muted">{label}</span>
        <span className="tabular-nums text-foreground">
          {limit === null ? (
            "Illimitées"
          ) : (
            <>
              {usage.remaining}
              <span className="text-foreground-muted"> / {limit} restantes</span>
            </>
          )}
        </span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-overlay/[0.08]">
        <div className="h-full rounded-full bg-accent-violet" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

const HOW_IT_WORKS = [
  {
    title: "Diagnostic guidé",
    description: "Des questions adaptées à tes réponses pour cerner ton objectif, ton niveau et ta situation.",
  },
  {
    title: "Plan proposé",
    description: "Un programme de modules et de chapitres que tu peux ajuster avant de valider.",
  },
  {
    title: "Formation générée",
    description: "Chapitres, exemples, exercices et quiz prêts à être lus dans la foulée.",
  },
];

const MAX_PREFILLED_TOPIC_LENGTH = 120;

export default async function CreateCoursePage(props: PageProps<"/dashboard/creer">) {
  const searchParams = await props.searchParams;
  const rawTopic = searchParams?.sujet;
  const initialTopic = (Array.isArray(rawTopic) ? rawTopic[0] : rawTopic ?? "")
    .trim()
    .slice(0, MAX_PREFILLED_TOPIC_LENGTH);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { course: usage, analysis: analysisUsage } = await getUsageStatuses(
    supabase,
    user.id,
  ).catch(() => ({
    course: DEFAULT_USAGE,
    analysis: { ...DEFAULT_USAGE, limit: 0, remaining: 0 },
  }));

  const onFreePlan = !usage.isPro;

  const resetLabel = formatResetDate(usage.resetsAt);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro={!onFreePlan} isExpert={usage.isExpert === true} onSignOut={signOut}>
      <div className="mx-auto w-full max-w-6xl">
        <header>
          <h1 className="text-2xl text-foreground sm:text-[28px]">Créer une formation</h1>
          <p className="mt-1 max-w-xl text-sm text-foreground-muted">
            {onFreePlan
              ? "Décris un sujet, réponds au diagnostic gratuit et reçois 1 formation offerte : son 1er chapitre, avec exercice et mini-quiz."
              : "Décris un sujet : Tavyra évalue ton niveau, te propose un programme, puis rédige la formation complète."}
          </p>
        </header>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0">
            <GeneratorTabs
              courseRemainingGenerations={usage.remaining}
              courseLocked={onFreePlan}
              analysisRemainingGenerations={analysisUsage.remaining}
              analysisIsPro={analysisUsage.isPro}
              initialTopic={initialTopic}
            />

          </div>

          <aside className="space-y-6 lg:border-l lg:border-border-subtle lg:pl-8">
            <section>
              <h2 className="text-[13px] font-semibold text-foreground">Ton quota</h2>
              <div className="mt-3 space-y-3">
                <UsageMeter label="Formations" usage={usage} />
                <UsageMeter label="Analyses approfondies" usage={analysisUsage} />
              </div>
              {resetLabel && (
                <p className="mt-2.5 text-xs text-foreground-muted">Renouvelé le {resetLabel}</p>
              )}
            </section>

            <section className="border-t border-border-subtle pt-6">
              <h2 className="text-[13px] font-semibold text-foreground">Comment ça marche</h2>
              <ol className="mt-3 space-y-4">
                {HOW_IT_WORKS.map((step, i) => (
                  <li key={step.title} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-subtle text-[11px] font-semibold tabular-nums text-foreground-muted">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-foreground">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-foreground-muted">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}
