import { describe, expect, it } from "vitest";
import { translateAuthError } from "@/lib/supabase/errors";

describe("translateAuthError", () => {
  it("reconnaît la limite d'envoi d'emails quel que soit le libellé (ancien ou nouveau)", () => {
    const expected = translateAuthError({ code: "over_email_send_rate_limit" });
    expect(expected).toMatch(/l'email de confirmation n'a pas pu partir/);
    expect(translateAuthError("Email rate limit exceeded")).toBe(expected);
    expect(translateAuthError("email rate limit exceeded")).toBe(expected);
    expect(translateAuthError({ status: 429, message: "email rate limit exceeded" })).toBe(expected);
  });

  it("distingue le délai d'une minute entre deux envois", () => {
    expect(
      translateAuthError({
        code: "over_email_send_rate_limit",
        message: "For security purposes, you can only request this after 46 seconds.",
      }),
    ).toMatch(/attends une minute/);
  });

  it("traduit les erreurs fréquentes à l'inscription", () => {
    expect(translateAuthError({ code: "email_address_invalid", message: 'Email address "a@b" is invalid' })).toMatch(
      /adresse email n'est pas valide/,
    );
    expect(translateAuthError({ code: "validation_failed", message: "Unable to validate email address: invalid format" })).toMatch(
      /adresse email n'est pas valide/,
    );
    expect(translateAuthError({ code: "user_already_exists", message: "User already registered" })).toMatch(/existe déjà/);
    expect(translateAuthError({ code: "over_request_rate_limit", message: "Request rate limit reached" })).toMatch(
      /Trop de tentatives/,
    );
    expect(translateAuthError({ code: "signup_disabled", message: "Signups not allowed for this instance" })).toMatch(
      /inscriptions sont momentanément fermées/,
    );
    expect(translateAuthError({ code: "unexpected_failure", message: "Error sending confirmation email" })).toMatch(
      /n'a pas pu être envoyé/,
    );
    expect(translateAuthError({ code: "unexpected_failure", message: "Database error saving new user" })).toMatch(
      /n'a pas pu être créé/,
    );
    expect(translateAuthError({ status: 0, message: "fetch failed" })).toMatch(/Impossible de joindre le serveur/);
  });

  it("explique pourquoi un mot de passe est refusé", () => {
    expect(translateAuthError({ code: "weak_password", reasons: ["pwned"], message: "x" })).toMatch(/fuites de données/);
    expect(translateAuthError({ code: "weak_password", reasons: ["characters"], message: "x" })).toMatch(
      /minuscules, majuscules, chiffres et symboles/,
    );
    expect(translateAuthError("Password should be at least 6 characters")).toBe(
      "Ce mot de passe est trop court : 6 caractères minimum.",
    );
  });

  it("garde les messages de connexion existants", () => {
    expect(translateAuthError({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(
      "Email ou mot de passe incorrect.",
    );
    expect(translateAuthError("Email not confirmed")).toMatch(/pas encore confirmé/);
  });

  it("affiche le code d'une erreur inconnue, jamais le message brut en anglais", () => {
    const text = translateAuthError({ code: "hook_timeout", status: 500, message: "Hook timed out" });
    expect(text).toBe("Une erreur est survenue. Réessaie dans un instant. (code : hook_timeout)");
    expect(translateAuthError({ status: 502, message: "Bad gateway" })).toMatch(/\(code : HTTP 502\)$/);
    expect(translateAuthError(undefined)).toBe("Une erreur est survenue. Réessaie dans un instant.");
  });
});
