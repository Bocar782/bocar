import { redirect } from "next/navigation";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Callout } from "@/components/ui/callout";
import { getDashboardStats } from "@/lib/dashboard/stats";
import { getPlanTier } from "@/lib/courses/plan";
import { listCourses } from "@/lib/courses/persist";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

// Prompt 06.4 : le tableau de bord s'affiche désormais TOUJOURS, y compris
// sans aucune formation générée — à 0, chaque stat reste une vraie valeur
// (jamais masquée derrière un unique écran "bibliothèque vide"). Seule la
// section "Formations récentes" affiche un message compact à la place de
// la liste quand elle est vide, plutôt qu'un gros bloc occupant toute la
// page.

const RECENT_COURSES_LIMIT = 6;

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Si la migration SQL n'a pas encore été appliquée côté Supabase, ne pas
  // faire planter tout le dashboard : l'utilisateur voit juste des stats
  // vides par défaut.
  const [courses, tier] = await Promise.all([
    listCourses(supabase, user.id).catch(() => []),
    getPlanTier(supabase, user.id).catch(() => "free" as const),
  ]);
  const locked = tier === "free";

  // Retour d'un paiement (ancien lien de retour Stripe `?upgraded=1`) alors
  // que l'accès n'est pas encore débloqué : /checkout/retour vérifie le
  // paiement directement auprès de Stripe et l'active.
  if (searchParams?.upgraded === "1" && locked) {
    redirect("/checkout/retour");
  }
  const justActivated = !locked && (searchParams?.abonnement === "actif" || searchParams?.upgraded === "1");

  const stats = await getDashboardStats(supabase, user.id, courses).catch(() => ({
    totalCourses: courses.length,
    completedCourses: 0,
    inProgressCourses: 0,
    avgProgressPercent: 0,
    quizzesCompleted: 0,
    avgQuizScorePercent: null,
    activeDayStreak: 0,
    activityByDay: [],
    recentActivity: [],
    coursesCreatedThisWeek: 0,
    courseCountSeries: [],
    quizScoreSeries: [],
    quizScoreTrend: null,
    estimatedReadingMinutesTotal: 0,
  }));

  const recentCourses = [...courses]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, RECENT_COURSES_LIMIT);

  const username =
    typeof user.user_metadata?.username === "string" ? user.user_metadata.username.trim() : "";
  const firstName = username || (user.email?.split("@")[0] ?? "");

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro={!locked} isExpert={tier === "expert"} onSignOut={signOut}>
      {justActivated && (
        <Callout tone="success" role="status" className="mx-auto mb-6 w-full max-w-6xl">
          Ton abonnement {tier === "expert" ? "Expert" : "Pro"} est actif. Merci ! Tout est débloqué, tu
          peux créer ta formation dès maintenant.
        </Callout>
      )}
      <DashboardOverview
        stats={stats}
        recentCourses={recentCourses}
        locked={locked}
        firstName={firstName}
      />
    </DashboardShell>
  );
}
