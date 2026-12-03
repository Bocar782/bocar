import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DocAnswerAISchema,
  DocExercisesAISchema,
  DocPathAISchema,
  DocQuizAISchema,
} from "@/lib/expert/documents";
import { documentForAI } from "@/lib/expert/document-text";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  kind: z.enum(["question", "quiz", "exercises", "path"]),
  prompt: z.string().trim().max(1000).optional(),
});

const SYSTEM =
  "Tu aides un apprenant à maîtriser un document. Tu t'appuies uniquement sur son contenu réel, sans rien inventer. Français, tutoiement.";

// Question sur le document, ou génération d'un quiz, d'exercices ou d'un parcours.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/documents/[id]/action">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const { kind, prompt } = parsed.data;
  if (kind === "question" && !prompt) {
    return NextResponse.json({ error: "Écris ta question." }, { status: 400 });
  }

  const { data: doc } = await supabase.from("expert_documents").select("id, title, content").eq("id", id).maybeSingle();
  if (!doc) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });

  const quotaError = await consumeExpertQuota(supabase, "document_action");
  if (quotaError) return quotaError;

  const body = `Document : ${doc.title}\n\n--- DOCUMENT ---\n${documentForAI(doc.content as string)}\n--- FIN ---`;

  try {
    let result: unknown;
    if (kind === "question") {
      result = await askStructured({ system: SYSTEM, user: `${body}\n\nQuestion : ${prompt}`, schema: DocAnswerAISchema, maxTokens: 3000 });
    } else if (kind === "quiz") {
      const ai = await askStructured({ system: SYSTEM, user: `${body}\n\nCrée le quiz.${prompt ? ` Consigne : ${prompt}` : ""}`, schema: DocQuizAISchema, maxTokens: 7000 });
      result = {
        questions: ai.questions
          .filter((q) => q.choices.length >= 2 && q.answer_index >= 0 && q.answer_index < q.choices.length)
          .slice(0, 12)
          .map((q) => ({ question: q.question, choices: q.choices.slice(0, 6), answerIndex: q.answer_index, explanation: q.explanation })),
      };
    } else if (kind === "exercises") {
      const ai = await askStructured({ system: SYSTEM, user: `${body}\n\nCrée les exercices.${prompt ? ` Consigne : ${prompt}` : ""}`, schema: DocExercisesAISchema, maxTokens: 7000 });
      result = { exercises: ai.exercises.slice(0, 6) };
    } else {
      const ai = await askStructured({ system: SYSTEM, user: `${body}\n\nTransforme ce document en parcours d'apprentissage.${prompt ? ` Consigne : ${prompt}` : ""}`, schema: DocPathAISchema, maxTokens: 9000 });
      result = { title: ai.title, steps: ai.steps.slice(0, 8) };
    }

    const { data, error } = await createAdminClient()
      .from("document_outputs")
      .insert({ document_id: id, user_id: user.id, kind, prompt: prompt ?? null, result })
      .select("id, kind, prompt, result, created_at")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({
      output: { id: data.id, kind: data.kind, prompt: data.prompt, result: data.result, createdAt: data.created_at },
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
