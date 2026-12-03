import { z } from "zod";

// Types partagés (client + serveur) du Simulateur professionnel.
export const SIM_DOMAINS = [
  "Entrepreneuriat",
  "E-commerce",
  "Marketing",
  "Vente",
  "Négociation",
  "Gestion d'équipe",
  "Finance d'entreprise",
  "Entretien d'embauche",
] as const;

export const SIM_ROLES = ["Client", "Investisseur", "Recruteur", "Concurrent", "Collaborateur", "Fournisseur"] as const;

export const SIM_MAX_USER_TURNS = 14;

export type SimMessage = { role: "user" | "assistant"; content: string };

export type SimEvaluation = {
  score: number;
  verdict: string;
  goodDecisions: string[];
  mistakes: { what: string; why: string; better: string }[];
  advice: string[];
};

export type Simulation = {
  id: string;
  domain: string;
  aiRole: string;
  title: string;
  context: string;
  messages: SimMessage[];
  status: "in_progress" | "completed";
  evaluation: SimEvaluation | null;
  score: number | null;
  createdAt: string;
};

export const ScenarioAISchema = z.object({
  title: z.string().describe("Titre court du scénario."),
  briefing: z.string().describe("Briefing pour l'utilisateur (2e personne) : situation, enjeux, son objectif dans la simulation. 60 à 140 mots."),
  character: z.string().describe("Description privée du personnage joué par l'IA : identité, motivations, contraintes cachées, objections probables. Jamais montrée à l'utilisateur."),
  opening: z.string().describe("Première réplique du personnage, en situation, qui lance la scène."),
});

export const SimEvaluationAISchema = z.object({
  score: z.number().int().describe("Note de 0 à 100 sur la qualité des décisions et de la communication."),
  verdict: z.string().describe("Bilan global en 2 phrases."),
  good_decisions: z.array(z.string()).describe("Bonnes décisions concrètes (0 à 5)."),
  mistakes: z
    .array(z.object({ what: z.string(), why: z.string(), better: z.string() }))
    .describe("Erreurs : ce qui a été fait, pourquoi c'est une erreur, ce qu'il aurait fallu faire (0 à 5)."),
  advice: z.array(z.string()).describe("Conseils pour progresser (1 à 4)."),
});

export function parseSimulationRow(row: Record<string, unknown>): Simulation {
  return {
    id: row.id as string,
    domain: row.domain as string,
    aiRole: row.ai_role as string,
    title: row.title as string,
    context: row.context as string,
    messages: (row.messages as SimMessage[]) ?? [],
    status: row.status as Simulation["status"],
    evaluation: (row.evaluation as SimEvaluation | null) ?? null,
    score: (row.score as number | null) ?? null,
    createdAt: row.created_at as string,
  };
}

/** Version envoyée au navigateur : sans la fiche personnage cachée. */
export function publicSimulation(row: Record<string, unknown>) {
  const sim = parseSimulationRow(row);
  let briefing = "";
  try {
    briefing = (JSON.parse(sim.context) as { briefing?: string }).briefing ?? "";
  } catch {
    briefing = "";
  }
  return { ...sim, context: briefing };
}
