import { NextResponse } from "next/server";
import { SimEvaluationAISchema, parseSimulationRow, publicSimulation } from "@/lib/expert/simulations";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Termine la simulation : l'IA analyse les décisions et attribue une note.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/simulations/[id]/end">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const { data: row } = await supabase.from("simulations").select("*").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "Simulation introuvable." }, { status: 404 });
  const sim = parseSimulationRow(row);
  if (sim.status === "completed") return NextResponse.json({ simulation: publicSimulation(row) });
  if (!sim.messages.some((m) => m.role === "user")) {
    return NextResponse.json({ error: "Réponds au moins une fois avant de terminer la simulation." }, { status: 409 });
  }

  const quotaError = await consumeExpertQuota(supabase, "simulation_turn");
  if (quotaError) return quotaError;

  const { briefing, character, difficulty } = JSON.parse(sim.context) as {
    briefing: string;
    character: string;
    difficulty: string;
  };
  const transcript = sim.messages
    .map((m) => `${m.role === "user" ? "UTILISATEUR" : sim.aiRole.toUpperCase()} : ${m.content}`)
    .join("\n");

  try {
    const ev = await askStructured({
      system:
        "Tu es un coach professionnel expérimenté. Tu évalues la performance de l'utilisateur dans une simulation : qualité des décisions, argumentation, écoute, gestion des objections, résultat obtenu. Note juste et exigeante, erreurs expliquées concrètement. Français, tutoiement.",
      user: `Domaine : ${sim.domain} — l'IA jouait : ${sim.aiRole} (difficulté ${difficulty})\nBriefing de l'utilisateur : ${briefing}\nFiche du personnage : ${character}\n\nTranscription :\n${transcript}`,
      schema: SimEvaluationAISchema,
      maxTokens: 5000,
      effort: "medium",
    });
    const score = Math.max(0, Math.min(100, Math.round(ev.score)));
    const evaluation = {
      score,
      verdict: ev.verdict,
      goodDecisions: ev.good_decisions.slice(0, 6),
      mistakes: ev.mistakes.slice(0, 6),
      advice: ev.advice.slice(0, 5),
    };
    const { data, error } = await createAdminClient()
      .from("simulations")
      .update({ status: "completed", evaluation, score, completed_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "update");
    return NextResponse.json({ simulation: publicSimulation(data) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
