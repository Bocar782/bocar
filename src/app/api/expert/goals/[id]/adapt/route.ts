import { NextResponse } from "next/server";
import { z } from "zod";
import { ProgramAISchema, goalProgress, parseGoalRow, toProgram } from "@/lib/expert/goals";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({ note: z.string().trim().max(1000).default("") });

// Adapte le programme selon les progrès réels (actions cochées) et le
// ressenti de l'utilisateur. Les actions déjà faites restent cochées.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/goals/[id]/adapt">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  const { data: row } = await supabase.from("goals").select("*").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "Objectif introuvable." }, { status: 404 });
  const goal = parseGoalRow(row);

  const quotaError = await consumeExpertQuota(supabase, "goal_adapt");
  if (quotaError) return quotaError;

  const done = goal.program.steps.flatMap((s) => s.actions.filter((a) => a.done).map((a) => a.label));
  const todo = goal.program.steps.flatMap((s) => s.actions.filter((a) => !a.done).map((a) => a.label));

  try {
    const ai = await askStructured({
      system:
        "Tu es un coach d'apprentissage. Tu adaptes un programme existant aux résultats réels : tu gardes à l'identique (même libellé) les actions déjà réalisées, tu ajustes le rythme et la difficulté de la suite selon les progrès et le ressenti. Français, tutoiement.",
      user: `Objectif : ${goal.title}\nNiveau de départ : ${goal.currentLevel}\nAvancement : ${goalProgress(goal.program)} %\nActions réalisées : ${done.join(" | ") || "aucune"}\nActions non réalisées : ${todo.join(" | ") || "aucune"}\nRetour de l'utilisateur : ${parsed.data.note || "(aucun)"}\n\nProgramme actuel : ${JSON.stringify({ summary: goal.program.summary, steps: goal.program.steps.map((s) => ({ title: s.title, actions: s.actions.map((a) => a.label) })) })}\n\nPropose le programme adapté complet.`,
      schema: ProgramAISchema,
      maxTokens: 6000,
    });

    const program = toProgram(ai, new Set(done.map((l) => l.trim().toLowerCase())));
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("goals")
      .update({ program, status: goalProgress(program) === 100 ? "completed" : "active", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "update");
    await admin.from("goal_checkins").insert({ goal_id: id, user_id: user.id, note: parsed.data.note });
    return NextResponse.json({ goal: parseGoalRow(data) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
