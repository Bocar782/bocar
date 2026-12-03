import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "@/app/auth/callback/route";
import { createPathForTopic, MAX_TOPIC_PARAM_LENGTH, sanitizeTopicParam } from "../topic-param";

describe("sujet tapé sur la landing, transporté jusqu'au diagnostic", () => {
  it("nettoie le texte (espaces, caractères de contrôle, longueur maximale)", () => {
    expect(sanitizeTopicParam("  Investir\n\ten   bourse ")).toBe("Investir en bourse");
    expect(sanitizeTopicParam(["Python", "autre"])).toBe("Python");
    expect(sanitizeTopicParam(undefined)).toBe("");
    expect(sanitizeTopicParam(42)).toBe("");
    expect(sanitizeTopicParam("a".repeat(500))).toHaveLength(MAX_TOPIC_PARAM_LENGTH);
  });

  it("construit le chemin de la page de création, ou le tableau de bord sans sujet", () => {
    expect(createPathForTopic("Les bases de la bourse")).toBe("/dashboard/creer?sujet=Les%20bases%20de%20la%20bourse");
    expect(createPathForTopic("   ")).toBe("/dashboard");
  });

  it("le chemin produit passe la vérification anti-redirection du lien de confirmation par email", () => {
    for (const topic of ["Les bases de la bourse", "C++ & Rust : l'essentiel", "//evil.example.com", "\\\\evil"]) {
      const path = createPathForTopic(topic);
      expect(sanitizeNextPath(path)).toBe(path);
      expect(path.startsWith("/dashboard")).toBe(true);
    }
  });
});
