"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createPathForTopic, MAX_TOPIC_PARAM_LENGTH, sanitizeTopicParam } from "@/lib/topic-param";

const QUICK_TOPICS = ["Investir en bourse", "Lancer une boutique en ligne", "Python pour débutants"];

/**
 * Champ « Que veux-tu apprendre ? » du hero : le visiteur tape son sujet,
 * crée son compte, et arrive directement sur son diagnostic avec ce sujet
 * déjà rempli (déjà connecté : directement sur la page de création).
 */
export function HeroTopicForm({
  isLoggedIn,
  inputId = "hero-topic",
  showIdeas = true,
}: {
  isLoggedIn: boolean;
  /** Identifiant unique du champ (le formulaire est aussi utilisé en bas de page). */
  inputId?: string;
  showIdeas?: boolean;
}) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [pending, startTransition] = useTransition();
  // Destination aussi déclarée en HTML (action + name="sujet") : si le
  // visiteur clique avant que le JavaScript soit chargé (mobile, réseau
  // lent), le navigateur envoie quand même vers la bonne page avec le sujet.
  const target = isLoggedIn ? "/dashboard/creer" : "/signup";

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const clean = sanitizeTopicParam(topic);
    const href = clean
      ? isLoggedIn
        ? createPathForTopic(clean)
        : `/signup?sujet=${encodeURIComponent(clean)}`
      : target;
    // Navigation dans une transition : le bouton affiche un chargement
    // jusqu'à l'arrivée de la page suivante (sinon, sur un serveur lent,
    // le clic semble ne rien faire).
    startTransition(() => router.push(href));
  }

  return (
    <div className="w-full max-w-xl">
      <form
        action={target}
        method="get"
        onSubmit={handleSubmit}
        aria-busy={pending}
        className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-background-card p-2 transition-colors focus-within:border-accent-violet/60 sm:flex-row sm:items-center"
      >
        <label htmlFor={inputId} className="sr-only">
          Que veux-tu apprendre ?
        </label>
        <input
          id={inputId}
          name="sujet"
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={MAX_TOPIC_PARAM_LENGTH}
          placeholder="Que veux-tu apprendre ?"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent px-3 text-base text-foreground placeholder:text-foreground-muted/70 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="btn-brand inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-[15px] font-semibold text-white sm:min-w-[11.5rem] disabled:cursor-wait disabled:opacity-90"
        >
          {pending ? (
            <>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden className="animate-spin">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              C&apos;est parti…
            </>
          ) : (
            "Tester gratuitement →"
          )}
        </button>
      </form>
      {showIdeas && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
          <span>Idées :</span>
          {QUICK_TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className="rounded-md border border-border-subtle px-2.5 py-1 text-foreground-muted transition-colors hover:border-overlay/[0.2] hover:text-foreground"
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
