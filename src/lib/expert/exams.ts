import { z } from "zod";

// Types partagés (client + serveur) des Examens et certificats.
export const EXAM_PASS_PERCENT = 70;
export const EXAM_DIFFICULTIES = [
  { value: "facile", label: "Facile" },
  { value: "intermediaire", label: "Intermédiaire" },
  { value: "difficile", label: "Difficile" },
] as const;
export type ExamDifficulty = (typeof EXAM_DIFFICULTIES)[number]["value"];

export const MCQ_POINTS = 1;
export const OPEN_POINTS = 2;

/** Question telle que stockée côté serveur (avec les réponses). */
export type StoredExamQuestions = {
  mcq: { question: string; choices: string[]; answerIndex: number; explanation: string }[];
  open: { question: string; expected: string }[];
};

/** Question envoyée au navigateur AVANT soumission (sans aucune réponse). */
export type PublicExamQuestions = {
  mcq: { question: string; choices: string[] }[];
  open: { question: string }[];
};

export type ExamResults = {
  mcq: { selected: number | null; correct: number; isCorrect: boolean; explanation: string }[];
  open: { answer: string; points: number; maxPoints: number; feedback: string; expected: string }[];
};

export type ExamSummary = {
  id: string;
  title: string;
  sourceKind: "topic" | "course" | "document";
  difficulty: ExamDifficulty;
  score: number | null;
  total: number | null;
  passed: boolean | null;
  createdAt: string;
  submittedAt: string | null;
};

export type Certificate = {
  id: string;
  examId: string;
  title: string;
  difficulty: string;
  scorePercent: number;
  code: string;
  issuedAt: string;
};

export function toPublicQuestions(q: StoredExamQuestions): PublicExamQuestions {
  return {
    mcq: q.mcq.map((m) => ({ question: m.question, choices: m.choices })),
    open: q.open.map((o) => ({ question: o.question })),
  };
}

export function examTotal(q: StoredExamQuestions): number {
  return q.mcq.length * MCQ_POINTS + q.open.length * OPEN_POINTS;
}

export const ExamAISchema = z.object({
  title: z.string().describe("Intitulé de l'examen."),
  mcq: z
    .array(
      z.object({
        question: z.string(),
        choices: z.array(z.string()).describe("Exactement 4 propositions plausibles."),
        answer_index: z.number().int().describe("Index (0 à 3) de la bonne réponse."),
        explanation: z.string().describe("Pourquoi c'est la bonne réponse."),
      }),
    )
    .describe("12 questions à choix multiple couvrant tout le contenu."),
  open: z
    .array(z.object({ question: z.string(), expected: z.string().describe("Éléments de réponse attendus (barème).") }))
    .describe("3 questions ouvertes courtes de mise en application."),
});

export const OpenGradingAISchema = z.object({
  grades: z
    .array(
      z.object({
        points: z.number().describe(`Points attribués de 0 à ${OPEN_POINTS} (demi-points autorisés).`),
        feedback: z.string().describe("Correction en 1 à 3 phrases : ce qui est juste, ce qui manque."),
      }),
    )
    .describe("Une note par question ouverte, dans l'ordre."),
});

export function makeCertificateCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `TVR-${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export function parseExamSummary(row: Record<string, unknown>): ExamSummary {
  return {
    id: row.id as string,
    title: row.title as string,
    sourceKind: row.source_kind as ExamSummary["sourceKind"],
    difficulty: row.difficulty as ExamDifficulty,
    score: (row.score as number | null) ?? null,
    total: (row.total as number | null) ?? null,
    passed: (row.passed as boolean | null) ?? null,
    createdAt: row.created_at as string,
    submittedAt: (row.submitted_at as string | null) ?? null,
  };
}

export function parseCertificate(row: Record<string, unknown>): Certificate {
  return {
    id: row.id as string,
    examId: row.exam_id as string,
    title: row.title as string,
    difficulty: row.difficulty as string,
    scorePercent: row.score_percent as number,
    code: row.code as string,
    issuedAt: row.issued_at as string,
  };
}
