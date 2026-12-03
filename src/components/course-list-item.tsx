import Link from "next/link";
import { computeCourseProgress, STATUS_LABELS, type CourseStatus } from "@/lib/courses/progress";
import { CourseCover } from "./dashboard/course-cover";
import { ProgressBar } from "./dashboard/charts";
import { IconGraduationCap } from "./marketing/icons";
import { Badge, type BadgeTone } from "./ui/badge";

type CourseListItemData = {
  id: string;
  title: string;
  domain: string;
  level: string;
  chapterCount: number;
  currentChapterIndex: number | null;
  quizScore: number | null;
  quizTotal: number | null;
};

const STATUS_BADGE_TONE: Record<CourseStatus, BadgeTone> = {
  not_started: "neutral",
  in_progress: "accent",
  completed: "success",
};

/** Carte de formation (bibliothèque) : toute la carte est cliquable. */
export function CourseListItem({ course }: { course: CourseListItemData }) {
  const { status, percent } = computeCourseProgress(course);
  const targetChapter = course.currentChapterIndex ?? 0;
  const shownChapter = Math.min(targetChapter, Math.max(course.chapterCount - 1, 0)) + 1;
  const action = status === "not_started" ? "Commencer" : status === "completed" ? "Revoir" : "Continuer";

  return (
    <li className="h-full">
      <Link
        href={`/dashboard/formations/${course.id}#chapitre-${targetChapter}`}
        className="surface-card group flex h-full flex-col rounded-xl border border-border-subtle bg-background-card p-4 transition-colors hover:border-overlay/[0.18]"
      >
        <div className="flex items-start justify-between gap-2">
          <CourseCover seed={course.id} icon={<IconGraduationCap width={16} height={16} />} className="h-9 w-9" />
          <Badge tone={STATUS_BADGE_TONE[status]}>{STATUS_LABELS[status]}</Badge>
        </div>

        <p className="mt-3 line-clamp-2 text-[15px] font-medium leading-snug text-foreground">{course.title}</p>
        <p className="mt-1 line-clamp-1 text-xs text-foreground-muted">
          {course.domain} · niveau {course.level}
        </p>

        <div className="mt-auto pt-4">
          <ProgressBar percent={percent} />
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-foreground-muted">
            <span className="tabular-nums">
              Chapitre {shownChapter}/{course.chapterCount}
              {course.quizScore !== null && course.quizTotal !== null ? ` · quiz ${course.quizScore}/${course.quizTotal}` : ""}
            </span>
            <span className="font-medium text-foreground-muted transition-colors group-hover:text-foreground">
              {action} →
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
