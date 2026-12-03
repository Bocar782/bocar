import { NextResponse } from "next/server";
import { z } from "zod";
import { getCourseById } from "@/lib/courses/persist";
import { documentForAI } from "@/lib/expert/document-text";
import { ExamAISchema, examTotal, toPublicQuestions, type StoredExamQuestions } from "@/lib/expert/exams";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  sourceKind: z.enum(["topic", "course", "document"]),
  topic: z.string().trim().max(200).optional(),
  sourceId: z.string().uuid().optional(),
  difficulty: z.enum(["facile", "intermediaire", "difficile"]),
});

const DIFFICULTY_HINT = {
  facile: "niveau découverte : notions essentielles, formulations directes",
  intermediaire: "niveau confirmé : compréhension et application, quelques pièges",
  difficile: "niveau expert : cas complexes, raisonnement, distracteurs proches",
} as const;

// Génère un examen (questions stockées côté serveur ; le navigateur ne
// reçoit jamais les réponses avant d'avoir soumis sa copie).
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const { sourceKind, topic, sourceId, difficulty } = parsed.data;

  // Contenu de référence, relu côté serveur (RLS : uniquement ce qui appartient à l'utilisateur).
  let sourceTitle = "";
  let sourceContent = "";
  if (sourceKind === "topic") {
    if (!topic || topic.length < 3) return NextResponse.json({ error: "Indique le sujet de l'examen." }, { status: 400 });
    sourceTitle = topic;
  } else if (sourceKind === "course") {
    if (!sourceId) return NextResponse.json({ error: "Choisis une formation." }, { status: 400 });
    const course = await getCourseById(supabase, sourceId).catch(() => null);
    if (!course) return NextResponse.json({ error: "Formation introuvable." }, { status: 404 });
    sourceTitle = course.title;
    sourceContent = course.chapters.map((c) => `## ${c.title}\n${c.explanation}`).join("\n\n");
  } else {
    if (!sourceId) return NextResponse.json({ error: "Choisis un document." }, { status: 400 });
    const { data: doc } = await supabase.from("expert_documents").select("title, content").eq("id", sourceId).maybeSingle();
    if (!doc) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
    sourceTitle = doc.title as string;
    sourceContent = doc.content as string;
  }

  const quotaError = await consumeExpertQuota(supabase, "exam_generate");
  if (quotaError) return quotaError;

  try {
    const ai = await askStructured({
      system:
        "Tu conçois des examens de certification rigoureux et justes. Questions claires, sans ambiguïté, une seule bonne réponse par QCM, couvrant l'ensemble du contenu. Français.",
      user: `Sujet de l'examen : ${sourceTitle}\nDifficulté : ${difficulty} (${DIFFICULTY_HINT[difficulty]})\n${sourceContent ? `\nContenu de référence (les questions doivent porter dessus) :\n${documentForAI(sourceContent, 40_000)}` : "\nAppuie-toi sur les connaissances de référence reconnues du sujet."}`,
      schema: ExamAISchema,
      maxTokens: 12000,
    });

    const questions: StoredExamQuestions = {
      mcq: ai.mcq
        .filter((q) => q.choices.length >= 2 && q.answer_index >= 0 && q.answer_index < q.choices.length)
        .slice(0, 15)
        .map((q) => ({ question: q.question, choices: q.choices.slice(0, 6), answerIndex: q.answer_index, explanation: q.explanation })),
      open: ai.open.slice(0, 4).map((q) => ({ question: q.question, expected: q.expected })),
    };
    if (questions.mcq.length < 5) throw new Error("Examen incomplet");

    const { data, error } = await createAdminClient()
      .from("exams")
      .insert({
        user_id: user.id,
        title: ai.title.slice(0, 200),
        source_kind: sourceKind,
        source_id: sourceKind === "topic" ? null : sourceId,
        difficulty,
        questions,
        total: examTotal(questions),
      })
      .select("id, title, difficulty, created_at")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({
      exam: { id: data.id, title: data.title, difficulty: data.difficulty, questions: toPublicQuestions(questions) },
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
