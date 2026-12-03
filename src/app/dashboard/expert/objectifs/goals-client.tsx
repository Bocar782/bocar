"use client";

import { useState } from "react";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";
import { goalProgress, stepDone, type Goal } from "@/lib/expert/goals";

const FREQ_LABEL = { quotidien: "Chaque jour", hebdomadaire: "Chaque semaine", ponctuel: "Une fois" } as const;

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-overlay/[0.08]">
      <div className="h-full rounded-full bg-brand-via transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  );
}

export function GoalsClient({ initialGoals }: { initialGoals: Goal[] }) {
  const [goals, setGoals] = useState<Goal[]>(initialGoals);
  const [selectedId, setSelectedId] = useState<string | null>(initialGoals[0]?.id ?? null);
  const [creating, setCreating] = useState(initialGoals.length === 0);
  const [form, setForm] = useState({ title: "", currentLevel: "", deadline: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const selected = goals.find((g) => g.id === selectedId) ?? null;

  function replace(goal: Goal) {
    setGoals((list) => {
      const exists = list.some((g) => g.id === goal.id);
      return exists ? list.map((g) => (g.id === goal.id ? goal : g)) : [goal, ...list];
    });
  }

  async function create() {
    setBusy("create");
    setError(null);
    try {
      const { goal } = await expertFetch<{ goal: Goal }>("/api/expert/goals", {
        title: form.title,
        currentLevel: form.currentLevel,
        deadline: form.deadline || undefined,
      });
      replace(goal);
      setSelectedId(goal.id);
      setCreating(false);
      setForm({ title: "", currentLevel: "", deadline: "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function toggle(goal: Goal, stepIndex: number, actionIndex: number, done: boolean) {
    // Mise à jour optimiste, annulée en cas d'échec.
    const previous = goal;
    const optimistic = structuredClone(goal);
    optimistic.program.steps[stepIndex].actions[actionIndex].done = done;
    replace(optimistic);
    try {
      const { goal: saved } = await expertFetch<{ goal: Goal }>(`/api/expert/goals/${goal.id}`, { stepIndex, actionIndex, done }, "PATCH");
      replace(saved);
    } catch (e) {
      replace(previous);
      setError(e instanceof Error ? e.message : "Mise à jour impossible.");
    }
  }

  async function adapt(goal: Goal) {
    setBusy("adapt");
    setError(null);
    try {
      const { goal: saved } = await expertFetch<{ goal: Goal }>(`/api/expert/goals/${goal.id}/adapt`, { note });
      replace(saved);
      setNote("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Adaptation impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function archive(goal: Goal) {
    try {
      const { goal: saved } = await expertFetch<{ goal: Goal }>(`/api/expert/goals/${goal.id}`, { status: "archived" }, "PATCH");
      replace(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible.");
    }
  }

  const visible = goals.filter((g) => g.status !== "archived");

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-2">
        <Button fullWidth onClick={() => setCreating(true)}>
          + Nouvel objectif
        </Button>
        {visible.map((g) => {
          const p = goalProgress(g.program);
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setSelectedId(g.id);
                setCreating(false);
              }}
              className={`w-full rounded-xl border p-3 text-left transition-colors ${
                g.id === selectedId && !creating
                  ? "border-accent-violet/40 bg-accent-violet/10"
                  : "border-border-subtle bg-background-card hover:border-overlay/20"
              }`}
            >
              <span className="block truncate text-sm font-medium text-foreground">{g.title}</span>
              <span className="mt-1 block text-xs text-foreground-muted">
                {g.status === "completed" ? "Atteint 🎉" : `${p} % accompli`}
              </span>
              <span className="mt-2 block">
                <ProgressBar value={p} />
              </span>
            </button>
          );
        })}
      </aside>

      <section className="min-w-0">
        {error && <p className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-light">{error}</p>}

        {creating || !selected ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
            className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6"
          >
            <h2 className="text-base font-semibold text-foreground">Définis ton objectif</h2>
            <p className="mt-1 text-sm text-foreground-muted">
              Sois précis : Tavyra en tire un programme en étapes, avec des actions quotidiennes et hebdomadaires.
            </p>
            <label className="mt-5 block text-sm text-foreground">
              Ton objectif
              <input
                required
                minLength={3}
                maxLength={200}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex. réaliser mes 1 000 premiers euros de ventes en ligne"
                className="mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
              />
            </label>
            <label className="mt-4 block text-sm text-foreground">
              Ton niveau actuel
              <input
                required
                minLength={2}
                maxLength={300}
                value={form.currentLevel}
                onChange={(e) => setForm({ ...form, currentLevel: e.target.value })}
                placeholder="Ex. je n'ai jamais vendu en ligne, je connais les réseaux sociaux"
                className="mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
              />
            </label>
            <label className="mt-4 block text-sm text-foreground">
              Échéance (facultatif)
              <input
                maxLength={60}
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                placeholder="Ex. dans 3 mois"
                className="mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
              />
            </label>
            <div className="mt-6 flex gap-3">
              <Button type="submit" disabled={busy === "create"}>
                {busy === "create" ? "Création du programme…" : "Générer mon programme"}
              </Button>
              {goals.length > 0 && (
                <Button variant="secondary" onClick={() => setCreating(false)}>
                  Annuler
                </Button>
              )}
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-foreground">{selected.title}</h2>
                  <p className="mt-1 text-xs text-foreground-muted">
                    Départ : {selected.currentLevel}
                    {selected.deadline ? ` · Échéance : ${selected.deadline}` : ""}
                  </p>
                </div>
                <span className="text-2xl font-semibold text-foreground">{goalProgress(selected.program)} %</span>
              </div>
              <div className="mt-3">
                <ProgressBar value={goalProgress(selected.program)} />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-foreground-muted">{selected.program.summary}</p>
            </div>

            {selected.program.steps.map((step, si) => (
              <div key={`${step.title}-${si}`} className="rounded-2xl border border-border-subtle bg-background-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                  Étape {si + 1} {stepDone(step) && <span className="text-success-light">· validée</span>}
                </p>
                <h3 className="mt-1 text-sm font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1 text-sm text-foreground-muted">{step.description}</p>
                <ul className="mt-3 space-y-2">
                  {step.actions.map((action, ai) => (
                    <li key={`${action.label}-${ai}`}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-overlay/[0.03]">
                        <input
                          type="checkbox"
                          checked={action.done}
                          onChange={(e) => void toggle(selected, si, ai, e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[var(--brand-via)]"
                        />
                        <span className="flex-1 text-sm text-foreground">
                          <span className={action.done ? "text-foreground-muted line-through" : ""}>{action.label}</span>
                          <span className="ml-2 rounded-full bg-overlay/[0.06] px-2 py-0.5 text-[10px] text-foreground-muted">
                            {FREQ_LABEL[action.frequency]}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
              <h3 className="text-sm font-semibold text-foreground">Adapter mon programme</h3>
              <p className="mt-1 text-xs text-foreground-muted">
                Tavyra ajuste la suite selon tes actions réalisées et ton ressenti. Les actions déjà faites restent cochées.
              </p>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 1000))}
                rows={2}
                placeholder="Ex. je manque de temps en semaine, la partie publicité me bloque…"
                className="mt-3 w-full resize-none rounded-xl border border-border-subtle bg-background-elevated px-3 py-2 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap gap-3">
                <Button disabled={busy === "adapt"} onClick={() => void adapt(selected)}>
                  {busy === "adapt" ? "Adaptation en cours…" : "Adapter le programme"}
                </Button>
                <Button variant="secondary" onClick={() => void archive(selected)}>
                  Archiver l&apos;objectif
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
