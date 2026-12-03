import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { createAnthropicClient } from "@/lib/anthropic/client";
import { AI_MODEL } from "@/lib/anthropic/model";
import { getPlanTier } from "@/lib/courses/plan";
import { isOfflineAI } from "@/lib/courses/offline";
import { checkRequestOrigin } from "@/lib/security/origin-check";
import { createClient } from "@/lib/supabase/server";

// Briques communes à toutes les routes API du plan Expert :
// 1. authentification + vérification du palier Expert côté serveur ;
// 2. consommation atomique du quota (RPC consume_expert_quota, 0027) ;
// 3. appels IA (toujours AI_MODEL, Haiku 5.5 par défaut).

export type ExpertQuotaFeature =
  | "mentor_message"
  | "voice_message"
  | "simulation_start"
  | "simulation_turn"
  | "document_upload"
  | "document_action"
  | "exam_generate"
  | "mission_generate"
  | "mission_review"
  | "goal_program"
  | "goal_adapt";

export type ExpertContext = { supabase: SupabaseClient; user: User };

/**
 * Vérifie l'origine, l'authentification et le palier Expert. Renvoie soit le
 * contexte, soit la réponse d'erreur à renvoyer telle quelle (401/403).
 */
export async function requireExpert(
  request: Request,
): Promise<{ ok: true; ctx: ExpertContext } | { ok: false; response: NextResponse }> {
  const originError = checkRequestOrigin(request);
  if (originError) return { ok: false, response: originError };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "Non authentifié." }, { status: 401 }) };
  }

  const tier = await getPlanTier(supabase, user.id).catch(() => "free" as const);
  if (tier !== "expert") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Cette fonctionnalité est réservée au plan Expert.", code: "expert_required" },
        { status: 403 },
      ),
    };
  }
  return { ok: true, ctx: { supabase, user } };
}

/**
 * Consomme une unité de quota. Renvoie `null` si c'est accordé, sinon la
 * réponse d'erreur (429 quota atteint, 403 non Expert, 503 indisponible).
 * À appeler juste AVANT l'appel IA, après toutes les validations.
 */
export async function consumeExpertQuota(
  supabase: SupabaseClient,
  feature: ExpertQuotaFeature,
): Promise<NextResponse | null> {
  const { data, error } = await supabase
    .rpc("consume_expert_quota", { p_feature: feature })
    .single<{ ok: boolean; reason: string; used_count: number; limit_count: number }>();

  if (error || !data) {
    return NextResponse.json(
      { error: "Impossible de vérifier ton quota pour le moment. Réessaie dans un instant." },
      { status: 503 },
    );
  }
  if (data.ok) return null;
  if (data.reason === "not_expert") {
    return NextResponse.json(
      { error: "Cette fonctionnalité est réservée au plan Expert.", code: "expert_required" },
      { status: 403 },
    );
  }
  return NextResponse.json(
    {
      error: `Tu as atteint la limite de ${data.limit_count} utilisations ce mois-ci pour cette fonctionnalité. Elle se réinitialise au renouvellement de ton abonnement.`,
      code: "quota_exceeded",
    },
    { status: 429 },
  );
}

export class ExpertAIError extends Error {}

function assertOnline() {
  if (isOfflineAI()) {
    throw new ExpertAIError("Mode test actif : les fonctionnalités Expert nécessitent l'IA réelle.");
  }
}

/** Appel IA à sortie structurée (validée par Zod). */
export async function askStructured<Schema extends z.ZodType>(args: {
  system: string;
  user: string;
  schema: Schema;
  maxTokens: number;
  effort?: "low" | "medium" | "high";
  client?: Anthropic;
}): Promise<z.infer<Schema>> {
  assertOnline();
  const client = args.client ?? createAnthropicClient();
  const response = await client.messages.parse({
    model: AI_MODEL,
    max_tokens: args.maxTokens,
    system: args.system,
    messages: [{ role: "user", content: args.user }],
    output_config: {
      format: zodOutputFormat(args.schema),
      effort: args.effort ?? "low",
    },
  });
  if (response.stop_reason === "max_tokens") {
    throw new ExpertAIError("Réponse trop longue, réessaie avec une demande plus précise.");
  }
  if (!response.parsed_output) {
    throw new ExpertAIError("Réponse de l'IA non conforme, réessaie.");
  }
  return response.parsed_output;
}

/** Appel IA conversationnel (texte libre). */
export async function askText(args: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
  effort?: "low" | "medium" | "high";
}): Promise<string> {
  assertOnline();
  const client = createAnthropicClient();
  const response = await client.messages.create({
    model: AI_MODEL,
    max_tokens: args.maxTokens,
    system: args.system,
    messages: args.messages,
    output_config: { effort: args.effort ?? "low" },
  });
  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
  if (!text) throw new ExpertAIError("L'IA n'a pas renvoyé de réponse, réessaie.");
  return text;
}

/** Message d'erreur sûr pour le navigateur (jamais de détail interne). */
export function aiErrorResponse(error: unknown): NextResponse {
  const message =
    error instanceof ExpertAIError
      ? error.message
      : "Une erreur est survenue avec l'IA. Réessaie dans un instant.";
  console.error("[expert] erreur IA", error instanceof Error ? error.message : error);
  return NextResponse.json({ error: message }, { status: 502 });
}
