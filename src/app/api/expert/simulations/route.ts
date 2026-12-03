import { NextResponse } from "next/server";
import { z } from "zod";
import { ScenarioAISchema, publicSimulation } from "@/lib/expert/simulations";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  domain: z.string().trim().min(2).max(80),
  role: z.string().trim().min(2).max(80),
  difficulty: z.enum(["facile", "intermediaire", "difficile"]).default("intermediaire"),
  situation: z.string().trim().max(600).default(""),
});

// Lance une simulation : l'IA crée un scénario réaliste et joue un rôle.
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choisis un domaine et un rôle." }, { status: 400 });
  const { domain, role, difficulty, situation } = parsed.data;

  const quotaError = await consumeExpertQuota(supabase, "simulation_start");
  if (quotaError) return quotaError;

  try {
    const scenario = await askStructured({
      system:
        "Tu conçois des simulations professionnelles réalistes pour s'entraîner. Le scénario doit obliger l'utilisateur à prendre de vraies décisions (prix, arguments, priorités, compromis), avec des enjeux concrets et chiffrés si pertinent. Français.",
      user: `Domaine : ${domain}\nRôle joué par l'IA : ${role}\nDifficulté : ${difficulty} (plus c'est difficile, plus le personnage est exigeant, sceptique ou a des contraintes cachées)\nSituation souhaitée par l'utilisateur : ${situation || "libre, choisis une situation typique et réaliste"}`,
      schema: ScenarioAISchema,
      maxTokens: 4000,
    });

    const { data, error } = await createAdminClient()
      .from("simulations")
      .insert({
        user_id: user.id,
        domain,
        ai_role: role,
        title: scenario.title,
        // Le briefing est montré ; la fiche personnage reste côté serveur.
        context: JSON.stringify({ briefing: scenario.briefing, character: scenario.character, difficulty }),
        messages: [{ role: "assistant", content: scenario.opening }],
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({ simulation: publicSimulation(data) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
