import { describe, expect, it } from "vitest";
import {
  buildReferralLink,
  normalizeReferralCode,
  readReferralFromCookieHeader,
  slugifyReferralName,
} from "@/lib/referrals/code";

describe("normalizeReferralCode", () => {
  it("accepte un code valide et le met en minuscules", () => {
    expect(normalizeReferralCode("Lea")).toBe("lea");
    expect(normalizeReferralCode(" lea-martin_2 ")).toBe("lea-martin_2");
  });

  it("refuse tout ce qui ne respecte pas le format (même règle que la contrainte SQL 0028)", () => {
    for (const value of ["", "a", "-lea", "léa", "lea martin", "<script>", "a".repeat(33), null, undefined, 42]) {
      expect(normalizeReferralCode(value)).toBeNull();
    }
    expect(normalizeReferralCode("a".repeat(32))).toBe("a".repeat(32));
  });
});

describe("readReferralFromCookieHeader", () => {
  it("lit le cookie tavyra_ref parmi les autres", () => {
    expect(readReferralFromCookieHeader("sb-token=abc; tavyra_ref=lea; theme=dark")).toBe("lea");
  });

  it("renvoie null sans cookie, avec un code invalide ou un encodage cassé", () => {
    expect(readReferralFromCookieHeader(null)).toBeNull();
    expect(readReferralFromCookieHeader("sb-token=abc")).toBeNull();
    expect(readReferralFromCookieHeader("tavyra_ref=%3Cx%3E")).toBeNull();
    expect(readReferralFromCookieHeader("tavyra_ref=%E0%A4%A")).toBeNull();
  });
});

describe("slugifyReferralName", () => {
  it("transforme un nom en code de lien lisible", () => {
    expect(slugifyReferralName("Léa Martin")).toBe("lea-martin");
    expect(slugifyReferralName("  @Inès__Beauté!! ")).toBe("ines__beaute");
    expect(slugifyReferralName("Chloé & Co")).toBe("chloe-co");
  });

  it("renvoie une chaîne vide si rien d'utilisable ne reste", () => {
    expect(slugifyReferralName("")).toBe("");
    expect(slugifyReferralName("é")).toBe("");
    expect(slugifyReferralName("!!!")).toBe("");
  });

  it("coupe à 32 caractères sans laisser de tiret final", () => {
    const slug = slugifyReferralName("Un nom vraiment beaucoup trop long pour un lien");
    expect(slug.length).toBeLessThanOrEqual(32);
    expect(slug.endsWith("-")).toBe(false);
    expect(normalizeReferralCode(slug)).toBe(slug);
  });
});

describe("buildReferralLink", () => {
  it("construit le lien à donner à l'influenceur", () => {
    expect(buildReferralLink("https://tavyra.app", "lea")).toBe("https://tavyra.app/?ref=lea");
    expect(buildReferralLink("https://tavyra.app/", "lea")).toBe("https://tavyra.app/?ref=lea");
    expect(buildReferralLink("tavyra.app", "lea-martin")).toBe("tavyra.app/?ref=lea-martin");
  });
});
