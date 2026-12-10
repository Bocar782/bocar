import { describe, expect, it } from "vitest";
import { isPromoActive, PROMO_END, PROMO_END_DATE, PROMO_END_DAY, PROMO_NAME } from "../promo";

describe("promo spéciale", () => {
  it("se termine à une date FIXE : 14 décembre 2026 à 23h59 (heure de Paris)", () => {
    expect(PROMO_END.toISOString()).toBe("2026-12-14T22:59:59.000Z");
  });

  it("est active avant la fin et disparaît automatiquement après", () => {
    expect(isPromoActive(new Date("2026-12-10T23:00:00Z").getTime())).toBe(true);
    expect(isPromoActive(new Date("2026-12-14T22:59:58Z").getTime())).toBe(true);
    expect(isPromoActive(new Date("2026-12-14T23:00:00Z").getTime())).toBe(false);
    expect(isPromoActive(new Date("2027-01-01T00:00:00Z").getTime())).toBe(false);
  });

  it("affiche « Promo spéciale » et la date de fin tirée de PROMO_END", () => {
    expect(PROMO_NAME).toBe("Promo spéciale");
    expect(PROMO_END_DAY).toBe("14 décembre");
    expect(PROMO_END_DATE).toBe("14 décembre 2026");
  });
});
