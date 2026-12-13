// @vitest-environment jsdom
//
// Paiement plus rapide : la session Stripe est demandée dès l'affichage de la
// page, sans attendre que Stripe.js soit chargé, et une seule fois (y compris
// avec le double montage de React en développement).
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Stripe.js volontairement jamais chargé : la demande de session doit partir quand même.
vi.mock("@stripe/stripe-js", () => ({ loadStripe: () => new Promise(() => {}) }));

let capturedFetchClientSecret: (() => Promise<string>) | null = null;
vi.mock("@stripe/react-stripe-js", () => ({
  EmbeddedCheckoutProvider: ({
    options,
    children,
  }: {
    options: { fetchClientSecret: () => Promise<string> };
    children: React.ReactNode;
  }) => {
    capturedFetchClientSecret = options.fetchClientSecret;
    return <div data-testid="provider">{children}</div>;
  },
  EmbeddedCheckout: () => <div data-testid="embedded-checkout" />,
}));

const fetchMock = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  const { resetEarlyCheckoutSessionForTests } = await import("@/lib/stripe/checkout-session-client");
  resetEarlyCheckoutSessionForTests();
  capturedFetchClientSecret = null;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ clientSecret: "cs_secret", sessionId: "cs_test_1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("CheckoutClient", () => {
  it("demande la session dès l'affichage, sans attendre Stripe.js, une seule fois", async () => {
    const { CheckoutClient } = await import("../checkout-client");

    await act(async () => {
      root.render(
        <StrictMode>
          <CheckoutClient publishableKey="pk_test_123" />
        </StrictMode>,
      );
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/stripe/checkout", { method: "POST" });

    // Quand Stripe.js demandera le secret, il reçoit celui de cette même requête.
    await expect(capturedFetchClientSecret!()).resolves.toBe("cs_secret");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("réutilise la session demandée au clic sur le bouton (aucune seconde requête)", async () => {
    const { startCheckoutSessionEarly } = await import("@/lib/stripe/checkout-session-client");
    const { CheckoutClient } = await import("../checkout-client");

    startCheckoutSessionEarly("pro");
    await act(async () => {
      root.render(<CheckoutClient publishableKey="pk_test_123" />);
    });

    await expect(capturedFetchClientSecret!()).resolves.toBe("cs_secret");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("affiche l'erreur du serveur au lieu d'un chargement sans fin", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: "Tu as déjà un abonnement Pro actif." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const { CheckoutClient } = await import("../checkout-client");

    await act(async () => {
      root.render(<CheckoutClient publishableKey="pk_test_123" />);
    });
    await act(async () => {
      await capturedFetchClientSecret!().catch(() => undefined);
    });

    expect(container.textContent).toContain("Tu as déjà un abonnement Pro actif.");
  });
});
