import { describe, expect, it } from "vitest";
import { isPromoActive, PROMO_END } from "../promo";

describe("offre Black Friday prolongé", () => {
  it("se termine à une date FIXE : 10 décembre 2026 à 23h59 (heure de Paris)", () => {
    expect(PROMO_END.toISOString()).toBe("2026-12-10T22:59:59.000Z");
  });

  it("est active avant la fin et disparaît automatiquement après", () => {
    expect(isPromoActive(new Date("2026-12-03T12:00:00Z").getTime())).toBe(true);
    expect(isPromoActive(new Date("2026-12-10T22:59:58Z").getTime())).toBe(true);
    expect(isPromoActive(new Date("2026-12-10T23:00:00Z").getTime())).toBe(false);
    expect(isPromoActive(new Date("2027-01-01T00:00:00Z").getTime())).toBe(false);
  });
});
