"use client";

import { useState } from "react";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";
import {
  MISSION_PASS_SCORE,
  missionProgress,
  type Mission,
  type MissionSubmission,
} from "@/lib/expert/missions";

const EXAMPLES = ["E-commerce", "Marketing digital", "Vente B2B", "Gestion de projet", "Création de contenu", "Finance personnelle"];

function ScoreBadge({ score }: { score: number }) {
  const ok = score >= MISSION_PASS_SCORE;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? "bg-success/15 text-success-light" : "bg-warning/15 text-warning-light"}`}>
      {score}/100
    </span>
  );
}

export function MissionsClient({
  initialMissions,
  initialSubmissions,
}: {
  initialMissions: Mission[];
  initialSubmissions: Record<string, MissionSubmission[]>;
}) {
  const [missions, setMissions] = useState(initialMissions);
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [selectedId, setSelectedId] = useState<string | null>(initialMissions[0]?.id ?? null);
  const [creating, setCreating] = useState(initialMissions.length === 0);
  const [form, setForm] = useState({ skill: "", level: "", context: "" });
  const [openStep, setOpenStep] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = missions.find((m) => m.id === selectedId) ?? null;

  function replaceMission(m: Mission) {
    setMissions((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [m, ...list]));
  }

  async function create() {
    setBusy("create");
    setError(null);
    try {
      const { mission } = await expertFetch<{ mission: Mission }>("/api/expert/missions", form);
      replaceMission(mission);
      setSelectedId(mission.id);
      setCreating(false);
      setOpenStep(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function submit(mission: Mission, stepIndex: number) {
    const key = `${mission.id}:${stepIndex}`;
    setBusy(key);
    setError(null);
    try {
      const { mission: updated, submission } = await expertFetch<{ mission: Mission; submission: MissionSubmission }>(
        `/api/expert/missions/${mission.id}/submit`,
        { stepIndex, content: drafts[key] ?? "" },
      );
      replaceMission(updated);
      setSubmissions((s) => ({ ...s, [mission.id]: [submission, ...(s[mission.id] ?? [])] }));
      if (submission.validated) {
        setDrafts((d) => ({ ...d, [key]: "" }));
        const next = updated.steps.findIndex((s) => s.status === "available");
        setOpenStep(next >= 0 ? next : stepIndex);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Évaluation impossible.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-2">
        <Button fullWidth onClick={() => setCreating(true)}>
          + Nouveau projet
        </Button>
        {missions.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setSelectedId(m.id);
              setCreating(false);
              setOpenStep(m.steps.findIndex((s) => s.status === "available"));
            }}
            className={`w-full rounded-xl border p-3 text-left transition-colors ${
              m.id === selectedId && !creating ? "border-accent-violet/40 bg-accent-violet/10" : "border-border-subtle bg-background-card hover:border-overlay/20"
            }`}
          >
            <span className="block truncate text-sm font-medium text-foreground">{m.title}</span>
            <span className="mt-1 block text-xs text-foreground-muted">
              {m.skill} · {m.status === "completed" ? "Terminé 🎉" : `${missionProgress(m)} %`}
            </span>
          </button>
        ))}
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
            <h2 className="text-base font-semibold text-foreground">Quelle compétence veux-tu maîtriser ?</h2>
            <p className="mt-1 text-sm text-foreground-muted">
              Tavyra te crée un vrai projet en plusieurs missions. Chaque travail que tu soumets est évalué par l&apos;IA.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setForm({ ...form, skill: ex })}
                  className="rounded-full border border-border-subtle px-3 py-1 text-xs text-foreground-muted hover:border-accent-violet/40 hover:text-foreground"
                >
                  {ex}
                </button>
              ))}
            </div>
            <label className="mt-4 block text-sm text-foreground">
              Compétence
              <input required minLength={3} maxLength={200} value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })} placeholder="Ex. lancer une boutique e-commerce" className="mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none" />
            </label>
            <label className="mt-4 block text-sm text-foreground">
              Ton niveau (facultatif)
              <input maxLength={200} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} placeholder="Ex. débutant complet" className="mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none" />
            </label>
            <label className="mt-4 block text-sm text-foreground">
              Ton contexte (facultatif)
              <textarea maxLength={600} rows={2} value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} placeholder="Ex. je veux vendre des bijoux faits main, sans budget publicitaire" className="mt-1.5 w-full resize-none rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none" />
            </label>
            <div className="mt-6 flex gap-3">
              <Button type="submit" disabled={busy === "create"}>
                {busy === "create" ? "Création du projet…" : "Créer mon projet"}
              </Button>
              {missions.length > 0 && (
                <Button variant="secondary" onClick={() => setCreating(false)}>
                  Annuler
                </Button>
              )}
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-accent-violet-light">{selected.skill}</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">{selected.title}</h2>
              <p className="mt-2 text-sm text-foreground-muted">{selected.objective}</p>
              <div className="mt-4 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-overlay/[0.08]">
                  <div className="h-full rounded-full bg-brand-via" style={{ width: `${missionProgress(selected)}%` }} />
                </div>
                <span className="text-sm font-semibold text-foreground">{missionProgress(selected)} %</span>
              </div>
            </div>

            {selected.steps.map((step, i) => {
              const key = `${selected.id}:${i}`;
              const isOpen = openStep === i;
              const history = (submissions[selected.id] ?? []).filter((s) => s.stepIndex === i);
              return (
                <div key={key} className={`rounded-2xl border bg-background-card ${step.status === "locked" ? "border-border-subtle opacity-60" : "border-border-subtle"}`}>
                  <button
                    type="button"
                    disabled={step.status === "locked"}
                    onClick={() => setOpenStep(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left sm:p-5"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                        {step.isFinal ? "Mission finale" : `Mission ${i + 1}`}
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold text-foreground">{step.title}</span>
                    </span>
                    <span className="shrink-0 text-xs">
                      {step.status === "validated" ? (
                        <span className="text-success-light">✓ Validée</span>
                      ) : step.status === "locked" ? (
                        <span className="text-foreground-muted">🔒</span>
                      ) : (
                        <span className="text-accent-violet-light">À faire</span>
                      )}
                    </span>
                  </button>
                  {isOpen && step.status !== "locked" && (
                    <div className="space-y-4 border-t border-border-subtle p-4 sm:p-5">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{step.brief}</p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Objectifs</p>
                          <ul className="mt-1 space-y-1 text-sm text-foreground-muted">
                            {step.objectives.map((o) => <li key={o}>• {o}</li>)}
                          </ul>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">Critères d&apos;évaluation</p>
                          <ul className="mt-1 space-y-1 text-sm text-foreground-muted">
                            {step.criteria.map((c) => <li key={c}>• {c}</li>)}
                          </ul>
                        </div>
                      </div>
                      <div className="rounded-xl bg-accent-violet/[0.06] p-3 text-sm text-foreground">
                        <span className="font-semibold">À soumettre :</span> {step.deliverable}
                      </div>
                      <textarea
                        value={drafts[key] ?? ""}
                        onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value.slice(0, 12000) }))}
                        rows={8}
                        placeholder="Rédige ton travail ici (texte, chiffres, plan…)."
                        className="w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-foreground-muted">{(drafts[key] ?? "").length} / 12 000 · validation à {MISSION_PASS_SCORE}/100</span>
                        <Button disabled={busy === key || (drafts[key] ?? "").trim().length < 40} onClick={() => void submit(selected, i)}>
                          {busy === key ? "Évaluation en cours…" : step.status === "validated" ? "Soumettre une nouvelle version" : "Soumettre pour évaluation"}
                        </Button>
                      </div>

                      {history.map((s) => (
                        <div key={s.id} className="rounded-xl border border-border-subtle p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {s.validated ? "Mission validée ✓" : "À retravailler"}
                            </span>
                            <ScoreBadge score={s.score} />
                          </div>
                          <p className="mt-2 text-sm text-foreground-muted">{s.evaluation.verdict}</p>
                          {s.evaluation.strengths.length > 0 && (
                            <div className="mt-3">
                              <p className="text-xs font-semibold text-success-light">Points forts</p>
                              <ul className="mt-1 space-y-0.5 text-sm text-foreground-muted">{s.evaluation.strengths.map((x) => <li key={x}>• {x}</li>)}</ul>
                            </div>
                          )}
                          {s.evaluation.issues.length > 0 && (
                            <div className="mt-3">
                              <p className="text-xs font-semibold text-warning-light">À corriger</p>
                              <ul className="mt-1 space-y-0.5 text-sm text-foreground-muted">{s.evaluation.issues.map((x) => <li key={x}>• {x}</li>)}</ul>
                            </div>
                          )}
                          <p className="mt-3 whitespace-pre-wrap text-sm text-foreground">{s.evaluation.corrections}</p>
                          {s.evaluation.recommendations.length > 0 && (
                            <ul className="mt-2 space-y-0.5 text-xs text-foreground-muted">{s.evaluation.recommendations.map((x) => <li key={x}>→ {x}</li>)}</ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
