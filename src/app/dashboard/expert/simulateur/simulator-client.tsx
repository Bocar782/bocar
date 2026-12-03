"use client";

import { useEffect, useRef, useState } from "react";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";
import { SIM_DOMAINS, SIM_MAX_USER_TURNS, SIM_ROLES, type Simulation } from "@/lib/expert/simulations";

const DIFFICULTIES = [
  { value: "facile", label: "Facile" },
  { value: "intermediaire", label: "Intermédiaire" },
  { value: "difficile", label: "Difficile" },
] as const;

const selectClass =
  "mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none";

export function SimulatorClient({ initialSimulations }: { initialSimulations: Simulation[] }) {
  const [sims, setSims] = useState(initialSimulations);
  const [selectedId, setSelectedId] = useState<string | null>(initialSimulations.find((s) => s.status === "in_progress")?.id ?? null);
  const [form, setForm] = useState({ domain: SIM_DOMAINS[0] as string, role: SIM_ROLES[0] as string, difficulty: "intermediaire", situation: "" });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"start" | "turn" | "end" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const selected = sims.find((s) => s.id === selectedId) ?? null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [selected?.messages.length, busy]);

  function replace(sim: Simulation) {
    setSims((list) => (list.some((s) => s.id === sim.id) ? list.map((s) => (s.id === sim.id ? sim : s)) : [sim, ...list]));
  }

  async function start() {
    setBusy("start");
    setError(null);
    try {
      const { simulation } = await expertFetch<{ simulation: Simulation }>("/api/expert/simulations", form);
      replace(simulation);
      setSelectedId(simulation.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lancement impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function turn() {
    if (!selected || !input.trim()) return;
    const message = input.trim();
    setInput("");
    setBusy("turn");
    setError(null);
    replace({ ...selected, messages: [...selected.messages, { role: "user", content: message }] });
    try {
      const { simulation } = await expertFetch<{ simulation: Simulation }>(`/api/expert/simulations/${selected.id}/turn`, { message });
      replace(simulation);
    } catch (e) {
      replace(selected);
      setInput(message);
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function end() {
    if (!selected) return;
    setBusy("end");
    setError(null);
    try {
      const { simulation } = await expertFetch<{ simulation: Simulation }>(`/api/expert/simulations/${selected.id}/end`, {});
      replace(simulation);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Évaluation impossible.");
    } finally {
      setBusy(null);
    }
  }

  const userTurns = selected ? selected.messages.filter((m) => m.role === "user").length : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-2">
        <Button fullWidth onClick={() => setSelectedId(null)}>
          + Nouvelle simulation
        </Button>
        {sims.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedId(s.id)}
            className={`w-full rounded-xl border p-3 text-left transition-colors ${
              s.id === selectedId ? "border-accent-violet/40 bg-accent-violet/10" : "border-border-subtle bg-background-card hover:border-overlay/20"
            }`}
          >
            <span className="block truncate text-sm font-medium text-foreground">{s.title}</span>
            <span className="mt-1 block text-xs text-foreground-muted">
              {s.domain} · {s.status === "completed" ? `Note ${s.score}/100` : "En cours"}
            </span>
          </button>
        ))}
      </aside>

      <section className="min-w-0">
        {error && <p className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-light">{error}</p>}

        {!selected ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
            className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6"
          >
            <h2 className="text-base font-semibold text-foreground">Prépare ta simulation</h2>
            <p className="mt-1 text-sm text-foreground-muted">
              L&apos;IA crée une situation réaliste et joue le rôle choisi. Tu décides, elle réagit. À la fin, tu reçois une note et l&apos;analyse de tes décisions.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <label className="block text-sm text-foreground">
                Domaine
                <select value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} className={selectClass}>
                  {SIM_DOMAINS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </label>
              <label className="block text-sm text-foreground">
                L&apos;IA joue
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={selectClass}>
                  {SIM_ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </label>
              <label className="block text-sm text-foreground">
                Difficulté
                <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className={selectClass}>
                  {DIFFICULTIES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </label>
            </div>
            <label className="mt-4 block text-sm text-foreground">
              Situation précise (facultatif)
              <textarea value={form.situation} onChange={(e) => setForm({ ...form, situation: e.target.value.slice(0, 600) })} rows={2} placeholder="Ex. je présente ma marque de cosmétiques à un investisseur pour lever 50 000 €" className={`${selectClass} resize-none`} />
            </label>
            <Button type="submit" className="mt-6" disabled={busy === "start"}>
              {busy === "start" ? "Préparation du scénario…" : "Lancer la simulation"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-accent-violet-light">
                {selected.domain} · l&apos;IA joue : {selected.aiRole}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">{selected.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{selected.context}</p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-background-card">
              <div className="space-y-3 overflow-y-auto p-4 sm:p-5" style={{ maxHeight: "50vh" }}>
                {selected.messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-brand-via px-3.5 py-2 text-sm text-white">{m.content}</p>
                    </div>
                  ) : (
                    <div key={i}>
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">{selected.aiRole}</p>
                      <p className="max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-overlay/[0.04] px-3.5 py-2 text-sm text-foreground">{m.content}</p>
                    </div>
                  ),
                )}
                {busy === "turn" && <p className="text-sm text-foreground-muted">{selected.aiRole} réfléchit…</p>}
                <div ref={endRef} />
              </div>

              {selected.status === "in_progress" && (
                <div className="border-t border-border-subtle p-3 sm:p-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void turn();
                    }}
                    className="flex items-end gap-2"
                  >
                    <textarea
                      value={input}
                      onChange={(e) => setInput(e.target.value.slice(0, 2000))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void turn();
                        }
                      }}
                      rows={2}
                      placeholder="Ta réponse ou ta décision…"
                      className="min-h-[2.75rem] flex-1 resize-none rounded-xl border border-border-subtle bg-background-elevated px-3 py-2 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
                    />
                    <Button type="submit" disabled={busy !== null || !input.trim() || userTurns >= SIM_MAX_USER_TURNS}>
                      Répondre
                    </Button>
                  </form>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-foreground-muted">
                      {userTurns} / {SIM_MAX_USER_TURNS} échanges
                    </span>
                    <Button variant="secondary" disabled={busy !== null || userTurns === 0} onClick={() => void end()}>
                      {busy === "end" ? "Analyse en cours…" : "Terminer et obtenir mon évaluation"}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {selected.evaluation && (
              <div className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-foreground">Ton évaluation</h3>
                  <span className={`text-2xl font-semibold ${selected.evaluation.score >= 70 ? "text-success-light" : selected.evaluation.score >= 50 ? "text-warning-light" : "text-danger-light"}`}>
                    {selected.evaluation.score}/100
                  </span>
                </div>
                <p className="mt-2 text-sm text-foreground-muted">{selected.evaluation.verdict}</p>
                {selected.evaluation.goodDecisions.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold text-success-light">Bonnes décisions</p>
                    <ul className="mt-1 space-y-1 text-sm text-foreground">{selected.evaluation.goodDecisions.map((g) => <li key={g}>✓ {g}</li>)}</ul>
                  </div>
                )}
                {selected.evaluation.mistakes.length > 0 && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs font-semibold text-warning-light">Erreurs à corriger</p>
                    {selected.evaluation.mistakes.map((m) => (
                      <div key={m.what} className="rounded-xl bg-overlay/[0.03] p-3 text-sm">
                        <p className="font-medium text-foreground">{m.what}</p>
                        <p className="mt-1 text-foreground-muted">Pourquoi : {m.why}</p>
                        <p className="mt-1 text-foreground">Mieux : {m.better}</p>
                      </div>
                    ))}
                  </div>
                )}
                {selected.evaluation.advice.length > 0 && (
                  <ul className="mt-4 space-y-1 text-sm text-foreground-muted">{selected.evaluation.advice.map((a) => <li key={a}>→ {a}</li>)}</ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
