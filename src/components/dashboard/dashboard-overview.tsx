import Link from "next/link";
import type { ReactNode } from "react";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { CheckoutButton } from "@/components/checkout-link";
import {
  ActivityBarChart,
  ProgressBar,
  Sparkline,
} from "@/components/dashboard/charts";
import { CourseCover } from "@/components/dashboard/course-cover";
import { IconLibrary } from "@/components/dashboard/icons";
import { TopicSuggestions } from "@/components/dashboard/topic-suggestions";
import { IconGraduationCap } from "@/components/marketing/icons";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PRO_PLAN_FEATURES, PRO_PLAN_PRICE_EUR } from "@/lib/courses/plan";
import {
  computeCourseProgress,
  STATUS_LABELS,
  type CourseStatus,
} from "@/lib/courses/progress";
import type { DashboardStats } from "@/lib/dashboard/stats";

type RecentCourse = {
  id: string;
  title: string;
  domain: string;
  level: string;
  chapterCount: number;
  currentChapterIndex: number | null;
  quizScore: number | null;
  quizTotal: number | null;
};

const STATUS_TONE: Record<CourseStatus, BadgeTone> = {
  not_started: "neutral",
  in_progress: "accent",
  completed: "success",
};

function formatReadingTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? `${hours} h`
    : `${hours} h ${String(rest).padStart(2, "0")}`;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}

function chapterLabel(course: RecentCourse) {
  const index = Math.min(
    course.currentChapterIndex ?? 0,
    Math.max(course.chapterCount - 1, 0),
  );
  return `Chapitre ${index + 1} sur ${course.chapterCount}`;
}

function SectionHeader({
  title,
  meta,
  action,
}: {
  title: string;
  meta?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
        {meta && <span className="text-xs text-foreground-muted">{meta}</span>}
      </div>
      {action}
    </div>
  );
}

function Kpi({
  label,
  value,
  detail,
  trend,
  spark,
}: {
  label: string;
  value: string;
  detail: string;
  trend?: { up: boolean; text: string } | null;
  spark?: number[];
}) {
  return (
    <div className="flex flex-col justify-between gap-3 p-4 sm:p-5">
      <p className="text-xs text-foreground-muted">{label}</p>
      <div className="flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {value}
        </p>
        {spark && spark.length >= 2 && (
          <Sparkline data={spark} className="mb-1 hidden shrink-0 sm:block" />
        )}
      </div>
      <p className="truncate text-xs text-foreground-muted">
        {trend && (
          <span
            className={`mr-1.5 font-medium ${trend.up ? "text-success-light" : "text-danger-light"}`}
          >
            {trend.up ? "↑" : "↓"} {trend.text}
          </span>
        )}
        {detail}
      </p>
    </div>
  );
}

