// Plafond des essais gratuits (migrations 0031/0032) : réglage et repli prudent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: (...args: unknown[]) => rpc(...args) }),
}));
vi.mock("@/lib/courses/persist", () => ({ countTotalGenerations: vi.fn(async () => 0) }));

const { consumeFreeTrial, freeTrialDailyLimit, DEFAULT_FREE_TRIAL_DAILY_LIMIT } = await import(
  "@/lib/courses/free-trial"
);

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("freeTrialDailyLimit", () => {
  it("vaut la valeur par défaut sans réglage, ou si le réglage est invalide", () => {
    expect(freeTrialDailyLimit()).toBe(DEFAULT_FREE_TRIAL_DAILY_LIMIT);
    vi.stubEnv("FREE_TRIAL_DAILY_LIMIT", "beaucoup");
    expect(freeTrialDailyLimit()).toBe(DEFAULT_FREE_TRIAL_DAILY_LIMIT);
  });

  it("suit la variable FREE_TRIAL_DAILY_LIMIT (0 coupe les essais gratuits)", () => {
    vi.stubEnv("FREE_TRIAL_DAILY_LIMIT", "50");
    expect(freeTrialDailyLimit()).toBe(50);
    vi.stubEnv("FREE_TRIAL_DAILY_LIMIT", "0");
    expect(freeTrialDailyLimit()).toBe(0);
  });
});

describe("consumeFreeTrial", () => {
  it("transmet le compte, le type d'essai et les plafonds à consume_free_trial", async () => {
    rpc.mockReturnValue({ single: async () => ({ data: { ok: true, reason: "ok" }, error: null }) });

    expect(await consumeFreeTrial("user-1", "course")).toEqual({ ok: true, reason: "ok" });
    expect(rpc).toHaveBeenCalledWith("consume_free_trial", {
      p_user_id: "user-1",
      p_kind: "course",
      p_user_daily_limit: 3,
      p_global_daily_limit: DEFAULT_FREE_TRIAL_DAILY_LIMIT,
    });
  });

  it("diagnostic adaptatif (migration 0032) : plafond propre, plus large qu'une formation (une question coûte bien moins)", async () => {
    rpc.mockReturnValue({ single: async () => ({ data: { ok: true, reason: "ok" }, error: null }) });

    await consumeFreeTrial("user-1", "diagnostic");
    expect(rpc).toHaveBeenCalledWith("consume_free_trial", {
      p_user_id: "user-1",
      p_kind: "diagnostic",
      p_user_daily_limit: 36,
      p_global_daily_limit: DEFAULT_FREE_TRIAL_DAILY_LIMIT * 12,
    });

    vi.stubEnv("FREE_TRIAL_DAILY_LIMIT", "0");
    await consumeFreeTrial("user-1", "diagnostic");
    expect(rpc).toHaveBeenLastCalledWith("consume_free_trial", expect.objectContaining({ p_global_daily_limit: 0 }));
  });

  it("refuse (jamais d'essai non comptabilisé) si la fonction est absente ou en panne", async () => {
    rpc.mockReturnValue({ single: async () => ({ data: null, error: { message: "function does not exist" } }) });
    expect(await consumeFreeTrial("user-1", "plan")).toEqual({ ok: false, reason: "unavailable" });

    rpc.mockImplementation(() => {
      throw new Error("réseau");
    });
    expect(await consumeFreeTrial("user-1", "plan")).toEqual({ ok: false, reason: "unavailable" });
  });
});
