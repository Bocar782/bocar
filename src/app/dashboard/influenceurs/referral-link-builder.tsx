"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { buildReferralLink, slugifyReferralName } from "@/lib/referrals/code";

// Générateur de lien perso : « Léa Martin » → tavyra.app/?ref=lea-martin.
// Aucun enregistrement nécessaire : un lien commence à compter dès sa
// première visite.
export function ReferralLinkBuilder({ siteUrl }: { siteUrl: string }) {
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const code = slugifyReferralName(name);
  const link = code ? buildReferralLink(siteUrl, code) : "";

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers refusé : le lien reste sélectionnable à la main.
    }
  }

  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-sm text-foreground-muted">Nom de l&apos;influenceur</span>
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setCopied(false);
          }}
          placeholder="ex. Léa Martin"
          maxLength={60}
          autoComplete="off"
          className="w-full rounded-xl border border-border-subtle bg-overlay/[0.03] px-4 py-2.5 text-sm text-foreground placeholder:text-foreground-muted/60 outline-none transition-colors focus:border-accent-violet/60 focus:bg-overlay/[0.05]"
        />
      </label>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <p
          className={`min-w-0 flex-1 select-all truncate rounded-xl border border-dashed border-border-subtle px-4 py-2.5 font-mono text-[13px] ${
            link ? "text-foreground" : "text-foreground-muted/70"
          }`}
          aria-live="polite"
        >
          {link || "Le lien apparaîtra ici"}
        </p>
        <Button onClick={copy} disabled={!link} className="shrink-0 sm:w-28">
          {copied ? "Copié ✓" : "Copier"}
        </Button>
      </div>

      {name.trim() !== "" && !code && (
        <p className="mt-2 text-xs text-warning-light">Utilise au moins 2 lettres ou chiffres.</p>
      )}
    </div>
  );
}
