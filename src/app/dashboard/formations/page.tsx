import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { IconPlusCircle } from "@/components/dashboard/icons";
import { LibraryBrowser } from "@/components/dashboard/library-browser";
import { Button } from "@/components/ui/button";
import { listDeepAnalyses } from "@/lib/analysis/persist";
import { computeCourseProgress } from "@/lib/courses/progress";
import { getPlanTier } from "@/lib/courses/plan";
import { listCourses } from "@/lib/courses/persist";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";

export default async function LibraryPage(props: PageProps<"/dashboard/formations">) {
  const searchParams = await props.searchParams;
  const initialQueryRaw = searchParams?.q;
  const initialQuery = Array.isArray(initialQueryRaw) ? initialQueryRaw[0] : initialQueryRaw;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [courses, analyses, tier] = await Promise.all([
    listCourses(supabase, user.id).catch(() => []),
    listDeepAnalyses(supabase, user.id).catch(() => []),
    getPlanTier(supabase, user.id).catch(() => "free" as const),
  ]);
  const locked = tier === "free";

  const coursesWithProgress = courses.map((c) => computeCourseProgress(c).percent);
  const avgProgress =
    coursesWithProgress.length > 0
      ? Math.round(coursesWithProgress.reduce((a, b) => a + b, 0) / coursesWithProgress.length)
      : 0;

  const meta = [
    `${courses.length} formation${courses.length > 1 ? "s" : ""}`,
    `${analyses.length} analyse${analyses.length > 1 ? "s" : ""}`,
    courses.length > 0 ? `progression moyenne ${avgProgress} %` : null,
  ].filter(Boolean);

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro={!locked} isExpert={tier === "expert"} onSignOut={signOut}>
      <div className="mx-auto w-full max-w-6xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl text-foreground sm:text-[28px]">Bibliothèque</h1>
            <p className="mt-1 text-sm text-foreground-muted">{meta.join(" · ")}</p>
          </div>
          <Button href="/dashboard/creer" size="sm">
            <IconPlusCircle width={14} height={14} />
            Nouvelle formation
          </Button>
        </header>

        <div className="mt-6">
          <LibraryBrowser courses={courses} analyses={analyses} initialQuery={initialQuery ?? ""} />
        </div>
      </div>
    </DashboardShell>
  );
}
