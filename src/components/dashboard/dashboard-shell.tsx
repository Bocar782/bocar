"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { CheckoutLink } from "@/components/checkout-link";
import { IconClose, IconLogout, IconMenu, IconPlusCircle } from "./icons";
import { pageTrail, SidebarNav } from "./sidebar-nav";
import { useAppTheme } from "./theme-context";
import { ThemeDots } from "./theme-toggle";
import { TopbarSearch } from "./topbar-search";

function planLabel(isPro: boolean, isExpert: boolean) {
  return isExpert ? "Plan Expert" : isPro ? "Plan Pro" : "Plan gratuit";
}

function SidebarHeader({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/dashboard" onClick={onNavigate} className="flex h-9 items-center gap-2 px-2">
      <BrandMark size={22} />
      <span className="text-[15px] font-semibold tracking-tight">Tavyra</span>
    </Link>
  );
}

function SidebarFooter({
  userEmail,
  initials,
  isPro,
  isExpert = false,
  onSignOut,
}: {
  userEmail: string;
  initials: string;
  isPro: boolean;
  isExpert?: boolean;
  onSignOut: () => void | Promise<void>;
}) {
  return (
    <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
      {!isPro && (
        <CheckoutLink
          className="block rounded-lg border border-border-subtle bg-background-card p-3 transition-colors hover:border-accent-violet/40"
        >
          <p className="text-[13px] font-medium text-foreground">Passer au plan Pro</p>
          <p className="mt-0.5 text-xs leading-relaxed text-foreground-muted">
            Formations complètes et chat avec Tavyra.
          </p>
        </CheckoutLink>
      )}
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-overlay/[0.08] text-xs font-semibold text-foreground">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-foreground">{userEmail}</p>
          <p className="text-[11px] text-foreground-muted">{planLabel(isPro, isExpert)}</p>
        </div>
        <form action={onSignOut}>
          <button
            type="submit"
            aria-label="Se déconnecter"
            title="Se déconnecter"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground-muted transition-colors hover:bg-overlay/[0.06] hover:text-foreground"
          >
            <IconLogout width={15} height={15} />
          </button>
        </form>
      </div>
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] text-foreground-muted">Thème</span>
        <ThemeDots />
      </div>
    </div>
  );
}

// Shell commun à toutes les pages "app" de l'intérieur (tableau de bord,
// bibliothèque, création, profil, Expert…) — sidebar fixe en desktop,
// tiroir en mobile. Les pages de lecture (formations/[id], analyses/[id])
// gardent volontairement leur propre en-tête immersif.
export function DashboardShell({
  userEmail,
  isPro,
  isExpert = false,
  onSignOut,
  children,
}: {
  userEmail: string;
  isPro: boolean;
  /** Affiche « Plan Expert » dans le pied du menu. */
  isExpert?: boolean;
  onSignOut: () => void | Promise<void>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? "/dashboard";
  const trail = pageTrail(pathname);
  const initials = userEmail.trim().slice(0, 1).toUpperCase() || "?";

  // Thème de l'intérieur de l'app (jamais la landing) — voir theme-context.tsx.
  const { theme } = useAppTheme();

  return (
    // bg-background explicite : <body> reste hors de la portée de data-theme.
    <div data-theme={theme} className="app-ui relative flex min-h-screen w-full bg-background text-foreground">
      {/* Sidebar desktop */}
      <aside className="sticky top-0 z-20 hidden h-screen w-60 shrink-0 flex-col border-r border-border-subtle bg-background-elevated px-3 py-4 lg:flex">
        <SidebarHeader />
        <div className="-mx-1 mt-4 flex-1 overflow-y-auto px-1">
          <SidebarNav isExpert={isExpert} />
        </div>
        <SidebarFooter userEmail={userEmail} initials={initials} isPro={isPro} isExpert={isExpert} onSignOut={onSignOut} />
      </aside>

      {/* Colonne principale : un seul <main> pour toutes les tailles d'écran. */}
      <div className="relative flex min-h-screen w-full min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border-subtle bg-background/95 px-4 backdrop-blur lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <BrandMark size={22} />
            <span className="text-[15px] font-semibold tracking-tight">Tavyra</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link
              href="/dashboard/creer"
              aria-label="Nouvelle formation"
              className="flex h-9 w-9 items-center justify-center rounded-md text-foreground-muted hover:bg-overlay/[0.06] hover:text-foreground"
            >
              <IconPlusCircle width={18} height={18} />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Ouvrir le menu"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border-subtle text-foreground"
            >
              <IconMenu width={17} height={17} />
            </button>
          </div>
        </header>

        {open && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div aria-hidden className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-background-elevated px-3 py-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <SidebarHeader onNavigate={() => setOpen(false)} />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer le menu"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted hover:bg-overlay/[0.06] hover:text-foreground"
                >
                  <IconClose width={16} height={16} />
                </button>
              </div>
              <div className="-mx-1 mt-4 flex-1 overflow-y-auto px-1">
                <SidebarNav isExpert={isExpert} onNavigate={() => setOpen(false)} />
              </div>
              <SidebarFooter
                userEmail={userEmail}
                initials={initials}
                isPro={isPro}
                isExpert={isExpert}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        )}

        {/* Barre desktop : fil d'Ariane, recherche, action principale. */}
        <header className="sticky top-0 z-20 hidden h-14 items-center gap-4 border-b border-border-subtle bg-background/90 px-6 backdrop-blur lg:flex xl:px-8">
          <nav aria-label="Fil d'Ariane" className="flex min-w-0 items-center gap-1.5 text-[13px]">
            {trail.map((part, i) => (
              <span key={part} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <span className="text-foreground-muted/50">/</span>}
                <span className={i === trail.length - 1 ? "truncate font-medium text-foreground" : "text-foreground-muted"}>
                  {part}
                </span>
              </span>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <TopbarSearch />
            <Link
              href="/dashboard/creer"
              className="btn-brand inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-white"
            >
              <IconPlusCircle width={14} height={14} />
              Nouvelle formation
            </Link>
            <Link
              href="/dashboard/profil"
              aria-label="Profil"
              title={userEmail}
              className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-overlay/[0.08] text-xs font-semibold text-foreground transition-colors hover:bg-overlay/[0.12]"
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className="page-enter relative z-10 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8 xl:px-10">
          {children}
        </main>
      </div>
    </div>
  );
}
