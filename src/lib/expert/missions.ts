import { z } from "zod";

// Types partagés (client + serveur) des Missions pratiques.
export type MissionStepStatus = "locked" | "available" | "validated";

export type MissionStep = {
  title: string;
  brief: string;
  objectives: string[];
  deliverable: string;
  criteria: string[];
  isFinal: boolean;
  status: MissionStepStatus;
  bestScore: number | null;
};

export type Mission = {
  id: string;
  skill: string;
  title: string;
  objective: string;
  steps: MissionStep[];
  status: "in_progress" | "completed";
  createdAt: string;
  completedAt: string | null;
};

export type MissionEvaluation = {
  score: number;
  verdict: string;
  strengths: string[];
  issues: string[];
  corrections: string;
  recommendations: string[];
};

export type MissionSubmission = {
  id: string;
  stepIndex: number;
  content: string;
  evaluation: MissionEvaluation;
  score: number;
  validated: boolean;
  createdAt: string;
};

/** Seuil de validation d'une étape (décidé côté serveur, jamais par le client). */
export const MISSION_PASS_SCORE = 70;

export function missionProgress(mission: Pick<Mission, "steps">): number {
  if (mission.steps.length === 0) return 0;
  return Math.round((mission.steps.filter((s) => s.status === "validated").length / mission.steps.length) * 100);
}

export const MissionAISchema = z.object({
  title: z.string().describe("Nom accrocheur du projet."),
  objective: z.string().describe("Objectif concret et mesurable du projet complet, en 1 à 2 phrases."),
  steps: z
    .array(
      z.object({
        title: z.string(),
        brief: z.string().describe("Consignes détaillées et concrètes (ce qu'il faut faire, comment, avec quels outils/méthodes). 80 à 180 mots."),
        objectives: z.array(z.string()).describe("2 à 4 objectifs à atteindre dans cette mission."),
        deliverable: z.string().describe("Le travail précis à soumettre par écrit (ex. tableau de marges, analyse de marché, plan d'action)."),
        criteria: z.array(z.string()).describe("3 à 5 critères d'évaluation objectifs."),
      }),
    )
    .describe("4 à 6 missions progressives ; la dernière est la mission finale qui vérifie l'ensemble des compétences."),
});

export const EvaluationAISchema = z.object({
  score: z.number().int().describe("Note de 0 à 100, stricte et justifiée par les critères."),
  meets_requirements: z.boolean().describe("Vrai seulement si le livrable répond réellement à la consigne et aux critères."),
  verdict: z.string().describe("Appréciation globale en 1 à 2 phrases."),
  strengths: z.array(z.string()).describe("Points forts concrets (0 à 4)."),
  issues: z.array(z.string()).describe("Erreurs ou manques précis (0 à 5)."),
  corrections: z.string().describe("Corrections détaillées : ce qu'il faut changer et comment, avec un exemple si utile."),
  recommendations: z.array(z.string()).describe("1 à 4 recommandations pour progresser."),
});

export function parseMissionRow(row: Record<string, unknown>): Mission {
  return {
    id: row.id as string,
    skill: row.skill as string,
    title: row.title as string,
    objective: row.objective as string,
    steps: row.steps as MissionStep[],
    status: row.status as Mission["status"],
    createdAt: row.created_at as string,
    completedAt: (row.completed_at as string | null) ?? null,
  };
}

export function parseSubmissionRow(row: Record<string, unknown>): MissionSubmission {
  return {
    id: row.id as string,
    stepIndex: row.step_index as number,
    content: row.content as string,
    evaluation: row.evaluation as MissionEvaluation,
    score: row.score as number,
    validated: row.validated as boolean,
    createdAt: row.created_at as string,
  };
}
