import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAnthropicClient } from "@/lib/anthropic/client";
import {
  CourseGenerationError,
  MIN_DIAGNOSTIC_QUESTIONS,
  buildCoursePlan,
  generateAdaptiveDiagnosticQuestion,
  generateFreeDiagnosticQuestion,
  isTopicPlausible,
} from "@/lib/courses/generate";
import {
  AnalysisSchema,
  DiagnosticAnswersSchema,
  ResearchExtractionSchema,
  ProgrammeSchema,
} from "@/lib/courses/schemas";
import { isOnFreePlan } from "@/lib/courses/plan";
import {
  consumeFreeTrial,
  FREE_COURSE_ALREADY_USED,
  FREE_TRIAL_UNAVAILABLE,
  hasUsedFreeCourse,
} from "@/lib/courses/free-trial";
import { checkRequestOrigin } from "@/lib/security/origin-check";

export const dynamic = "force-dynamic";
// Diagnostic (une question à la fois) et construction du plan (analyse +
// éventuelle recherche web + programme) : nettement plus rapide qu'une
// génération complète, mais la recherche d'exemples réels peut prendre un
// moment — marge raisonnable, bien inférieure au maxDuration=540 de la
// génération complète.
export const maxDuration = 120;

const MAX_TOPIC_LENGTH = 500;
const MAX_ADJUSTMENT_LENGTH = 500;


// Prompt 05.18.1 : le diagnostic et la construction/ajustement du plan ne
// consomment JAMAIS de réservation de quota (voir generate.ts et le
// rapport de ce prompt) — contrairement à /api/courses/generate, cette
// route n'appelle jamais reserveGenerationSlot(). Seule la génération
// complète, déclenchée APRÈS validation du plan, réserve un quota.
const QuestionBodySchema = z.object({
  action: z.literal("question"),
  topic: z.string().trim().min(1).max(MAX_TOPIC_LENGTH),
  previousAnswers: DiagnosticAnswersSchema,
});

const BuildBodySchema = z.object({
  action: z.literal("build"),
  topic: z.string().trim().min(1).max(MAX_TOPIC_LENGTH),
  diagnosticAnswers: DiagnosticAnswersSchema,
});

const AdjustBodySchema = z.object({
  action: z.literal("adjust"),
  topic: z.string().trim().min(1).max(MAX_TOPIC_LENGTH),
  diagnosticAnswers: DiagnosticAnswersSchema,
  adjustmentRequest: z.string().trim().min(1).max(MAX_ADJUSTMENT_LENGTH),
  analysis: AnalysisSchema,
  verifiedExamples: ResearchExtractionSchema.shape.examples,
  programme: ProgrammeSchema,
});

const BodySchema = z.discriminatedUnion("action", [
  QuestionBodySchema,
  BuildBodySchema,
  AdjustBodySchema,
]);

