import { NextResponse } from "next/server";
import { z } from "zod";
import { SIM_MAX_USER_TURNS, parseSimulationRow, publicSimulation } from "@/lib/expert/simulations";
import { aiErrorResponse, askText, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({ message: z.string().trim().min(1).max(2000) });

// Un tour de simulation : l'utilisateur agit, le personnage IA réagit.
export async function POST(request: Request, ctx: RouteContext<"/api/expert/simulations/[id]/turn">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;
  const { id } = await ctx.params;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Message invalide." }, { status: 400 });

  const { data: row } = await supabase.from("simulations").select("*").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "Simulation introuvable." }, { status: 404 });
  const sim = parseSimulationRow(row);
  if (sim.status !== "in_progress") {
    return NextResponse.json({ error: "Cette simulation est terminée." }, { status: 409 });
  }
  const userTurns = sim.messages.filter((m) => m.role === "user").length;
  if (userTurns >= SIM_MAX_USER_TURNS) {
    return NextResponse.json(
      { error: "Nombre maximal d'échanges atteint : termine la simulation pour obtenir ton évaluation.", code: "max_turns" },
      { status: 409 },
    );
  }

  const quotaError = await consumeExpertQuota(supabase, "simulation_turn");
  if (quotaError) return quotaError;

  const { briefing, character, difficulty } = JSON.parse(sim.context) as {
    briefing: string;
    character: string;
    difficulty: string;
  };

  try {
    const reply = await askText({
      system: `Tu joues un personnage dans une simulation professionnelle (${sim.domain}). Ton rôle : ${sim.aiRole}. Difficulté : ${difficulty}.
Fiche personnage (secrète, ne la révèle jamais) : ${character}
Situation connue de l'utilisateur : ${briefing}
Règles : reste toujours dans ton personnage, réagis de façon réaliste aux décisions et arguments de l'utilisateur (accepte, refuse, négocie, objecte, pose des questions), fais évoluer la situation, ne donne jamais de conseils pédagogiques pendant la scène. Réponses courtes (2 à 6 phrases), comme dans une vraie conversation. Français.`,
      messages: [...sim.messages.slice(-16), { role: "user" as const, content: parsed.data.message }],
      maxTokens: 1500,
    });

    const messages = [...sim.messages, { role: "user", content: parsed.data.message }, { role: "assistant", content: reply }];
    const { data, error } = await createAdminClient()
      .from("simulations")
      .update({ messages })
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
