// Traduction des erreurs Supabase Auth en messages clairs, en français.
//
// On se fie d'abord au `code` renvoyé par Supabase (stable), puis au texte
// du message, comparé sans tenir compte de la casse : les libellés du
// serveur changent d'une version à l'autre (« Email rate limit exceeded »
// est devenu « email rate limit exceeded »), et un libellé non reconnu
// affichait jusqu'ici un « Une erreur est survenue » qui cachait la vraie
// raison du refus. Le message brut, en anglais, n'est jamais montré.

type AuthErrorLike = {
  message?: string;
  code?: string;
  status?: number;
  reasons?: string[];
};

const MSG = {
  invalidCredentials: "Email ou mot de passe incorrect.",
  emailNotConfirmed:
    "Ton email n'est pas encore confirmé. Vérifie ta boîte mail (et tes spams).",
  alreadyRegistered:
    "Un compte existe déjà avec cet email. Connecte-toi, ou utilise « Mot de passe oublié ».",
  invalidEmail:
    "Cette adresse email n'est pas valide. Vérifie qu'elle est bien écrite.",
  emailSendLimit:
    "Beaucoup d'inscriptions en ce moment : l'email de confirmation n'a pas pu partir. Réessaie dans quelques minutes.",
  waitOneMinute:
    "Pour des raisons de sécurité, attends une minute avant de réessayer.",
  requestLimit:
    "Trop de tentatives en peu de temps. Patiente quelques minutes avant de réessayer.",
  emailNotSent:
    "L'email de confirmation n'a pas pu être envoyé. Réessaie dans quelques minutes.",
  signupClosed:
    "Les inscriptions sont momentanément fermées. Réessaie un peu plus tard.",
  samePassword: "Le nouveau mot de passe doit être différent de l'ancien.",
  sessionExpired: "Ta session a expiré. Reconnecte-toi.",
  reauthNeeded:
    "Pour des raisons de sécurité, reconnecte-toi avant de faire ce changement.",
  linkExpired: "Ce lien a expiré. Refais une demande.",
  banned: "Ce compte est suspendu.",
  timeout: "Le serveur a mis trop de temps à répondre. Réessaie.",
  network: "Impossible de joindre le serveur. Vérifie ta connexion et réessaie.",
  accountNotCreated:
    "Le compte n'a pas pu être créé pour le moment. Réessaie dans un instant.",
} as const;

const BY_CODE: Record<string, string> = {
  invalid_credentials: MSG.invalidCredentials,
  email_not_confirmed: MSG.emailNotConfirmed,
  user_already_exists: MSG.alreadyRegistered,
  email_exists: MSG.alreadyRegistered,
  email_address_invalid: MSG.invalidEmail,
  over_email_send_rate_limit: MSG.emailSendLimit,
  over_request_rate_limit: MSG.requestLimit,
  email_address_not_authorized: MSG.emailNotSent,
  signup_disabled: MSG.signupClosed,
  email_provider_disabled: MSG.signupClosed,
  same_password: MSG.samePassword,
  session_not_found: MSG.sessionExpired,
  session_expired: MSG.sessionExpired,
  refresh_token_not_found: MSG.sessionExpired,
  reauthentication_needed: MSG.reauthNeeded,
  otp_expired: MSG.linkExpired,
  user_banned: MSG.banned,
  request_timeout: MSG.timeout,
};

// Libellés connus du serveur (en minuscules), pour les erreurs sans code.
const BY_MESSAGE: [string, string][] = [
  ["invalid login credentials", MSG.invalidCredentials],
  ["email not confirmed", MSG.emailNotConfirmed],
  ["already registered", MSG.alreadyRegistered],
  ["already exists", MSG.alreadyRegistered],
  ["email rate limit", MSG.emailSendLimit],
  ["rate limit", MSG.requestLimit],
  ["error sending", MSG.emailNotSent],
  ["unable to validate email", MSG.invalidEmail],
  ["invalid format", MSG.invalidEmail],
  ["signups not allowed", MSG.signupClosed],
  ["database error saving new user", MSG.accountNotCreated],
  ["fetch failed", MSG.network],
  ["failed to fetch", MSG.network],
];

function weakPasswordMessage(error: AuthErrorLike): string {
  const reasons = error.reasons ?? [];
  if (reasons.includes("pwned")) {
    return "Ce mot de passe apparaît dans des fuites de données connues. Choisis-en un autre.";
  }
  if (reasons.includes("characters")) {
    return "Ce mot de passe est trop simple : mélange minuscules, majuscules, chiffres et symboles.";
  }
  const min = error.message?.match(/at least (\d+) characters/i)?.[1];
  if (reasons.includes("length") || min) {
    return `Ce mot de passe est trop court${min ? ` : ${min} caractères minimum` : ""}.`;
  }
  return "Ce mot de passe est trop simple. Choisis-en un plus solide.";
}

export function translateAuthError(error: AuthErrorLike | string | null | undefined): string {
  const err: AuthErrorLike = typeof error === "string" ? { message: error } : (error ?? {});
  const message = (err.message ?? "").toLowerCase();

  // Délai d'une minute entre deux envois au même utilisateur : même code que
  // la limite globale d'emails, mais un message différent.
  if (message.includes("only request this after")) return MSG.waitOneMinute;

  if (err.code === "weak_password" || err.reasons?.length || message.startsWith("password should")) {
    return weakPasswordMessage(err);
  }
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];

  for (const [needle, text] of BY_MESSAGE) {
    if (message.includes(needle)) return text;
  }

  // Inconnue : message générique, avec le code pour pouvoir diagnostiquer
  // à partir d'une simple capture d'écran.
  const ref = err.code ?? (err.status ? `HTTP ${err.status}` : null);
  return `Une erreur est survenue. Réessaie dans un instant.${ref ? ` (code : ${ref})` : ""}`;
}

/** Trace côté serveur (logs Netlify) d'une erreur d'auth, sans l'email de la personne. */
export function logAuthError(context: string, error: AuthErrorLike): void {
  console.error(`[auth] ${context}`, {
    code: error.code ?? null,
    status: error.status ?? null,
    message: error.message ?? null,
  });
}
