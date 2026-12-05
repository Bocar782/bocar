"use client";

import type { ComponentType, SVGProps } from "react";
import { BrandMark } from "@/components/brand-mark";
import { ProgressBar, Sparkline } from "@/components/dashboard/charts";
import { CourseCover } from "@/components/dashboard/course-cover";
import {
  IconBriefcase,
  IconClipboard,
  IconHome,
  IconLibrary,
  IconLock,
  IconPlusCircle,
  IconSearch,
  IconSettings,
  IconSpark,
  IconUser,
} from "@/components/dashboard/icons";
import { IconBrain, IconChat, IconGraduationCap, IconTarget } from "@/components/marketing/icons";

// Aperçu du hero : le vrai tableau de bord de Tavyra (même structure et
// mêmes composants que /dashboard — menu de gauche, barre du haut,
// « Reprendre », indicateurs, activité des 14 derniers jours, progression).
// Les chiffres sont ceux d'un compte d'exemple, cohérents entre eux ; ce ne
// sont jamais des statistiques de Tavyra.

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const NAV: { label: string; icon: Icon; active?: boolean }[] = [
  { label: "Tableau de bord", icon: IconHome, active: true },
  { label: "Bibliothèque", icon: IconLibrary },
  { label: "Créer une formation", icon: IconPlusCircle },
  { label: "Assistant", icon: IconChat },
];

const EXPERT_NAV: { label: string; icon: Icon }[] = [
  { label: "Espace Expert", icon: IconSpark },
  { label: "Mentor IA", icon: IconBrain },
  { label: "Mes objectifs", icon: IconTarget },
  { label: "Missions", icon: IconClipboard },
  { label: "Simulateur pro", icon: IconBriefcase },
];

const ACCOUNT_NAV: { label: string; icon: Icon }[] = [
  { label: "Profil", icon: IconUser },
  { label: "Paramètres", icon: IconSettings },
];

// Compte d'exemple : 4 formations (3 en cours, 1 terminée).
const COURSES = [
  { id: "boutique", title: "Créer sa boutique en ligne", chapter: 6, chapters: 14 },
  { id: "bourse", title: "Les bases de la bourse", chapter: 15, chapters: 15 },
  { id: "parole", title: "Prendre la parole en public", chapter: 3, chapters: 12 },
  { id: "python", title: "Python pour débutants", chapter: 1, chapters: 14 },
].map((c) => ({ ...c, percent: Math.round((c.chapter / c.chapters) * 100) }));

const RESUME = COURSES[0];
const AVERAGE = Math.round(COURSES.reduce((s, c) => s + c.percent, 0) / COURSES.length);

// Actions par jour sur les 14 derniers jours (le dernier = aujourd'hui).
const ACTIVITY = [1, 0, 2, 3, 0, 1, 2, 1, 0, 4, 3, 2, 5, 3];
const ACTIVITY_TOTAL = ACTIVITY.reduce((s, n) => s + n, 0);
const ACTIVE_DAYS = ACTIVITY.filter((n) => n > 0).length;
// Série en cours : jours actifs consécutifs jusqu'à aujourd'hui.
const STREAK = ACTIVITY.length - 1 - ACTIVITY.lastIndexOf(0);

const KPIS = [
  { label: "Formations", value: String(COURSES.length), trend: "↑ 1 cette sem.", detail: "1 terminée", spark: [1, 1, 2, 2, 3, 3, 4] },
  { label: "Réussite aux quiz", value: "84 %", trend: "↑ 6 pts", detail: "7 quiz complétés", spark: [72, 75, 74, 78, 80, 82, 84] },
  { label: "Contenu disponible", value: "7 h 10", trend: null, detail: "de lecture estimée", spark: null },
  { label: "Série active", value: `${STREAK} jours`, trend: null, detail: "d'apprentissage d'affilée", spark: ACTIVITY.slice(-7) },
];

const WEEKDAY_LETTERS = ["D", "L", "M", "M", "J", "V", "S"];

function parseIsoDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function shiftDays(date: Date, delta: number): Date {
  return new Date(date.getTime() + delta * 86_400_000);
}

function formatUtc(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(date);
}

function focusHeroTopic() {
  const input = document.getElementById("hero-topic");
  if (!(input instanceof HTMLInputElement)) return;
  input.scrollIntoView({ behavior: "smooth", block: "center" });
  input.focus({ preventScroll: true });
}