export function DashboardOverview({
  stats,
  recentCourses,
  locked,
  firstName,
}: {
  stats: DashboardStats;
  recentCourses: RecentCourse[];
  locked: boolean;
  firstName: string;
}) {
  // Formation à reprendre : la plus récente encore en cours (données réelles).
  const resumeCourse = recentCourses.find(
    (course) => computeCourseProgress(course).status === "in_progress",
  );
  const resumeChapter = resumeCourse?.currentChapterIndex ?? 0;
  const activityTotal = stats.activityByDay.reduce(
    (sum, d) => sum + d.count,
    0,
  );
  const activeDays = stats.activityByDay.filter((d) => d.count > 0).length;
  const todayRaw = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const today = todayRaw.charAt(0).toUpperCase() + todayRaw.slice(1);

  const summaryParts = [
    stats.inProgressCourses > 0
      ? plural(stats.inProgressCourses, "formation") + " en cours"
      : null,
    stats.activeDayStreak > 0
      ? `série de ${plural(stats.activeDayStreak, "jour")}`
      : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* En-tête */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] text-foreground-muted">{today}</p>
          <h1 className="mt-1 text-2xl text-foreground sm:text-[28px]">
            Bonjour{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            {summaryParts.length > 0
              ? summaryParts.join(" · ")
              : "Décris un sujet : Tavyra en fait une vraie formation structurée."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button href="/dashboard/formations" variant="secondary" size="sm">
            <IconLibrary width={14} height={14} />
            Bibliothèque
          </Button>
        </div>
      </header>

      {/* Reprendre */}
      {resumeCourse ? (
        <Card padding="sm" className="mt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <CourseCover
                seed={resumeCourse.id}
                icon={<IconGraduationCap width={18} height={18} />}
                className="h-12 w-12 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-foreground-muted">
                  Reprendre là où tu t&apos;es arrêté
                </p>
                <p className="mt-0.5 truncate text-[15px] font-medium text-foreground">
                  {resumeCourse.title}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <ProgressBar
                    percent={computeCourseProgress(resumeCourse).percent}
                    className="max-w-xs flex-1"
                  />
                  <span className="shrink-0 text-xs tabular-nums text-foreground-muted">
                    <span className="hidden sm:inline">
                      {chapterLabel(resumeCourse)} ·{" "}
                    </span>
                    {computeCourseProgress(resumeCourse).percent} %
                  </span>
                </div>
              </div>
            </div>
            <Button
              href={`/dashboard/formations/${resumeCourse.id}#chapitre-${resumeChapter}`}
              size="sm"
              className="shrink-0"
            >
              Reprendre
            </Button>
          </div>
        </Card>
      ) : recentCourses.length === 0 ? (
        <Card padding="sm" className="mt-6">
          <p className="text-[15px] font-medium text-foreground">
            Crée ta première formation
          </p>
          <p className="mt-1 text-sm text-foreground-muted">
            Choisis un sujet, réponds au diagnostic, valide le programme : ta
            formation est prête en quelques minutes.
          </p>
          <TopicSuggestions className="mt-4" />
        </Card>
      ) : null}

      {/* Indicateurs */}
      <div className="surface-card mt-4 overflow-hidden rounded-xl border border-border-subtle">
        <div className="grid grid-cols-2 gap-px bg-border-subtle lg:grid-cols-4 [&>*]:bg-background-card">
          <Kpi
            label="Formations"
            value={String(stats.totalCourses)}
            detail={`${stats.completedCourses} terminée${stats.completedCourses > 1 ? "s" : ""}`}
            trend={
              stats.coursesCreatedThisWeek > 0
                ? {
                    up: true,
                    text: `${stats.coursesCreatedThisWeek} cette sem.`,
                  }
                : null
            }
            spark={stats.courseCountSeries}
          />
          <Kpi
            label="Réussite aux quiz"
            value={
              stats.avgQuizScorePercent !== null
                ? `${stats.avgQuizScorePercent} %`
                : "—"
            }
            detail={
              stats.quizzesCompleted > 0
                ? plural(stats.quizzesCompleted, "quiz") +
                  " complété" +
                  (stats.quizzesCompleted > 1 ? "s" : "")
                : "Aucun quiz pour l'instant"
            }
            trend={
              stats.quizScoreTrend
                ? {
                    up: stats.quizScoreTrend.deltaPoints >= 0,
                    text: `${Math.abs(stats.quizScoreTrend.deltaPoints)} pts`,
                  }
                : null
            }
            spark={stats.quizScoreSeries}
          />
          <Kpi
            label="Contenu disponible"
            value={formatReadingTime(stats.estimatedReadingMinutesTotal)}
            detail="de lecture estimée"
          />
          <Kpi
            label="Série active"
            value={plural(stats.activeDayStreak, "jour")}
            detail="d'apprentissage d'affilée"
            spark={stats.activityByDay.slice(-7).map((d) => d.count)}
          />
        </div>
      </div>

      {/* Activité + progression */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card padding="sm">
          <SectionHeader title="Activité" meta="14 derniers jours" />
          <div className="mt-5">
            <ActivityBarChart data={stats.activityByDay} />
          </div>
          <p className="mt-4 border-t border-border-subtle pt-3 text-xs text-foreground-muted">
            {activityTotal > 0
              ? `${plural(activityTotal, "action")} sur ${plural(activeDays, "jour")} actif${activeDays > 1 ? "s" : ""} (chapitres, quiz, créations)`
              : "Aucune activité sur cette période"}
          </p>
        </Card>

        <Card padding="sm">
          <SectionHeader
            title="Progression"
            meta={
              stats.totalCourses > 0
                ? `moyenne ${stats.avgProgressPercent} %`
                : undefined
            }
          />
          {recentCourses.length > 0 ? (
            <ul className="mt-4 space-y-3.5">
              {recentCourses.slice(0, 5).map((course) => {
                const { percent } = computeCourseProgress(course);
                return (
                  <li key={course.id}>
                    <Link
                      href={`/dashboard/formations/${course.id}`}
                      className="group block"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[13px] text-foreground group-hover:underline group-hover:underline-offset-2">
                          {course.title}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-foreground-muted">
                          {percent} %
                        </span>
                      </div>
                      <ProgressBar percent={percent} className="mt-1.5" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 text-[13px] text-foreground-muted">
              Ta progression s&apos;affichera ici.
            </p>
          )}
        </Card>
      </section>

      {/* Formations + activité récente */}
      <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <SectionHeader
            title="Formations récentes"
            meta={
              stats.totalCourses > 0
                ? `${stats.totalCourses} au total`
                : undefined
            }
            action={
              <Link
                href="/dashboard/formations"
                className="text-xs font-medium text-foreground-muted hover:text-foreground"
              >
                Tout voir →
              </Link>
            }
          />
          {recentCourses.length > 0 ? (
            <Card padding="sm" className="mt-3 !p-0">
              <ul className="divide-y divide-border-subtle">
                {recentCourses.map((course) => {
                  const { status, percent } = computeCourseProgress(course);
                  return (
                    <li key={course.id}>
                      <Link
                        href={`/dashboard/formations/${course.id}#chapitre-${course.currentChapterIndex ?? 0}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-overlay/[0.03]"
                      >
                        <CourseCover
                          seed={course.id}
                          icon={<IconGraduationCap width={14} height={14} />}
                          className="h-9 w-9 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-foreground">
                            {course.title}
                          </p>
                          <p className="truncate text-xs text-foreground-muted">
                            {chapterLabel(course)}
                            {course.quizScore !== null &&
                            course.quizTotal !== null
                              ? ` · quiz ${course.quizScore}/${course.quizTotal}`
                              : ""}
                          </p>
                        </div>
                        <div className="hidden w-28 shrink-0 items-center gap-2 sm:flex">
                          <ProgressBar percent={percent} className="flex-1" />
                          <span className="w-10 whitespace-nowrap text-right text-xs tabular-nums text-foreground-muted">
                            {percent} %
                          </span>
                        </div>
                        <Badge
                          tone={STATUS_TONE[status]}
                          className="hidden md:inline-flex"
                        >
                          {STATUS_LABELS[status]}
                        </Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : (
            <EmptyState
              className="mt-3"
              icon={<IconGraduationCap width={18} height={18} />}
              title="Aucune formation pour l'instant"
              description="Ta première formation apparaîtra ici, prête à être reprise où tu veux."
              action={
                <Button href="/dashboard/creer" size="sm">
                  Créer une formation
                </Button>
              }
            />
          )}
        </div>

        <div className="min-w-0">
          <SectionHeader title="Activité récente" />
          <Card padding="sm" className="mt-3 !py-2">
            <ActivityFeed events={stats.recentActivity} />
          </Card>
        </div>
      </section>

      {locked && (
        <Card padding="md" className="mt-8">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-xs text-foreground-muted">Plan Pro</p>
              <h2 className="mt-1 text-lg text-foreground">
                Débloque tes formations complètes
              </h2>
              <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                {PRO_PLAN_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-2 text-foreground-muted"
                  >
                    <span className="text-success-light">✓</span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col items-start gap-2 md:items-end">
              <p className="text-2xl font-semibold tabular-nums text-foreground">
                {PRO_PLAN_PRICE_EUR.toFixed(2).replace(".", ",")} €
                <span className="text-sm font-normal text-foreground-muted">
                  {" "}
                  / mois
                </span>
              </p>
              <CheckoutButton size="sm">
                Passer au Pro
              </CheckoutButton>
              <p className="text-[11px] text-foreground-muted">
                Paiement Stripe · résiliable à tout moment
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