export async function POST(request: Request) {
  const originError = checkRequestOrigin(request);
  if (originError) return originError;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsedBody = BodySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const body = parsedBody.data;

  // Seule vérification de plan, lue UNE FOIS ici et réutilisée pour les 3
  // actions ci-dessous.
  const isFree = await isOnFreePlan(supabase, user.id);

  // Prompt 06.40 : le plan gratuit ne doit JAMAIS pouvoir déclencher
  // buildCoursePlan (vrai appel Claude), même par un appel direct à cette
  // route qui contournerait l'interface (qui, elle, ne propose jamais ce
  // bouton à un compte gratuit — voir course-generator.tsx,
  // `triggerFreeUpsell`). Vérifié ICI, côté serveur, pas seulement côté UI.
  // Plan gratuit (migration 0031) : le premier chapitre d'une vraie
  // formation est offert, une seule fois par compte. Le plan est construit pour
  // cette formation (jamais d'ajustement), dans la limite des essais
  // gratuits du jour. Sinon, le client affiche l'écran d'abonnement.
  if (isFree && body.action === "adjust") {
    return NextResponse.json(
      { error: "Le plan gratuit ne permet pas d'ajuster le programme. Passe au plan Pro pour continuer." },
      { status: 403 },
    );
  }
  if (isFree && body.action === "build") {
    if (await hasUsedFreeCourse(supabase, user.id)) {
      return NextResponse.json(FREE_COURSE_ALREADY_USED, { status: 403 });
    }
    const trial = await consumeFreeTrial(user.id, "plan");
    if (!trial.ok) {
      return NextResponse.json(FREE_TRIAL_UNAVAILABLE, { status: 403 });
    }
  }

  try {
    if (body.action === "question") {
      // Diagnostic adaptatif pour TOUS les plans (demande explicite : la
      // formation doit répondre précisément au besoin de la personne, ce
      // que la banque de questions figée ne permettait pas). Plan gratuit :
      // chaque question posée par l'IA compte dans un plafond quotidien
      // (consume_free_trial, kind "diagnostic", migration 0032) et seulement
      // tant que la formation gratuite n'a pas été utilisée. Au-delà, ou si
      // ce plafond n'est pas vérifiable, la banque figée (zéro appel d'IA)
      // prend le relais, comme avant.
      if (isFree) {
        if (!isTopicPlausible(body.topic)) {
          return NextResponse.json({ question: null, unclear: true });
        }
        const answered = body.previousAnswers.length;
        const useAi =
          answered > 0 &&
          !(await hasUsedFreeCourse(supabase, user.id)) &&
          (await consumeFreeTrial(user.id, "diagnostic")).ok;
        if (!useAi) {
          // Plafond atteint en plein diagnostic : assez de réponses pour une
          // formation précise, on s'arrête là plutôt que de changer de style
          // de questions.
          if (answered >= MIN_DIAGNOSTIC_QUESTIONS) return NextResponse.json({ question: null });
          const question = generateFreeDiagnosticQuestion(body.topic, body.previousAnswers);
          return NextResponse.json({ question });
        }
      }

      try {
        const client = createAnthropicClient();
        const { question, unclear } = await generateAdaptiveDiagnosticQuestion(
          client,
          body.topic,
          body.previousAnswers,
        );
        return NextResponse.json({ question, unclear });
      } catch (error) {
        // Panne passagère de l'IA en plein diagnostic : la banque figée
        // prend le relais plutôt que de bloquer la personne sur une erreur.
        console.error("Diagnostic adaptatif indisponible, banque figée utilisée :", error);
        const answered = body.previousAnswers.length;
        const question = generateFreeDiagnosticQuestion(body.topic, body.previousAnswers);
        if (!question && answered < MIN_DIAGNOSTIC_QUESTIONS) throw error;
        return NextResponse.json({ question });
      }
    }

    // Prompt 06.35 (suite à un signalement utilisateur réel : une clé
    // ANTHROPIC_API_KEY absente ou vide en production faisait planter cet
    // appel AVANT ce try/catch — exception non interceptée, renvoyée par
    // Netlify/Next.js comme une page d'erreur HTML brute au lieu d'un JSON,
    // provoquant côté navigateur "Unexpected token '<' ... is not valid
    // JSON" au lieu du message propre attendu). Création du client
    // désormais À L'INTÉRIEUR du try : toute erreur ici (y compris cette
    // variable d'environnement manquante) retombe sur le même message
    // générique ci-dessous, jamais une page brute.
    const client = createAnthropicClient();

    if (body.action === "build") {
      const plan = await buildCoursePlan(client, body.topic, {
        diagnosticAnswers: body.diagnosticAnswers,
      });
      return NextResponse.json(plan);
    }

    // action === "adjust"
    const plan = await buildCoursePlan(client, body.topic, {
      diagnosticAnswers: body.diagnosticAnswers,
      adjustmentRequest: body.adjustmentRequest,
      previousAnalysis: body.analysis,
      previousVerifiedExamples: body.verifiedExamples,
      previousProgramme: body.programme,
    });
    return NextResponse.json(plan);
  } catch (error) {
    // Même principe que /api/courses/generate (correctif E3, audit 05.16) :
    // seule une erreur explicitement conçue pour être affichée conserve
    // son message, tout le reste reste générique côté navigateur.
    const message =
      error instanceof CourseGenerationError
        ? error.message
        : "Une erreur est survenue. Réessaie dans un instant.";
    if (!(error instanceof CourseGenerationError)) {
      console.error("Erreur inattendue pendant la construction du plan :", error);
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
