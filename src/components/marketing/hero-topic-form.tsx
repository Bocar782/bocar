"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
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

  function go(value: string) {
    const clean = sanitizeTopicParam(value);
    if (isLoggedIn) {
      router.push(clean ? createPathForTopic(clean) : "/dashboard/creer");
      return;
    }
    router.push(clean ? `/signup?sujet=${encodeURIComponent(clean)}` : "/signup");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    go(topic);
  }

  return (
    <div className="w-full max-w-xl">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-background-card p-2 transition-colors focus-within:border-accent-violet/60 sm:flex-row sm:items-center"
      >
        <label htmlFor={inputId} className="sr-only">
          Que veux-tu apprendre ?
        </label>
        <input
          id={inputId}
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
          className="btn-brand inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-[15px] font-semibold text-white"
        >
          Tester gratuitement →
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
