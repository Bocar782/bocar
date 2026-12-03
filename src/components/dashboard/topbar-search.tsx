"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconSearch } from "./icons";

// Recherche globale — redirige vers la bibliothèque avec la requête en
// paramètre (la bibliothèque a déjà la liste complète et le vrai filtre).
// Raccourci clavier « / » pour placer le curseur dans le champ.
export function TopbarSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    router.push(
      trimmed ? `/dashboard/formations?q=${encodeURIComponent(trimmed)}` : "/dashboard/formations",
    );
  }

  return (
    <form onSubmit={handleSubmit} role="search" className="relative w-64 xl:w-72">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground-muted">
        <IconSearch width={14} height={14} />
      </span>
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Rechercher une formation…"
        aria-label="Rechercher une formation"
        className="h-8 w-full rounded-md border border-border-subtle bg-background-card pl-8 pr-8 text-[13px] text-foreground placeholder:text-foreground-muted focus:border-accent-violet/50 focus:outline-none"
      />
      <span className="kbd pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2">/</span>
    </form>
  );
}
