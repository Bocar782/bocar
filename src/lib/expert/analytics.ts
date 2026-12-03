import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listCourses } from "@/lib/courses/persist";
import { computeCourseProgress } from "@/lib/courses/progress";
import { goalProgress, type GoalProgram } from "./goals";
import { missionProgress, type MissionEvaluation, type MissionStep } from "./missions";

// Tableau de bord intelligent : agrégats calculés UNIQUEMENT à partir des
// activités réelles de l'utilisateur (aucune donnée inventée, aucun appel IA).

export type ScorePoint = { date: string; percent: number; label: string; kind: "Examen" | "Simulation" | "Mission" };
export type Recommendation = { text: string; href: string };

export type ExpertAnalytics = {
  courses: { total: number; completed: number; inProgress: number };
  exams: { taken: number; passed: number; avgPercent: number | null; certificates: number };
  missions: { total: number; completed: number; avgProgress: number; avgScore: number | null };
  simulations: { done: number; avgScore: number | null };
  goals: { active: number; completed: number; avgProgress: number };
  acquired: string[];
  toImprove: string[];
  timeline: ScorePoint[];
  recommendations: Recommendation[];
};

const avg = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

export async function getExpertAnalytics(supabase: SupabaseClient, userId: string): Promise<ExpertAnalytics> {
  const [courses, exams, certs, missions, subs, sims, goals, mentor] = await Promise.all([
    listCourses(supabase, userId).catch(() => []),
    supabase.from("exams").select("title, score, total, passed, submitted_at").eq("user_id", userId).not("submitted_at", "is", null).then((r) => r.data ?? []),
    supabase.from("certificates").select("id", { count: "exact", head: true }).eq("user_id", userId).then((r) => r.count ?? 0),
    supabase.from("missions").select("id, skill, title, steps, status").eq("user_id", userId).then((r) => r.data ?? []),
    supabase.from("mission_submissions").select("score, validated, evaluation, created_at, mission_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(200).then((r) => r.data ?? []),
    supabase.from("simulations").select("title, domain, score, completed_at, evaluation").eq("user_id", userId).eq("status", "completed").then((r) => r.data ?? []),
    supabase.from("goals").select("id, title, program, status").eq("user_id", userId).neq("status", "archived").then((r) => r.data ?? []),
    supabase.from("mentor_profiles").select("difficulties").eq("user_id", userId).maybeSingle().then((r) => r.data),
  ]);

  const courseStatus = courses.map((c) => computeCourseProgress(c).status);
  const examPercents = exams.map((e) => (e.total ? Math.round(((e.score ?? 0) / e.total) * 100) : 0));
  const missionRows = missions.map((m) => ({ ...m, steps: m.steps as MissionStep[] }));
  const goalRows = goals.map((g) => ({ ...g, program: g.program as GoalProgram }));

  // Compétences acquises : preuves réelles uniquement.
  const acquired = new Set<string>();
  exams.filter((e) => e.passed).forEach((e) => acquired.add(e.title as string));
  missionRows.filter((m) => m.status === "completed").forEach((m) => acquired.add(m.skill as string));
  courses.filter((c, i) => courseStatus[i] === "completed").forEach((c) => acquired.add(c.title));
  sims.filter((s) => (s.score ?? 0) >= 70).forEach((s) => acquired.add(`${s.domain} (simulation)`));

  // À améliorer : examens échoués, travaux non validés, simulations faibles, difficultés repérées par le mentor.
  const toImprove = new Set<string>();
  exams.filter((e) => e.passed === false).forEach((e) => toImprove.add(e.title as string));
  sims.filter((s) => (s.score ?? 100) < 60).forEach((s) => toImprove.add(`${s.domain} : ${s.title}`));
  subs
    .filter((s) => !s.validated)
    .slice(0, 6)
    .forEach((s) => {
      const issue = (s.evaluation as MissionEvaluation | null)?.issues?.[0];
      if (issue) toImprove.add(issue);
    });
  ((mentor?.difficulties as string[] | null) ?? []).forEach((d) => toImprove.add(d));

  const timeline: ScorePoint[] = [
    ...exams.map((e, i) => ({ date: e.submitted_at as string, percent: examPercents[i], label: e.title as string, kind: "Examen" as const })),
    ...sims.map((s) => ({ date: s.completed_at as string, percent: s.score ?? 0, label: s.title as string, kind: "Simulation" as const })),
    ...subs.map((s) => ({ date: s.created_at as string, percent: s.score as number, label: missionRows.find((m) => m.id === s.mission_id)?.title ?? "Mission", kind: "Mission" as const })),
  ]
    .filter((p) => p.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-20);

  // Recommandations : règles simples sur les données réelles.
  const recommendations: Recommendation[] = [];
  const failed = exams.find((e) => e.passed === false);
  if (failed) recommendations.push({ text: `Repasse l'examen « ${failed.title} » après avoir revu les corrections.`, href: "/dashboard/expert/examens" });
  const openMission = missionRows.find((m) => m.status === "in_progress");
  if (openMission) recommendations.push({ text: `Continue ton projet « ${openMission.title} » (${missionProgress(openMission)} % accompli).`, href: "/dashboard/expert/missions" });
  const lowGoal = goalRows.find((g) => g.status === "active" && goalProgress(g.program) < 50);
  if (lowGoal) recommendations.push({ text: `Avance sur ton objectif « ${lowGoal.title} » : coche tes actions de la semaine.`, href: "/dashboard/expert/objectifs" });
  const inProgressCourse = courses.find((c, i) => courseStatus[i] === "in_progress");
  if (inProgressCourse) recommendations.push({ text: `Termine la formation « ${inProgressCourse.title} », puis valide-la par un examen.`, href: `/dashboard/formations/${inProgressCourse.id}` });
  if (sims.length === 0) recommendations.push({ text: "Lance une première simulation pour t'entraîner en situation réelle.", href: "/dashboard/expert/simulateur" });
  if (exams.length === 0 && courses.length > 0) recommendations.push({ text: "Passe un examen sur une de tes formations pour mesurer ce que tu as retenu.", href: "/dashboard/expert/examens" });
  if (toImprove.size > 0) recommendations.push({ text: "Demande à ton mentor un exercice ciblé sur tes points à travailler.", href: "/dashboard/expert/mentor" });

  const missionScores = subs.map((s) => s.score as number);
  return {
    courses: {
      total: courses.length,
      completed: courseStatus.filter((s) => s === "completed").length,
      inProgress: courseStatus.filter((s) => s === "in_progress").length,
    },
    exams: { taken: exams.length, passed: exams.filter((e) => e.passed).length, avgPercent: avg(examPercents), certificates: certs },
    missions: {
      total: missionRows.length,
      completed: missionRows.filter((m) => m.status === "completed").length,
      avgProgress: avg(missionRows.map(missionProgress)) ?? 0,
      avgScore: avg(missionScores),
    },
    simulations: { done: sims.length, avgScore: avg(sims.map((s) => s.score ?? 0)) },
    goals: {
      active: goalRows.filter((g) => g.status === "active").length,
      completed: goalRows.filter((g) => g.status === "completed").length,
      avgProgress: avg(goalRows.map((g) => goalProgress(g.program))) ?? 0,
    },
    acquired: [...acquired].slice(0, 12),
    toImprove: [...toImprove].slice(0, 10),
    timeline,
    recommendations: recommendations.slice(0, 5),
  };
}

