// @vitest-environment jsdom
//
// Les boutons qui mènent au paiement demandent la session Stripe dès le clic.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const mockStartEarly = vi.fn();
vi.mock("@/lib/stripe/checkout-session-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stripe/checkout-session-client")>(
    "@/lib/stripe/checkout-session-client",
  );
  return { ...actual, startCheckoutSessionEarly: (...args: unknown[]) => mockStartEarly(...args) };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockStartEarly.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function click(target: Element, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  // Pas de vraie navigation dans jsdom : annulée APRÈS le gestionnaire React
  // (écouteur posé sur window, atteint en dernier pendant la remontée).
  window.addEventListener("click", (e) => e.preventDefault(), { once: true });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe("CheckoutLink / CheckoutButton", () => {
  it("lien Pro : mène à /checkout et demande la session dès le clic", async () => {
    const { CheckoutLink } = await import("../checkout-link");
    act(() => root.render(<CheckoutLink>Débloquer ma formation</CheckoutLink>));

    const link = container.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/checkout");
    click(link);
    expect(mockStartEarly).toHaveBeenCalledWith("pro");
  });

  it("bouton Expert : mène à /checkout?plan=expert avec la même apparence qu'un bouton", async () => {
    const { CheckoutButton } = await import("../checkout-link");
    act(() => root.render(<CheckoutButton plan="expert" variant="secondary">Passer à Expert</CheckoutButton>));

    const link = container.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/checkout?plan=expert");
    expect(link.className).toContain("rounded-lg");
    click(link);
    expect(mockStartEarly).toHaveBeenCalledWith("expert");
  });

  it("ouverture dans un nouvel onglet (Ctrl/Cmd+clic) : aucune session demandée dans cette page", async () => {
    const { CheckoutLink } = await import("../checkout-link");
    act(() => root.render(<CheckoutLink>Passer au Pro</CheckoutLink>));

    click(container.querySelector("a")!, { ctrlKey: true });
    click(container.querySelector("a")!, { metaKey: true });
    expect(mockStartEarly).not.toHaveBeenCalled();
  });
});
