import { NextResponse } from "next/server";
import { z } from "zod";
import { ProgramAISchema, parseGoalRow, toProgram } from "@/lib/expert/goals";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  title: z.string().trim().min(3).max(200),
  currentLevel: z.string().trim().min(2).max(300),
  deadline: z.string().trim().max(60).optional(),
});

// Crée un objectif + programme personnalisé généré par l'IA.
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Décris ton objectif et ton niveau actuel." }, { status: 400 });
  }
  const { title, currentLevel, deadline } = parsed.data;

  const quotaError = await consumeExpertQuota(supabase, "goal_program");
  if (quotaError) return quotaError;

  try {
    const ai = await askStructured({
      system:
        "Tu es un coach d'apprentissage. Tu construis des programmes réalistes, progressifs et concrets, adaptés au niveau de départ. Chaque étape a des actions mesurables (quotidiennes, hebdomadaires ou ponctuelles). Français, tutoiement.",
      user: `Objectif : ${title}\nNiveau actuel : ${currentLevel}\nÉchéance souhaitée : ${deadline || "non précisée (propose un rythme réaliste)"}\n\nConstruis le programme en 3 à 8 étapes.`,
      schema: ProgramAISchema,
      maxTokens: 6000,
    });

    const { data, error } = await createAdminClient()
      .from("goals")
      .insert({
        user_id: user.id,
        title,
        current_level: currentLevel,
        deadline: deadline || null,
        program: toProgram(ai),
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({ goal: parseGoalRow(data) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
