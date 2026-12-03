import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import { listCourses } from "@/lib/courses/persist";
import {
  parseCertificate,
  parseExamSummary,
  toPublicQuestions,
  type ExamResults,
  type StoredExamQuestions,
} from "@/lib/expert/exams";
import { getExpertFeature } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { ExamsClient, type ExamView } from "./exams-client";

export default async function ExamsPage() {
  const feature = getExpertFeature("examens");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const [{ data: examRows }, { data: certRows }, courses, { data: docRows }] = await Promise.all([
    supabase.from("exams").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(40),
    supabase.from("certificates").select("*").eq("user_id", user.id).order("issued_at", { ascending: false }),
    listCourses(supabase, user.id).catch(() => []),
    supabase.from("expert_documents").select("id, title").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
  ]);

  // Les réponses ne quittent le serveur qu'une fois la copie corrigée.
  const exams: ExamView[] = (examRows ?? []).map((row) => {
    const questions = row.questions as StoredExamQuestions;
    const submitted = Boolean(row.submitted_at);
    return {
      ...parseExamSummary(row),
      publicQuestions: submitted ? null : toPublicQuestions(questions),
      review: submitted && row.results ? { questions, results: row.results as ExamResults } : null,
    };
  });

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Examens et certifications</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <ExamsClient
            initialExams={exams}
            certificates={(certRows ?? []).map(parseCertificate)}
            courses={courses.map((c) => ({ id: c.id, title: c.title }))}
            documents={(docRows ?? []).map((d) => ({ id: d.id as string, title: d.title as string }))}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
