// Catalogue des fonctionnalités du plan Expert (24,99 €/mois) — utilisé par
// la navigation, la page verrouillée (utilisateurs non Expert) et la page
// Tarifs. Aucune donnée sensible : importable côté client.

export type ExpertFeatureSlug =
  | "mentor"
  | "simulateur"
  | "documents"
  | "examens"
  | "missions"
  | "analytique"
  | "vocal"
  | "objectifs";

export type ExpertFeature = {
  slug: ExpertFeatureSlug;
  label: string;
  href: string;
  tagline: string;
  description: string;
  benefits: readonly string[];
};

export const EXPERT_FEATURES: readonly ExpertFeature[] = [
  {
    slug: "mentor",
    label: "Mentor IA",
    href: "/dashboard/expert/mentor",
    tagline: "Un mentor personnel qui te connaît et te fait progresser.",
    description:
      "Discute librement avec ton mentor. Il connaît tes objectifs, garde en mémoire l'essentiel de vos échanges, repère tes difficultés et te propose des conseils et exercices adaptés à ton niveau.",
    benefits: [
      "Mémoire de tes objectifs, de ton niveau et de tes difficultés",
      "Conseils et exercices personnalisés",
      "Réponses adaptées à ta progression réelle",
    ],
  },
  {
    slug: "simulateur",
    label: "Simulateur pro",
    href: "/dashboard/expert/simulateur",
    tagline: "Entraîne-toi en situation réelle, sans risque.",
    description:
      "Lance une simulation professionnelle (vente, négociation, e-commerce, marketing, gestion…). L'IA joue un client, un investisseur, un recruteur ou un concurrent. Tu prends les décisions, puis tu reçois une évaluation détaillée.",
    benefits: [
      "Scénarios réalistes dans de nombreux domaines",
      "L'IA joue le rôle de ton choix",
      "Note finale, erreurs expliquées et axes de progrès",
    ],
  },
  {
    slug: "documents",
    label: "Documents IA",
    href: "/dashboard/expert/documents",
    tagline: "Transforme tes documents en savoir maîtrisé.",
    description:
      "Importe un PDF ou un fichier texte : Tavyra en extrait l'essentiel, répond à tes questions, le résume et le transforme en parcours d'apprentissage, quiz et exercices.",
    benefits: [
      "Analyse réelle du contenu (PDF, TXT, Markdown, CSV)",
      "Questions-réponses sur ton document",
      "Résumé, parcours, quiz et exercices générés",
    ],
  },
  {
    slug: "examens",
    label: "Examens",
    href: "/dashboard/expert/examens",
    tagline: "Prouve ce que tu sais, obtiens ton certificat.",
    description:
      "Passe des examens complets sur un sujet, une formation ou un document, avec plusieurs niveaux de difficulté. Correction automatique, note finale, explications, et certificat Tavyra en cas de réussite.",
    benefits: [
      "3 niveaux de difficulté",
      "Correction détaillée et note finale",
      "Certificat Tavyra vérifiable après réussite",
    ],
  },
  {
    slug: "missions",
    label: "Missions",
    href: "/dashboard/expert/missions",
    tagline: "Apprends en réalisant un vrai projet.",
    description:
      "Choisis une compétence : Tavyra te construit un projet pratique en plusieurs missions, avec consignes, livrables à soumettre et évaluation IA de chaque travail, jusqu'à une mission finale.",
    benefits: [
      "Projet concret découpé en missions",
      "Chaque travail réellement évalué par l'IA",
      "Corrections, recommandations et suivi d'avancement",
    ],
  },
  {
    slug: "analytique",
    label: "Tableau intelligent",
    href: "/dashboard/expert/analytique",
    tagline: "Vois exactement où tu en es.",
    description:
      "Un espace d'analyse personnel construit à partir de tes vraies activités : formations, examens, missions, simulations et objectifs, avec tes points forts, tes points à travailler et des recommandations.",
    benefits: [
      "Compétences acquises et à améliorer",
      "Évolution de tes résultats",
      "Recommandations personnalisées",
    ],
  },
  {
    slug: "vocal",
    label: "Assistant vocal",
    href: "/dashboard/expert/vocal",
    tagline: "Parle à ton mentor, il te répond à voix haute.",
    description:
      "Appuie sur le bouton et parle : ta voix est transcrite, envoyée à ton mentor IA, et sa réponse t'est lue à voix haute, avec la transcription écrite.",
    benefits: [
      "Conversation à la voix, mains libres",
      "Réponse lue à voix haute",
      "Transcription écrite de chaque échange",
    ],
  },
  {
    slug: "objectifs",
    label: "Mes objectifs",
    href: "/dashboard/expert/objectifs",
    tagline: "Un objectif, un programme, un suivi.",
    description:
      "Définis un objectif précis et ton niveau actuel : Tavyra génère un programme en étapes avec des actions quotidiennes et hebdomadaires, suit ta progression et adapte le programme selon tes résultats.",
    benefits: [
      "Programme personnalisé en étapes",
      "Actions quotidiennes et hebdomadaires",
      "Avancement en % et programme adapté à tes résultats",
    ],
  },
];

export function getExpertFeature(slug: ExpertFeatureSlug): ExpertFeature {
  const feature = EXPERT_FEATURES.find((f) => f.slug === slug);
  if (!feature) throw new Error(`Fonctionnalité Expert inconnue : ${slug}`);
  return feature;
}

export const EXPERT_PLAN_FEATURES: readonly string[] = [
  "Tout le plan Pro, avec 15 formations et 10 analyses approfondies par mois",
  "Mentor IA personnel avec mémoire et assistant vocal",
  "Simulateur professionnel avec évaluation détaillée",
  "Analyse de documents (PDF…) : résumés, questions, quiz, parcours",
  "Examens notés et certificats Tavyra",
  "Missions pratiques évaluées par l'IA",
  "Suivi d'objectifs et tableau de bord intelligent",
];
