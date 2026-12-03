import { NextResponse } from "next/server";
import { z } from "zod";
import {
  EXAM_PASS_PERCENT,
  MCQ_POINTS,
  OPEN_POINTS,
  OpenGradingAISchema,
  makeCertificateCode,
  parseCertificate,
  type ExamResults,
  type StoredExamQuestions,
} from "@/lib/expert/exams";
import { aiErrorResponse, askStructured, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  mcq: z.array(z.number().int().min(-1).max(10)).max(20),
  open: z.array(z.string().max(3000)).max(5),
});

// Corrige la copie (QCM côté serveur, questions ouvertes par l'IA), attribue
// la note finale et délivre un certificat en cas de réussite. Une copie ne
// peut être soumise qu'une seule fois.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/exams/[id]/submit">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Copie invalide." }, { status: 400 });

  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Examen introuvable." }, { status: 404 });
  if (exam.submitted_at) return NextResponse.json({ error: "Cette copie a déjà été corrigée." }, { status: 409 });

  const questions = exam.questions as StoredExamQuestions;
  const mcqResults = questions.mcq.map((q, i) => {
    const selected = parsed.data.mcq[i];
    const sel = typeof selected === "number" && selected >= 0 ? selected : null;
    return { selected: sel, correct: q.answerIndex, isCorrect: sel === q.answerIndex, explanation: q.explanation };
  });

  try {
    let openResults: ExamResults["open"] = [];
    if (questions.open.length > 0) {
      const answers = questions.open.map((q, i) => (parsed.data.open[i] ?? "").trim());
      if (answers.every((a) => a.length === 0)) {
        openResults = questions.open.map((q) => ({ answer: "", points: 0, maxPoints: OPEN_POINTS, feedback: "Pas de réponse.", expected: q.expected }));
      } else {
        const grading = await askStructured({
          system: `Tu corriges des réponses ouvertes d'examen avec un barème strict et juste, de 0 à ${OPEN_POINTS} points chacune. Une réponse vide ou hors sujet vaut 0. Français, tutoiement.`,
          user: questions.open
            .map((q, i) => `Question ${i + 1} : ${q.question}\nAttendu : ${q.expected}\nRéponse de l'apprenant : ${answers[i] || "(vide)"}`)
            .join("\n\n"),
          schema: OpenGradingAISchema,
          maxTokens: 4000,
        });
        openResults = questions.open.map((q, i) => {
          const g = grading.grades[i];
          const points = answers[i] ? Math.max(0, Math.min(OPEN_POINTS, Math.round((g?.points ?? 0) * 2) / 2)) : 0;
          return { answer: answers[i], points, maxPoints: OPEN_POINTS, feedback: g?.feedback ?? "", expected: q.expected };
        });
      }
    }

    const score = mcqResults.filter((r) => r.isCorrect).length * MCQ_POINTS + openResults.reduce((s, r) => s + r.points, 0);
    const total = questions.mcq.length * MCQ_POINTS + questions.open.length * OPEN_POINTS;
    const percent = total > 0 ? Math.round((score / total) * 100) : 0;
    const passed = percent >= EXAM_PASS_PERCENT;
    const results: ExamResults = { mcq: mcqResults, open: openResults };

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("exams")
      .update({ answers: parsed.data, results, score, total, passed, submitted_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .is("submitted_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) return NextResponse.json({ error: "Cette copie a déjà été corrigée." }, { status: 409 });

    let certificate = null;
    if (passed) {
      const { data: cert } = await admin
        .from("certificates")
        .insert({
          user_id: user.id,
          exam_id: id,
          title: exam.title,
          difficulty: exam.difficulty,
          score_percent: percent,
          code: makeCertificateCode(),
        })
        .select("*")
        .single();
      certificate = cert ? parseCertificate(cert) : null;
    }

    return NextResponse.json({ score, total, percent, passed, results, certificate });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
