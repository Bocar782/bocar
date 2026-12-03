"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBrain, IconChartLine, IconChat, IconTarget } from "@/components/marketing/icons";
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
import type { ComponentType, SVGProps } from "react";

type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

// Prompt 06.1 : nav interne partagée par toutes les pages "app" (tableau de
// bord, bibliothèque, création, assistant, profil) — la lecture de
// formation/d'analyse (/dashboard/formations/[id], /dashboard/analyses/[id])
// reste volontairement hors de ce shell : expérience de lecture immersive,
// pas de sidebar.
export const NAV_ITEMS: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: IconHome },
  { label: "Bibliothèque", href: "/dashboard/formations", icon: IconLibrary },
  { label: "Créer une formation", href: "/dashboard/creer", icon: IconPlusCircle },
  { label: "Assistant", href: "/dashboard/assistant", icon: IconChat },
  { label: "Profil", href: "/dashboard/profil", icon: IconUser },
  { label: "Paramètres", href: "/dashboard/parametres", icon: IconSettings },
];

// Plan Expert : toujours visibles (les non-Expert voient une page de
// présentation verrouillée en cliquant — voir components/expert/expert-locked.tsx).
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

function isActive(pathname: string, href: string) {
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
      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 ${
        active
          ? "bg-accent-violet/[0.12] text-foreground shadow-[inset_0_0_0_1px_rgba(167,139,250,0.18)]"
          : "text-foreground-muted hover:translate-x-0.5 hover:bg-overlay/[0.05] hover:text-foreground"
      }`}
    >
      {active && (
        <span
          aria-hidden
          className="bg-brand absolute -left-4 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full"
        />
      )}
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
          active
            ? "bg-brand text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_6px_16px_-8px_var(--glow)]"
            : "text-foreground-muted group-hover:text-foreground"
        }`}
      >
        <Icon width={18} height={18} />
      </span>
      {item.label}
      {locked && <IconLock width={13} height={13} className="ml-auto opacity-60" aria-label="Réservé au plan Expert" />}
    </Link>
  );
}

export function SidebarNav({ onNavigate, isExpert = false }: { onNavigate?: () => void; isExpert?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => (
        <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={onNavigate} />
      ))}
      <p className="mb-1 mt-5 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground-muted">
        Expert
        {!isExpert && (
          <span className="rounded-full bg-accent-violet/15 px-1.5 py-0.5 text-[10px] tracking-normal text-accent-violet-light">
            24,99 €
          </span>
        )}
      </p>
      {EXPERT_NAV_ITEMS.map((item) => (
        <NavLink
          key={item.href}
          // Sans abonnement Expert, chaque section mène directement aux
          // offres (le serveur redirige aussi, au cas où le lien serait
          // ouvert directement).
          item={isExpert ? item : { ...item, href: "/pricing" }}
          active={isExpert && isActive(pathname, item.href)}
          onNavigate={onNavigate}
          locked={!isExpert}
        />
      ))}
    </nav>
  );
}
