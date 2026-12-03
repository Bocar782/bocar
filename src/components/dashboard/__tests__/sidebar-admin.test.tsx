// @vitest-environment jsdom
//
// Vrai SidebarNav : l'entrée « Influenceurs » n'apparaît QUE pour un compte
// administrateur (AdminProvider), jamais pour les autres utilisateurs.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminProvider } from "@/components/dashboard/admin-context";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/influenceurs",
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function influencerLink() {
  return Array.from(container.querySelectorAll("a")).find((a) => a.textContent?.includes("Influenceurs")) ?? null;
}

describe("SidebarNav : entrée Influenceurs", () => {
  it("visible et active pour un administrateur", () => {
    act(() =>
      root.render(
        <AdminProvider isAdmin>
          <SidebarNav />
        </AdminProvider>,
      ),
    );
    const link = influencerLink();
    expect(link).not.toBeNull();
    expect(link?.getAttribute("href")).toBe("/dashboard/influenceurs");
    expect(link?.getAttribute("aria-current")).toBe("page");
  });

  it("absente pour un compte normal", () => {
    act(() =>
      root.render(
        <AdminProvider isAdmin={false}>
          <SidebarNav />
        </AdminProvider>,
      ),
    );
    expect(influencerLink()).toBeNull();
  });

  it("absente sans information (valeur par défaut : pas admin)", () => {
    act(() => root.render(<SidebarNav />));
    expect(influencerLink()).toBeNull();
  });
});
