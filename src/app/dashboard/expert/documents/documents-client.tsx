"use client";

import { useRef, useState } from "react";
import { ExpertApiError, expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";
import { DOC_ACCEPT, DOC_MAX_BYTES, type DocOutput, type DocQuizQuestion, type ExpertDocument } from "@/lib/expert/documents";

type Tab = "analyse" | "question" | "quiz" | "exercises" | "path";
const TABS: { id: Tab; label: string }[] = [
  { id: "analyse", label: "Analyse" },
  { id: "question", label: "Questions" },
  { id: "quiz", label: "Quiz" },
  { id: "exercises", label: "Exercices" },
  { id: "path", label: "Parcours" },
];

function Quiz({ questions }: { questions: DocQuizQuestion[] }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const score = questions.filter((q, i) => answers[i] === q.answerIndex).length;
  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <div key={i} className="rounded-xl border border-border-subtle p-4">
          <p className="text-sm font-medium text-foreground">{i + 1}. {q.question}</p>
          <div className="mt-3 space-y-2">
            {q.choices.map((c, ci) => {
              const selected = answers[i] === ci;
              const state = checked ? (ci === q.answerIndex ? "good" : selected ? "bad" : "none") : selected ? "sel" : "none";
              return (
                <button
                  key={ci}
                  type="button"
                  disabled={checked}
                  onClick={() => setAnswers((a) => ({ ...a, [i]: ci }))}
                  className={`block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    state === "good" ? "border-success/50 bg-success/10 text-foreground" : state === "bad" ? "border-danger/50 bg-danger/10 text-foreground" : state === "sel" ? "border-accent-violet/60 bg-accent-violet/10 text-foreground" : "border-border-subtle text-foreground-muted hover:border-overlay/25"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          {checked && <p className="mt-2 text-xs text-foreground-muted">{q.explanation}</p>}
        </div>
      ))}
      {checked ? (
        <div className="flex items-center justify-between rounded-xl bg-overlay/[0.04] p-4">
          <span className="text-sm font-semibold text-foreground">Score : {score} / {questions.length}</span>
          <Button variant="secondary" onClick={() => { setAnswers({}); setChecked(false); }}>Recommencer</Button>
        </div>
      ) : (
        <Button disabled={Object.keys(answers).length < questions.length} onClick={() => setChecked(true)}>Corriger</Button>
      )}
    </div>
  );
}

export function DocumentsClient({
  initialDocuments,
  initialOutputs,
}: {
  initialDocuments: ExpertDocument[];
  initialOutputs: Record<string, DocOutput[]>;
}) {
  const [docs, setDocs] = useState(initialDocuments);
  const [outputs, setOutputs] = useState(initialOutputs);
  const [selectedId, setSelectedId] = useState<string | null>(initialDocuments[0]?.id ?? null);
  const [tab, setTab] = useState<Tab>("analyse");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const selected = docs.find((d) => d.id === selectedId) ?? null;
  const docOutputs = selected ? outputs[selected.id] ?? [] : [];

  async function upload(file: File) {
    if (file.size > DOC_MAX_BYTES) {
      setError("Fichier trop lourd (4 Mo maximum).");
      return;
    }
    setBusy("upload");
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/expert/documents", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as { document?: ExpertDocument; error?: string } | null;
      if (!response.ok || !data?.document) throw new ExpertApiError(data?.error ?? "Import impossible. Réessaie.", response.status);
      setDocs((d) => [data.document!, ...d]);
      setSelectedId(data.document.id);
      setTab("analyse");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import impossible.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function act(kind: Exclude<Tab, "analyse">, prompt?: string) {
    if (!selected) return;
    setBusy(kind);
    setError(null);
    try {
      const { output } = await expertFetch<{ output: DocOutput }>(`/api/expert/documents/${selected.id}/action`, { kind, prompt });
      setOutputs((o) => ({ ...o, [selected.id]: [output, ...(o[selected.id] ?? [])] }));
      if (kind === "question") setQuestion("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Génération impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(doc: ExpertDocument) {
    if (!confirm(`Supprimer « ${doc.title} » et tout ce qui en a été généré ?`)) return;
    try {
      await expertFetch(`/api/expert/documents/${doc.id}`, undefined, "DELETE");
      setDocs((d) => d.filter((x) => x.id !== doc.id));
      setSelectedId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    }
  }

  const latest = <K extends DocOutput["kind"]>(kind: K) => docOutputs.find((o) => o.kind === kind) as Extract<DocOutput, { kind: K }> | undefined;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-2">
        <input ref={fileRef} type="file" accept={DOC_ACCEPT} className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        <Button fullWidth disabled={busy === "upload"} onClick={() => fileRef.current?.click()}>
          {busy === "upload" ? "Analyse du document…" : "+ Importer un document"}
        </Button>
        <p className="px-1 text-[11px] text-foreground-muted">PDF, Word (.docx), TXT, MD ou CSV · 4 Mo max</p>
        {docs.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => { setSelectedId(d.id); setTab("analyse"); }}
            className={`w-full rounded-xl border p-3 text-left transition-colors ${d.id === selectedId ? "border-accent-violet/40 bg-accent-violet/10" : "border-border-subtle bg-background-card hover:border-overlay/20"}`}
          >
            <span className="block truncate text-sm font-medium text-foreground">{d.title}</span>
            <span className="mt-1 block truncate text-xs text-foreground-muted">{d.fileName}</span>
          </button>
        ))}
      </aside>

      <section className="min-w-0">
        {error && <p className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-light">{error}</p>}
        {!selected ? (
          <div className="rounded-2xl border border-dashed border-border-subtle bg-background-card p-8 text-center">
            <p className="text-sm font-medium text-foreground">Importe ton premier document</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Cours, rapport, article, fiche technique… Tavyra l&apos;analyse, répond à tes questions et le transforme en quiz, exercices et parcours.
            </p>
            <Button className="mt-5" disabled={busy === "upload"} onClick={() => fileRef.current?.click()}>
              {busy === "upload" ? "Analyse du document…" : "Choisir un fichier"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-foreground">{selected.title}</h2>
                <p className="text-xs text-foreground-muted">{selected.fileName}</p>
              </div>
              <button type="button" onClick={() => void remove(selected)} className="text-xs text-foreground-muted hover:text-danger-light">
                Supprimer
              </button>
            </div>

            <div className="flex gap-1 overflow-x-auto rounded-xl border border-border-subtle bg-background-card p-1">
              {TABS.map((t) => (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors ${tab === t.id ? "bg-brand-via text-white" : "text-foreground-muted hover:text-foreground"}`}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
              {tab === "analyse" && selected.analysis && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Résumé</h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">{selected.analysis.summary}</p>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Informations clés</h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-foreground">{selected.analysis.keyPoints.map((k) => <li key={k}>• {k}</li>)}</ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Notions</h3>
                    <dl className="mt-2 space-y-2 text-sm">
                      {selected.analysis.concepts.map((c) => (
                        <div key={c.term}><dt className="font-medium text-foreground">{c.term}</dt><dd className="text-foreground-muted">{c.definition}</dd></div>
                      ))}
                    </dl>
                  </div>
                </div>
              )}

              {tab === "question" && (
                <div className="space-y-4">
                  <form onSubmit={(e) => { e.preventDefault(); if (question.trim()) void act("question", question.trim()); }} className="flex gap-2">
                    <input value={question} onChange={(e) => setQuestion(e.target.value.slice(0, 1000))} placeholder="Pose une question sur ce document…" className="flex-1 rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none" />
                    <Button type="submit" disabled={busy === "question" || !question.trim()}>{busy === "question" ? "…" : "Demander"}</Button>
                  </form>
                  {selected.analysis && (
                    <div className="flex flex-wrap gap-2">
                      {selected.analysis.suggestedQuestions.map((q) => (
                        <button key={q} type="button" onClick={() => void act("question", q)} className="rounded-full border border-border-subtle px-3 py-1 text-xs text-foreground-muted hover:border-accent-violet/40 hover:text-foreground">{q}</button>
                      ))}
                    </div>
                  )}
                  {docOutputs.filter((o): o is Extract<DocOutput, { kind: "question" }> => o.kind === "question").map((o) => (
                    <div key={o.id} className="rounded-xl border border-border-subtle p-4">
                      <p className="text-sm font-medium text-foreground">{o.prompt}</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{o.result.answer}</p>
                      {o.result.excerpts.map((x) => <blockquote key={x} className="mt-2 border-l-2 border-accent-violet/40 pl-3 text-xs italic text-foreground-muted">« {x} »</blockquote>)}
                    </div>
                  ))}
                </div>
              )}

              {tab === "quiz" && (
                <div className="space-y-4">
                  <Button variant={latest("quiz") ? "secondary" : "primary"} disabled={busy === "quiz"} onClick={() => void act("quiz")}>
                    {busy === "quiz" ? "Création du quiz…" : latest("quiz") ? "Générer un nouveau quiz" : "Générer un quiz"}
                  </Button>
                  {latest("quiz") && <Quiz key={latest("quiz")!.id} questions={latest("quiz")!.result.questions} />}
                </div>
              )}

              {tab === "exercises" && (
                <div className="space-y-4">
                  <Button variant={latest("exercises") ? "secondary" : "primary"} disabled={busy === "exercises"} onClick={() => void act("exercises")}>
                    {busy === "exercises" ? "Création des exercices…" : latest("exercises") ? "Générer d'autres exercices" : "Générer des exercices"}
                  </Button>
                  {latest("exercises")?.result.exercises.map((ex, i) => {
                    const key = `${latest("exercises")!.id}-${i}`;
                    return (
                      <div key={key} className="rounded-xl border border-border-subtle p-4">
                        <p className="text-sm font-semibold text-foreground">{ex.title}</p>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{ex.instructions}</p>
                        <button type="button" onClick={() => setRevealed((r) => ({ ...r, [key]: !r[key] }))} className="mt-3 text-xs font-medium text-accent-violet-light">
                          {revealed[key] ? "Masquer le corrigé" : "Voir le corrigé"}
                        </button>
                        {revealed[key] && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-overlay/[0.04] p-3 text-sm text-foreground-muted">{ex.solution}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === "path" && (
                <div className="space-y-4">
                  <Button variant={latest("path") ? "secondary" : "primary"} disabled={busy === "path"} onClick={() => void act("path")}>
                    {busy === "path" ? "Création du parcours…" : latest("path") ? "Recréer le parcours" : "Transformer en parcours d'apprentissage"}
                  </Button>
                  {latest("path") && (
                    <div>
                      <h3 className="text-base font-semibold text-foreground">{latest("path")!.result.title}</h3>
                      <ol className="mt-3 space-y-3">
                        {latest("path")!.result.steps.map((s, i) => (
                          <li key={i} className="rounded-xl border border-border-subtle p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Étape {i + 1}</p>
                            <p className="mt-1 text-sm font-semibold text-foreground">{s.title}</p>
                            <p className="mt-1 text-xs text-accent-violet-light">{s.objective}</p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{s.content}</p>
                            <p className="mt-2 rounded-lg bg-overlay/[0.04] p-3 text-sm text-foreground-muted"><span className="font-medium text-foreground">Pratique :</span> {s.practice}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
