// Appel JSON vers une route /api/expert/* : renvoie les données ou lève une
// erreur avec le message (déjà rédigé pour l'utilisateur) renvoyé par le
// serveur. Gère aussi le cas d'une réponse non-JSON (timeout hébergeur).
export class ExpertApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function expertFetch<T>(url: string, body?: unknown, method = "POST"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ExpertApiError("Connexion impossible. Vérifie ta connexion et réessaie.", 0);
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!response.ok || !data) {
    throw new ExpertApiError(
      data?.error ??
        (response.status === 504 || !data
          ? "Le serveur a mis trop de temps à répondre. Réessaie dans un instant."
          : "Une erreur est survenue. Réessaie dans un instant."),
      response.status,
      data?.code,
    );
  }
  return data;
}
