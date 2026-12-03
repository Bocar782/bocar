"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBrain, IconChartLine, IconChat, IconMegaphone, IconTarget } from "@/components/marketing/icons";
import { useIsAdmin } from "./admin-context";
import {
  IconAward,
  IconBriefcase,
  IconClipboard,
  IconFile,
  IconHome,
  IconLock,
  IconLibrary,
  IconMic,
  IconPlusCircle,
  IconSettings,
  IconSpark,
  IconUser,
} from "./icons";
import type { ComponentType, ReactNode, SVGProps } from "react";

type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

// Nav interne partagée par toutes les pages "app". La lecture de
// formation/d'analyse (/dashboard/formations/[id], /dashboard/analyses/[id])
// reste volontairement hors de ce shell : expérience de lecture immersive.
export const NAV_ITEMS: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: IconHome },
  { label: "Bibliothèque", href: "/dashboard/formations", icon: IconLibrary },
  { label: "Créer une formation", href: "/dashboard/creer", icon: IconPlusCircle },
  { label: "Assistant", href: "/dashboard/assistant", icon: IconChat },
];

export const ACCOUNT_NAV_ITEMS: NavItem[] = [
  { label: "Profil", href: "/dashboard/profil", icon: IconUser },
  { label: "Paramètres", href: "/dashboard/parametres", icon: IconSettings },
];

// Réservé aux comptes administrateurs (table admin_users, 0028) : masqué
// pour tous les autres. La page revérifie l'accès côté serveur.
export const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: "Influenceurs", href: "/dashboard/influenceurs", icon: IconMegaphone },
];

// Plan Expert : toujours visibles. Sans abonnement Expert, chaque entrée
// mène directement aux offres (le serveur redirige aussi).
export const EXPERT_NAV_ITEMS: NavItem[] = [
  { label: "Espace Expert", href: "/dashboard/expert", icon: IconSpark },
  { label: "Mentor IA", href: "/dashboard/expert/mentor", icon: IconBrain },
  { label: "Assistant vocal", href: "/dashboard/expert/vocal", icon: IconMic },
  { label: "Mes objectifs", href: "/dashboard/expert/objectifs", icon: IconTarget },
  { label: "Missions", href: "/dashboard/expert/missions", icon: IconClipboard },
  { label: "Simulateur pro", href: "/dashboard/expert/simulateur", icon: IconBriefcase },
  { label: "Documents IA", href: "/dashboard/expert/documents", icon: IconFile },
  { label: "Examens", href: "/dashboard/expert/examens", icon: IconAward },
  { label: "Tableau intelligent", href: "/dashboard/expert/analytique", icon: IconChartLine },
];

export function isNavItemActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/dashboard/expert") return pathname === "/dashboard/expert";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item,
  active,
  onNavigate,
  locked = false,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  locked?: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors ${
        active
          ? "bg-overlay/[0.07] font-medium text-foreground"
          : "text-foreground-muted hover:bg-overlay/[0.04] hover:text-foreground"
      }`}
    >
      <Icon
        width={16}
        height={16}
        className={`shrink-0 ${active ? "text-accent-violet-light" : "text-foreground-muted group-hover:text-foreground"}`}
      />
      <span className="truncate">{item.label}</span>
      {locked && (
        <IconLock width={12} height={12} className="ml-auto shrink-0 opacity-50" aria-label="Réservé au plan Expert" />
      )}
    </Link>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <p className="mb-1 mt-6 flex items-center justify-between px-2 text-[11px] font-medium text-foreground-muted/80">
      {children}
    </p>
  );
}

export function SidebarNav({ onNavigate, isExpert = false }: { onNavigate?: () => void; isExpert?: boolean }) {
  const pathname = usePathname();
  const isAdmin = useIsAdmin();

  return (
    <nav className="flex flex-col gap-0.5" aria-label="Navigation principale">
      {NAV_ITEMS.map((item) => (
        <NavLink key={item.href} item={item} active={isNavItemActive(pathname, item.href)} onNavigate={onNavigate} />
      ))}

      <SectionTitle>
        <span>Expert</span>
        {!isExpert && <span className="text-foreground-muted/70">24,99 €/mois</span>}
      </SectionTitle>
      {EXPERT_NAV_ITEMS.map((item) => (
        <NavLink
          key={item.href}
          item={isExpert ? item : { ...item, href: "/pricing" }}
          active={isExpert && isNavItemActive(pathname, item.href)}
          onNavigate={onNavigate}
          locked={!isExpert}
        />
      ))}

      <SectionTitle>Compte</SectionTitle>
      {ACCOUNT_NAV_ITEMS.map((item) => (
        <NavLink key={item.href} item={item} active={isNavItemActive(pathname, item.href)} onNavigate={onNavigate} />
      ))}

      {isAdmin && (
        <>
          <SectionTitle>Admin</SectionTitle>
          {ADMIN_NAV_ITEMS.map((item) => (
            <NavLink key={item.href} item={item} active={isNavItemActive(pathname, item.href)} onNavigate={onNavigate} />
          ))}
        </>
      )}
    </nav>
  );
}

/** Libellé de la page courante (fil d'Ariane de la barre du haut). */
export function pageTrail(pathname: string): string[] {
  if (pathname.startsWith("/dashboard/expert")) {
    const item = EXPERT_NAV_ITEMS.find((i) => i.href !== "/dashboard/expert" && isNavItemActive(pathname, i.href));
    return item ? ["Expert", item.label] : ["Expert"];
  }
  const all = [...NAV_ITEMS, ...ACCOUNT_NAV_ITEMS, ...ADMIN_NAV_ITEMS];
  const item = all.find((i) => isNavItemActive(pathname, i.href));
  return [item?.label ?? "Tableau de bord"];
}
