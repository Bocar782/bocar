// Sujet tapé par un visiteur sur la landing, transporté jusqu'à la page de
// création (inscription, confirmation par email, connexion) pour que son
// diagnostic démarre avec son sujet déjà rempli.

export const MAX_TOPIC_PARAM_LENGTH = 120;

/** Nettoie un sujet reçu en paramètre : texte simple, borné, sans caractères de contrôle. */
export function sanitizeTopicParam(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TOPIC_PARAM_LENGTH);
}

/** Chemin interne de la page de création, avec le sujet pré-rempli s'il y en a un. */
export function createPathForTopic(topic: string): string {
  const clean = sanitizeTopicParam(topic);
  return clean ? `/dashboard/creer?sujet=${encodeURIComponent(clean)}` : "/dashboard";
}
