// Vraie page /dashboard/influenceurs : inexistante (404) pour tout compte
// non administrateur ; pour un administrateur, affiche les vrais chiffres
// renvoyés par le RPC referral_stats (0028). Frontières mockées : Supabase
// (auth + admin), navigation.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ADMIN_ID = "11111111-2222-3333-4444-555555555555";

let currentUser: { id: string; email: string } | null = { id: ADMIN_ID, email: "admin@exemple.com" };
let adminIds = new Set<string>([ADMIN_ID]);
let statsRows: unknown[] = [];
let statsError: { message: string } | null = null;
const rpcCalls: string[] = [];

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
  usePathname: () => "/dashboard/influenceurs",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: currentUser } }) },
  }),
}));
vi.mock("@/lib/courses/plan", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/courses/plan")>()),
  getPlanTier: async () => "expert",
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_column: string, value: string) => ({
          maybeSingle: async () => ({ data: adminIds.has(value) ? { user_id: value } : null, error: null }),
        }),
      }),
    }),
    rpc: async (name: string) => {
      rpcCalls.push(name);
      return { data: statsError ? null : statsRows, error: statsError };
    },
  }),
}));

async function renderPage() {
  const { default: InfluencersPage } = await import("@/app/dashboard/influenceurs/page");
  return renderToStaticMarkup(await InfluencersPage());
}

beforeEach(() => {
  currentUser = { id: ADMIN_ID, email: "admin@exemple.com" };
  adminIds = new Set([ADMIN_ID]);
  statsRows = [];
  statsError = null;
  rpcCalls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("/dashboard/influenceurs", () => {
  it("visiteur non connecté : renvoyé vers la connexion", async () => {
    currentUser = null;
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("compte non administrateur : la page n'existe pas (404), aucun chiffre lu", async () => {
    adminIds = new Set();
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(rpcCalls).toHaveLength(0);
  });

  it("administrateur : chiffres par lien, ligne « sans lien » et revenu estimé", async () => {
    statsRows = [
      { code: "lea", visits: 340, signups: 25, paying_pro: 3, paying_expert: 1 },
      { code: "tom", visits: 80, signups: 4, paying_pro: 0, paying_expert: 0 },
      { code: null, visits: 0, signups: 12, paying_pro: 2, paying_expert: 0 },
    ];
    const html = await renderPage();
    expect(rpcCalls).toEqual(["referral_stats"]);
    expect(html).toContain("lea");
    expect(html).toContain("tom");
    expect(html).toContain("Sans lien");
    // Léa : 3 Pro + 1 Expert = 3 × 9,99 + 24,99 = 54,96 €
    expect(html).toMatch(/54,96\s€/);
    // Totaux des liens : 420 visites, 29 inscrits, 4 abonnés.
    expect(html).toMatch(/>420</);
    expect(html).toMatch(/>29</);
    // Lien prêt à copier dans la bio.
    expect(html).toContain("/?ref=lea");
  });

  it("aucun lien encore utilisé : message d'accueil", async () => {
    statsRows = [{ code: null, visits: 0, signups: 3, paying_pro: 1, paying_expert: 0 }];
    const html = await renderPage();
    expect(html).toContain("Aucun lien n&#x27;a encore été utilisé");
  });

  it("chiffres indisponibles : message clair, la page s'affiche quand même", async () => {
    statsError = { message: "network down" };
    const html = await renderPage();
    expect(html).toContain("Les chiffres sont indisponibles pour le moment");
    expect(html).toContain("Créer un lien");
  });
});
