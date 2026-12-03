import { z } from "zod";

// Types et calculs partagés (client + serveur) du suivi d'objectifs.
export type GoalAction = { label: string; frequency: "quotidien" | "hebdomadaire" | "ponctuel"; done: boolean };
export type GoalStep = { title: string; description: string; actions: GoalAction[] };
export type GoalProgram = { summary: string; steps: GoalStep[] };

export type Goal = {
  id: string;
  title: string;
  currentLevel: string;
  deadline: string | null;
  program: GoalProgram;
  status: "active" | "completed" | "archived";
  createdAt: string;
  updatedAt: string;
};

export function goalProgress(program: GoalProgram): number {
  const actions = program.steps.flatMap((s) => s.actions);
  if (actions.length === 0) return 0;
  return Math.round((actions.filter((a) => a.done).length / actions.length) * 100);
}

export function stepDone(step: GoalStep): boolean {
  return step.actions.length > 0 && step.actions.every((a) => a.done);
}

// Schéma demandé à l'IA (sans les états "done", ajoutés côté serveur).
export const ProgramAISchema = z.object({
  summary: z.string().describe("Résumé du programme en 2 phrases : stratégie et rythme."),
  steps: z
    .array(
      z.object({
        title: z.string(),
        description: z.string().describe("Ce que l'utilisateur accomplit dans cette étape et comment savoir qu'elle est atteinte."),
        actions: z
          .array(
            z.object({
              label: z.string().describe("Action concrète, mesurable, commençant par un verbe."),
              frequency: z.enum(["quotidien", "hebdomadaire", "ponctuel"]),
            }),
          )
          .describe("2 à 6 actions."),
      }),
    )
    .describe("3 à 8 étapes progressives."),
});

export function toProgram(ai: z.infer<typeof ProgramAISchema>, previouslyDone = new Set<string>()): GoalProgram {
  return {
    summary: ai.summary,
    steps: ai.steps.slice(0, 10).map((s) => ({
      title: s.title,
      description: s.description,
      actions: s.actions.slice(0, 8).map((a) => ({
        label: a.label,
        frequency: a.frequency,
        done: previouslyDone.has(a.label.trim().toLowerCase()),
      })),
    })),
  };
}

export function parseGoalRow(row: Record<string, unknown>): Goal {
  return {
    id: row.id as string,
    title: row.title as string,
    currentLevel: row.current_level as string,
    deadline: (row.deadline as string | null) ?? null,
    program: row.program as GoalProgram,
    status: row.status as Goal["status"],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}
