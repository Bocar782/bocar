import Link from "next/link";
import type { ReactNode } from "react";
import type { ActivityEvent } from "@/lib/dashboard/stats";
import { IconCheck, IconTarget } from "@/components/marketing/icons";
import { IconPlusCircle } from "./icons";

// Fil d'activité basé sur des événements RÉELS (création de formation,
// leçon terminée, quiz complété) — aucune activité inventée.

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / dayMs);
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  if (diffDays === 0) return `Aujourd'hui, ${time}`;
  if (diffDays === 1) return `Hier, ${time}`;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function eventLabel(event: ActivityEvent): { action: string; detail: string; icon: ReactNode } {
  switch (event.type) {
    case "course_created":
      return {
        action: "Formation créée",
        detail: event.courseTitle,
        icon: <IconPlusCircle width={13} height={13} />,
      };
    case "lesson_completed":
      return {
        action: `Chapitre terminé · ${event.chapterTitle}`,
        detail: event.courseTitle,
        icon: <IconCheck width={13} height={13} />,
      };
    case "quiz_completed":
      return {
        action: `Quiz ${event.kind === "final" ? "final" : "de module"} · ${event.score}/${event.total}`,
        detail: event.courseTitle,
        icon: <IconTarget width={13} height={13} />,
      };
  }
}

export function ActivityFeed({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="px-1 py-6 text-center text-[13px] text-foreground-muted">
        Ton activité apparaîtra ici dès que tu commenceras une formation.
      </p>
    );
  }

  return (
    <ol className="relative">
      <span aria-hidden className="absolute bottom-3 left-[13px] top-3 w-px bg-border-subtle" />
      {events.map((event, i) => {
        const { action, detail, icon } = eventLabel(event);
        return (
          <li key={`${event.type}-${event.at}-${i}`}>
            <Link
              href={`/dashboard/formations/${event.courseId}`}
              className="relative flex items-start gap-3 rounded-md py-2 pr-1 transition-colors hover:bg-overlay/[0.03]"
            >
              <span className="relative z-10 mt-0.5 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border border-border-subtle bg-background-card text-foreground-muted">
                {icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] text-foreground">{action}</span>
                <span className="block truncate text-xs text-foreground-muted">{detail}</span>
              </span>
              <span className="mt-0.5 shrink-0 text-[11px] tabular-nums text-foreground-muted">
                {formatRelativeDate(event.at)}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
