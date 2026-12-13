// @vitest-environment jsdom
//
// Paiement plus rapide : la session Stripe est demandée dès le clic vers
// /checkout et réutilisée par la page de paiement (une seule requête), et
// Stripe.js commence à se télécharger dès ce clic.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EARLY_SESSION_MAX_AGE_MS,
  STRIPE_JS_URL,
  checkoutHref,
  preloadStripeJs,
  requestCheckoutSession,
  resetEarlyCheckoutSessionForTests,
  startCheckoutSessionEarly,
  takeCheckoutSession,
} from "@/lib/stripe/checkout-session-client";

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const fetchMock = vi.fn();

beforeEach(() => {
  resetEarlyCheckoutSessionForTests();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  document.head.innerHTML = "";
  delete (window as { Stripe?: unknown }).Stripe;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("requestCheckoutSession", () => {
  it("renvoie le client_secret et l'identifiant de session", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_secret", sessionId: "cs_test_1" }));

    await expect(requestCheckoutSession("pro")).resolves.toEqual({
      ok: true,
      clientSecret: "cs_secret",
      sessionId: "cs_test_1",
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/stripe/checkout", { method: "POST" });
  });

  it("appelle la route Expert pour le plan Expert", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_secret" }));
    await requestCheckoutSession("expert");
    expect(fetchMock).toHaveBeenCalledWith("/api/stripe/checkout?plan=expert", { method: "POST" });
  });

  it("renvoie le message d'erreur du serveur, sans jamais rejeter", async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: "Tu as déjà un abonnement Pro actif." }));
    await expect(requestCheckoutSession("pro")).resolves.toEqual({
      ok: false,
      message: "Tu as déjà un abonnement Pro actif.",
    });
  });

  it("panne réseau : message générique, sans jamais rejeter", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await requestCheckoutSession("pro");
    expect(result.ok).toBe(false);
  });
});

describe("startCheckoutSessionEarly / takeCheckoutSession", () => {
  it("la page de paiement réutilise la session demandée au clic : une seule requête", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_early", sessionId: "cs_test_early" }));

    startCheckoutSessionEarly("pro");
    startCheckoutSessionEarly("pro"); // double clic : toujours une seule requête
    const result = await takeCheckoutSession("pro");

    expect(result).toEqual({ ok: true, clientSecret: "cs_early", sessionId: "cs_test_early" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("une session demandée au clic n'est utilisée qu'une fois", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_x" }));

    startCheckoutSessionEarly("pro");
    await takeCheckoutSession("pro");
    await takeCheckoutSession("pro");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("autre offre que celle du clic : nouvelle demande pour la bonne offre", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_x" }));

    startCheckoutSessionEarly("pro");
    await takeCheckoutSession("expert");

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/stripe/checkout", { method: "POST" });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/stripe/checkout?plan=expert", { method: "POST" });
  });

  it("session demandée au clic trop ancienne : une nouvelle est demandée", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_x" }));

    startCheckoutSessionEarly("pro");
    vi.advanceTimersByTime(EARLY_SESSION_MAX_AGE_MS + 1);
    await takeCheckoutSession("pro");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("échec de la demande faite au clic : une nouvelle tentative avant d'afficher l'erreur", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse(200, { clientSecret: "cs_retry" }));

    startCheckoutSessionEarly("pro");
    const result = await takeCheckoutSession("pro");

    expect(result).toEqual({ ok: true, clientSecret: "cs_retry", sessionId: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sans clic préalable (visite directe) : une demande normale", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_direct" }));
    await expect(takeCheckoutSession("pro")).resolves.toMatchObject({ ok: true, clientSecret: "cs_direct" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("preloadStripeJs", () => {
  const stripeScripts = () => document.querySelectorAll(`script[src="${STRIPE_JS_URL}"]`);

  it("ajoute Stripe.js une seule fois", () => {
    preloadStripeJs();
    preloadStripeJs();
    expect(stripeScripts()).toHaveLength(1);
  });

  it("n'ajoute rien si Stripe.js est déjà chargé", () => {
    (window as { Stripe?: unknown }).Stripe = { loaded: true };
    preloadStripeJs();
    expect(stripeScripts()).toHaveLength(0);
  });

  it("retire la balise en cas d'échec de chargement (loadStripe en ajoutera une nouvelle)", () => {
    preloadStripeJs();
    stripeScripts()[0].dispatchEvent(new Event("error"));
    expect(stripeScripts()).toHaveLength(0);
  });

  it("est lancé par le clic vers /checkout", () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { clientSecret: "cs_x" }));
    startCheckoutSessionEarly("pro");
    expect(stripeScripts()).toHaveLength(1);
  });
});

describe("STRIPE_JS_URL", () => {
  it("correspond exactement à l'adresse chargée par la version installée de @stripe/stripe-js", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../../../../node_modules/@stripe/stripe-js/dist/index.mjs"),
      "utf8",
    );
    const releaseTrain = source.match(/RELEASE_TRAIN = '([a-z0-9]+)'/)?.[1];
    expect(releaseTrain).toBeDefined();
    expect(STRIPE_JS_URL).toBe(`https://js.stripe.com/${releaseTrain}/stripe.js`);
  });
});

describe("checkoutHref", () => {
  it("garde les mêmes adresses de page de paiement qu'avant", () => {
    expect(checkoutHref("pro")).toBe("/checkout");
    expect(checkoutHref("expert")).toBe("/checkout?plan=expert");
  });
});
