import { NextResponse } from "next/server";
import { z } from "zod";
import { goalProgress, parseGoalRow, type GoalProgram } from "@/lib/expert/goals";
import { requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BodySchema = z.union([
  z.object({ stepIndex: z.number().int().min(0), actionIndex: z.number().int().min(0), done: z.boolean() }),
  z.object({ status: z.enum(["active", "completed", "archived"]) }),
]);

// Coche/décoche une action ou change le statut d'un objectif (aucun appel IA).
export async function PATCH(request: Request, ctx: RouteContext<"/api/expert/goals/[id]">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  // Lecture via le client utilisateur (RLS) : garantit la propriété.
  const { data: row } = await supabase.from("goals").select("*").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "Objectif introuvable." }, { status: 404 });
  const goal = parseGoalRow(row);

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ("status" in parsed.data) {
    update.status = parsed.data.status;
  } else {
    const { stepIndex, actionIndex, done } = parsed.data;
    const program: GoalProgram = structuredClone(goal.program);
    const action = program.steps[stepIndex]?.actions[actionIndex];
    if (!action) return NextResponse.json({ error: "Action introuvable." }, { status: 400 });
    action.done = done;
    update.program = program;
    update.status = goalProgress(program) === 100 ? "completed" : goal.status === "completed" ? "active" : goal.status;
  }

  const { data, error } = await createAdminClient()
    .from("goals")
    .update(update)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .single();
  if (error || !data) return NextResponse.json({ error: "Mise à jour impossible." }, { status: 503 });
  return NextResponse.json({ goal: parseGoalRow(data) });
}
