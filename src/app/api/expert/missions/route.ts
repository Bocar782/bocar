import { NextResponse } from "next/server";
import { z } from "zod";
import { MissionAISchema, parseMissionRow, type MissionStep } from "@/lib/expert/missions";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  skill: z.string().trim().min(3).max(200),
  level: z.string().trim().max(200).default(""),
  context: z.string().trim().max(600).default(""),
});

// Génère un projet pratique (Tavyra Missions) pour une compétence.
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Indique la compétence que tu veux maîtriser." }, { status: 400 });
  }
  const { skill, level, context } = parsed.data;

  const quotaError = await consumeExpertQuota(supabase, "mission_generate");
  if (quotaError) return quotaError;

  try {
    const ai = await askStructured({
      system:
        "Tu conçois des projets pratiques d'apprentissage par la réalisation. Chaque projet est un vrai cas concret (pas un cours) : l'apprenant produit des livrables écrits réels, étape par étape, jusqu'à une mission finale qui vérifie toutes les compétences. Consignes précises, réalistes et faisables sans budget. Français, tutoiement.",
      user: `Compétence à maîtriser : ${skill}\nNiveau actuel : ${level || "non précisé"}\nContexte personnel : ${context || "aucun"}\n\nExemple de logique attendue pour « e-commerce » : choisir un produit, étudier le marché, calculer les marges, concevoir la boutique, élaborer la stratégie marketing, puis une mission finale de synthèse.`,
      schema: MissionAISchema,
      maxTokens: 9000,
    });

    const raw = ai.steps.slice(0, 7);
    const steps: MissionStep[] = raw.map((s, i) => ({
      title: s.title,
      brief: s.brief,
      objectives: s.objectives.slice(0, 5),
      deliverable: s.deliverable,
      criteria: s.criteria.slice(0, 6),
      isFinal: i === raw.length - 1,
      status: i === 0 ? "available" : "locked",
      bestScore: null,
    }));
    if (steps.length < 2) throw new Error("Projet trop court");

    const { data, error } = await createAdminClient()
      .from("missions")
      .insert({ user_id: user.id, skill, title: ai.title, objective: ai.objective, steps })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({ mission: parseMissionRow(data) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