function Sidebar() {
  return (
    <aside className="hidden flex-col border-r border-border-subtle bg-background-elevated px-2 pb-11 pt-3 sm:flex lg:hidden xl:flex">
      <div className="flex items-center gap-2 px-1.5">
        <BrandMark size={18} className="rounded-[5px]" />
        <span className="text-[13px] font-semibold tracking-tight text-foreground">Tavyra</span>
      </div>

      <nav className="mt-4 flex flex-col gap-0.5" aria-hidden>
        {NAV.map(({ label, icon: Icon, active }) => (
          <span
            key={label}
            className={`flex h-7 items-center gap-2 rounded-md px-1.5 text-[12px] ${
              active ? "bg-overlay/[0.07] font-medium text-foreground" : "text-foreground-muted"
            }`}
          >
            <Icon width={14} height={14} className={`shrink-0 ${active ? "text-accent-violet-light" : ""}`} />
            <span className="truncate">{label}</span>
          </span>
        ))}

        <span className="mb-0.5 mt-4 px-1.5 text-[10.5px] font-medium text-foreground-muted/80">Expert</span>
        {EXPERT_NAV.map(({ label, icon: Icon }) => (
          <span key={label} className="flex h-7 items-center gap-2 rounded-md px-1.5 text-[12px] text-foreground-muted">
            <Icon width={14} height={14} className="shrink-0" />
            <span className="truncate">{label}</span>
            <IconLock width={10} height={10} className="ml-auto shrink-0 opacity-50" />
          </span>
        ))}

        <span className="mb-0.5 mt-4 px-1.5 text-[10.5px] font-medium text-foreground-muted/80">Compte</span>
        {ACCOUNT_NAV.map(({ label, icon: Icon }) => (
          <span key={label} className="flex h-7 items-center gap-2 rounded-md px-1.5 text-[12px] text-foreground-muted">
            <Icon width={14} height={14} className="shrink-0" />
            <span className="truncate">{label}</span>
          </span>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-2 border-t border-border-subtle px-1.5 pt-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-overlay/[0.08] text-[10.5px] font-semibold text-foreground">
          L
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[11.5px] text-foreground">Léa Martin</span>
          <span className="block text-[10px] text-foreground-muted">Plan Pro</span>
        </span>
      </div>
    </aside>
  );
}

function Topbar() {
  return (
    <div className="flex h-11 items-center gap-2 border-b border-border-subtle px-4">
      <span className="text-[12.5px] font-medium text-foreground">Tableau de bord</span>
      <span
        aria-hidden
        className="ml-auto hidden h-7 w-7 items-center justify-center rounded-md border border-border-subtle text-foreground-muted sm:flex"
      >
        <IconSearch width={12} height={12} />
      </span>
      <button
        type="button"
        onClick={focusHeroTopic}
        className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-md bg-accent-violet px-2.5 text-[11.5px] font-medium text-white transition-colors hover:bg-brand-to sm:ml-0"
      >
        <IconPlusCircle width={12} height={12} />
        Nouvelle formation
      </button>
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-overlay/[0.08] text-[11px] font-semibold text-foreground"
      >
        L
      </span>
    </div>
  );
}

function ActivityChart({ today }: { today: Date }) {
  const max = Math.max(1, ...ACTIVITY);
  const days = ACTIVITY.map((count, i) => ({ count, date: shiftDays(today, i - (ACTIVITY.length - 1)) }));
  return (
    <div>
      <div className="flex h-[72px] items-end gap-1">
        {days.map(({ count, date }, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <div
              className={`w-full max-w-[16px] rounded-[3px] transition-opacity group-hover:opacity-80 ${
                count === 0 ? "bg-overlay/[0.07]" : i === days.length - 1 ? "bg-accent-violet" : "bg-accent-violet/55"
              }`}
              style={{ height: `${count === 0 ? 4 : Math.max(10, (count / max) * 100)}%` }}
            />
            <span className="pointer-events-none absolute -top-6 z-10 whitespace-nowrap rounded-md border border-border-subtle bg-background-elevated px-1.5 py-0.5 text-[10px] text-foreground opacity-0 transition-opacity group-hover:opacity-100">
              {formatUtc(date, { weekday: "short", day: "numeric", month: "short" })} · {count}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 text-center text-[9.5px] text-foreground-muted">
        {days.map(({ date }, i) => (
          <span key={i} className="flex-1">
            {WEEKDAY_LETTERS[date.getUTCDay()]}
          </span>
        ))}
      </div>
    </div>
  );
}

function Main({ today }: { today: Date }) {
  const dateLabel = formatUtc(today, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-2.5 p-4">
      <div>
        <p className="text-[11px] text-foreground-muted">{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</p>
        <p className="mt-0.5 text-[18px] font-semibold tracking-tight text-foreground">Bonjour, Léa</p>
        <p className="mt-0.5 text-[11.5px] text-foreground-muted">
          3 formations en cours · série de {STREAK} jours
        </p>
      </div>

      {/* Reprendre */}
      <div className="flex items-center gap-3 rounded-lg border border-border-subtle bg-background-card p-3">
        <CourseCover
          seed={RESUME.id}
          icon={<IconGraduationCap width={15} height={15} />}
          className="h-9 w-9 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] text-foreground-muted">Reprendre là où tu t&apos;es arrêté</p>
          <p className="truncate text-[13px] font-medium text-foreground">{RESUME.title}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <ProgressBar percent={RESUME.percent} className="max-w-[120px] flex-1" />
            <span className="shrink-0 text-[10.5px] tabular-nums text-foreground-muted">
              <span className="hidden sm:inline">
                Chapitre {RESUME.chapter} sur {RESUME.chapters} ·{" "}
              </span>
              {RESUME.percent} %
            </span>
          </div>
        </div>
        <span
          aria-hidden
          className="hidden h-7 shrink-0 items-center rounded-md bg-accent-violet px-2.5 text-[11.5px] font-medium text-white sm:inline-flex"
        >
          Reprendre
        </span>
      </div>

      {/* Indicateurs */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border-subtle bg-border-subtle">
        {KPIS.map((kpi) => (
          <div key={kpi.label} className="bg-background-card px-3 py-2.5">
            <p className="text-[10.5px] text-foreground-muted">{kpi.label}</p>
            <div className="mt-1 flex items-end justify-between gap-2">
              <p className="text-[19px] font-semibold tabular-nums leading-none tracking-tight text-foreground">
                {kpi.value}
              </p>
              {kpi.spark && <Sparkline data={kpi.spark} width={46} height={16} className="shrink-0" />}
            </div>
            <p className="mt-1.5 truncate text-[10.5px] text-foreground-muted">
              {kpi.trend && <span className="mr-1 font-medium text-success-light">{kpi.trend}</span>}
              {kpi.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Activité */}
      <div className="rounded-lg border border-border-subtle bg-background-card p-3">
        <p className="flex items-baseline gap-1.5">
          <span className="text-[12.5px] font-semibold text-foreground">Activité</span>
          <span className="text-[10.5px] text-foreground-muted">14 derniers jours</span>
        </p>
        <div className="mt-3">
          <ActivityChart today={today} />
        </div>
        <p className="mt-2.5 border-t border-border-subtle pt-2 text-[10.5px] text-foreground-muted">
          {ACTIVITY_TOTAL} actions sur {ACTIVE_DAYS} jours actifs (chapitres, quiz, créations)
        </p>
      </div>
    </div>
  );
}

function ProgressCard() {
  return (
    <div className="product-frame product-raised rounded-xl border border-border-subtle p-4">
      <p className="flex items-baseline gap-1.5">
        <span className="text-[12.5px] font-semibold text-foreground">Progression</span>
        <span className="text-[10.5px] text-foreground-muted">moyenne {AVERAGE} %</span>
      </p>
      <ul className="mt-3 space-y-2.5">
        {COURSES.map((course) => (
          <li key={course.id}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-[12px] text-foreground">{course.title}</span>
              <span className="shrink-0 text-[10.5px] tabular-nums text-foreground-muted">{course.percent} %</span>
            </div>
            <ProgressBar percent={course.percent} className="mt-1" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * `today` (AAAA-MM-JJ, heure de Paris) est calculé côté serveur et transmis
 * tel quel : serveur et navigateur affichent exactement les mêmes dates.
 */
export function HeroDashboardPreview({ today }: { today: string }) {
  const todayDate = parseIsoDay(today);

  return (
    <figure
      aria-label="Aperçu du tableau de bord Tavyra"
      className="relative mx-auto w-full max-w-[600px] lg:max-w-none lg:pb-44"
    >
      <div className="relative">
        <div className="product-frame overflow-hidden rounded-xl border border-border-subtle bg-background">
          <div className="grid grid-cols-1 sm:grid-cols-[172px_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[172px_minmax(0,1fr)]">
            <Sidebar />
            <div className="min-w-0">
              <Topbar />
              <Main today={todayDate} />
            </div>
          </div>
        </div>

        {/* Progression des formations, posée sur le bas de la fenêtre (en
            dessous sur mobile). */}
        <div className="relative z-10 mx-3 -mt-6 sm:mx-0 sm:-mt-10 sm:ml-6 sm:w-[280px] lg:absolute lg:left-0 lg:top-[calc(100%-2rem)] lg:mt-0 lg:-ml-10 lg:w-[264px] xl:top-[calc(100%-1.5rem)]">
          <ProgressCard />
        </div>
      </div>
    </figure>
  );
}
