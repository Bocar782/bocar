import { NextResponse } from "next/server";
import { z } from "zod";
import {
  EvaluationAISchema,
  MISSION_PASS_SCORE,
  parseMissionRow,
  parseSubmissionRow,
  type MissionStep,
} from "@/lib/expert/missions";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  stepIndex: z.number().int().min(0),
  content: z.string().trim().min(40).max(12000),
});

// Soumet un travail : l'IA l'évalue réellement selon les critères de la
// mission. La validation (score ≥ seuil ET exigences remplies) est décidée
// ici, côté serveur — le navigateur ne peut jamais valider une étape.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/missions/[id]/submit">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ton travail doit faire au moins 40 caractères (12 000 maximum)." },
      { status: 400 },
    );
  }
  const { stepIndex, content } = parsed.data;

  const { data: row } = await supabase.from("missions").select("*").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "Projet introuvable." }, { status: 404 });
  const mission = parseMissionRow(row);
  const step = mission.steps[stepIndex];
  if (!step) return NextResponse.json({ error: "Mission introuvable." }, { status: 400 });
  if (step.status === "locked") {
    return NextResponse.json({ error: "Valide d'abord la mission précédente." }, { status: 409 });
  }

  const quotaError = await consumeExpertQuota(supabase, "mission_review");
  if (quotaError) return quotaError;

  try {
    const previous = mission.steps
      .slice(0, stepIndex)
      .map((s, i) => `${i + 1}. ${s.title}`)
      .join(" ; ");
    const evaluation = await askStructured({
      system: `Tu es un évaluateur exigeant et juste. Tu évalues un livrable écrit soumis pour une mission de projet pratique. Tu juges uniquement sur le contenu réel : un travail vague, hors sujet, incomplet ou recopiant la consigne ne peut pas dépasser 40/100. Une note ≥ ${MISSION_PASS_SCORE} signifie que la mission est réellement réussie. Corrections concrètes et utiles. Français, tutoiement.`,
      user: `Projet : ${mission.title} (compétence : ${mission.skill})\nObjectif du projet : ${mission.objective}\nMissions précédentes : ${previous || "aucune"}\n\nMission ${stepIndex + 1}${step.isFinal ? " (MISSION FINALE — vérifie l'ensemble des compétences du projet)" : ""} : ${step.title}\nConsignes : ${step.brief}\nObjectifs : ${step.objectives.join(" ; ")}\nLivrable attendu : ${step.deliverable}\nCritères : ${step.criteria.join(" ; ")}\n\n--- TRAVAIL SOUMIS ---\n${content}\n--- FIN ---`,
      schema: EvaluationAISchema,
      maxTokens: 6000,
      effort: "medium",
    });

    const score = Math.max(0, Math.min(100, Math.round(evaluation.score)));
    const validated = evaluation.meets_requirements && score >= MISSION_PASS_SCORE;

    const steps: MissionStep[] = structuredClone(mission.steps);
    steps[stepIndex].bestScore = Math.max(steps[stepIndex].bestScore ?? 0, score);
    if (validated) {
      steps[stepIndex].status = "validated";
      if (steps[stepIndex + 1] && steps[stepIndex + 1].status === "locked") steps[stepIndex + 1].status = "available";
    }
    const completed = steps.every((s) => s.status === "validated");

    const admin = createAdminClient();
    const { data: sub, error: subError } = await admin
      .from("mission_submissions")
      .insert({
        mission_id: id,
        user_id: user.id,
        step_index: stepIndex,
        content,
        evaluation: {
          score,
          verdict: evaluation.verdict,
          strengths: evaluation.strengths.slice(0, 5),
          issues: evaluation.issues.slice(0, 6),
          corrections: evaluation.corrections,
          recommendations: evaluation.recommendations.slice(0, 5),
        },
        score,
        validated,
      })
      .select("*")
      .single();
    if (subError || !sub) throw new Error(subError?.message ?? "insert");

    const { data: updated, error: upError } = await admin
      .from("missions")
      .update({
        steps,
        status: completed ? "completed" : "in_progress",
        completed_at: completed ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();
    if (upError || !updated) throw new Error(upError?.message ?? "update");

    return NextResponse.json({ mission: parseMissionRow(updated), submission: parseSubmissionRow(sub) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
