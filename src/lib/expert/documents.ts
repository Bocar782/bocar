import { z } from "zod";

// Types partagés (client + serveur) des Documents IA.
export const DOC_MAX_BYTES = 4 * 1024 * 1024; // 4 Mo (limite de taille des requêtes de l'hébergeur)
export const DOC_ACCEPT = ".pdf,.txt,.md,.csv,.docx";

export type DocAnalysis = {
  summary: string;
  keyPoints: string[];
  concepts: { term: string; definition: string }[];
  suggestedQuestions: string[];
};

export type DocQuizQuestion = { question: string; choices: string[]; answerIndex: number; explanation: string };

export type DocOutput =
  | { id: string; kind: "question"; prompt: string; result: { answer: string; excerpts: string[] }; createdAt: string }
  | { id: string; kind: "quiz"; prompt: string | null; result: { questions: DocQuizQuestion[] }; createdAt: string }
  | {
      id: string;
      kind: "exercises";
      prompt: string | null;
      result: { exercises: { title: string; instructions: string; solution: string }[] };
      createdAt: string;
    }
  | {
      id: string;
      kind: "path";
      prompt: string | null;
      result: { title: string; steps: { title: string; objective: string; content: string; practice: string }[] };
      createdAt: string;
    };

export type ExpertDocument = {
  id: string;
  title: string;
  fileName: string;
  charCount: number;
  analysis: DocAnalysis | null;
  createdAt: string;
};

export const DocAnalysisAISchema = z.object({
  title: z.string().describe("Titre clair du document."),
  summary: z.string().describe("Résumé fidèle et structuré du document, 120 à 250 mots."),
  key_points: z.array(z.string()).describe("5 à 10 informations essentielles extraites du document."),
  concepts: z.array(z.object({ term: z.string(), definition: z.string() })).describe("3 à 8 notions clés et leur définition selon le document."),
  suggested_questions: z.array(z.string()).describe("3 questions pertinentes à poser sur ce document."),
});

export const DocAnswerAISchema = z.object({
  answer: z.string().describe("Réponse fondée uniquement sur le document ; si l'information n'y est pas, le dire clairement."),
  excerpts: z.array(z.string()).describe("1 à 3 courts extraits du document qui justifient la réponse (citations exactes)."),
});

export const DocQuizAISchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string(),
        choices: z.array(z.string()).describe("Exactement 4 propositions."),
        answer_index: z.number().int().describe("Index (0 à 3) de la bonne réponse."),
        explanation: z.string(),
      }),
    )
    .describe("8 questions portant sur le contenu réel du document, de difficulté progressive."),
});

export const DocExercisesAISchema = z.object({
  exercises: z
    .array(z.object({ title: z.string(), instructions: z.string(), solution: z.string().describe("Corrigé détaillé.") }))
    .describe("3 à 5 exercices pratiques fondés sur le document."),
});

export const DocPathAISchema = z.object({
  title: z.string(),
  steps: z
    .array(
      z.object({
        title: z.string(),
        objective: z.string(),
        content: z.string().describe("Explication pédagogique de l'étape (100 à 220 mots), tirée du document."),
        practice: z.string().describe("Activité courte pour s'entraîner."),
      }),
    )
    .describe("4 à 7 étapes progressives pour maîtriser le contenu du document."),
});
