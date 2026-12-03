"use client";

import Link from "next/link";
import { useState } from "react";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";
import {
  EXAM_DIFFICULTIES,
  EXAM_PASS_PERCENT,
  type Certificate,
  type ExamResults,
  type ExamSummary,
  type PublicExamQuestions,
  type StoredExamQuestions,
} from "@/lib/expert/exams";

export type ExamView = ExamSummary & {
  publicQuestions: PublicExamQuestions | null; // non soumis
  review: { questions: StoredExamQuestions; results: ExamResults } | null; // soumis
};

type Source = { id: string; title: string };
const inputClass = "mt-1.5 w-full rounded-xl border border-border-subtle bg-background-elevated px-3 py-2.5 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none";

function Review({ exam }: { exam: ExamView }) {
  if (!exam.review) return null;
  const { questions, results } = exam.review;
  return (
    <div className="space-y-3">
      {questions.mcq.map((q, i) => {
        const r = results.mcq[i];
        return (
          <div key={i} className="rounded-xl border border-border-subtle p-4">
            <p className="text-sm font-medium text-foreground">{i + 1}. {q.question}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {q.choices.map((c, ci) => (
                <li key={ci} className={ci === q.answerIndex ? "text-success-light" : ci === r?.selected ? "text-danger-light line-through" : "text-foreground-muted"}>
                  {ci === q.answerIndex ? "✓ " : ci === r?.selected ? "✗ " : "• "}{c}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-foreground-muted">{q.explanation}</p>
          </div>
        );
      })}
      {results.open.map((r, i) => (
        <div key={`o-${i}`} className="rounded-xl border border-border-subtle p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">Question ouverte {i + 1}</p>
            <span className="text-xs font-semibold text-foreground">{r.points} / {r.maxPoints}</span>
          </div>
          <p className="mt-1 text-sm text-foreground-muted">{questions.open[i]?.question}</p>
          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-overlay/[0.04] p-2 text-sm text-foreground">{r.answer || "(pas de réponse)"}</p>
          <p className="mt-2 text-sm text-foreground">{r.feedback}</p>
          <p className="mt-1 text-xs text-foreground-muted">Attendu : {r.expected}</p>
        </div>
      ))}
    </div>
  );
}

export function ExamsClient({
  initialExams,
  certificates: initialCertificates,
  courses,
  documents,
}: {
  initialExams: ExamView[];
  certificates: Certificate[];
  courses: Source[];
  documents: Source[];
}) {
  const [exams, setExams] = useState(initialExams);
  const [certificates, setCertificates] = useState(initialCertificates);
  const [view, setView] = useState<{ mode: "new" } | { mode: "exam"; id: string }>(() => {
    const open = initialExams.find((e) => !e.submittedAt);
    return open ? { mode: "exam", id: open.id } : { mode: "new" };
  });
  const [form, setForm] = useState({ sourceKind: "topic" as "topic" | "course" | "document", topic: "", sourceId: "", difficulty: "intermediaire" });
  const [mcq, setMcq] = useState<Record<number, number>>({});
  const [open, setOpen] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<"create" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastCert, setLastCert] = useState<Certificate | null>(null);

  const current = view.mode === "exam" ? exams.find((e) => e.id === view.id) ?? null : null;

  async function create() {
    setBusy("create");
    setError(null);
    try {
      const { exam } = await expertFetch<{ exam: { id: string; title: string; difficulty: ExamView["difficulty"]; questions: PublicExamQuestions } }>("/api/expert/exams", {
        sourceKind: form.sourceKind,
        topic: form.sourceKind === "topic" ? form.topic : undefined,
        sourceId: form.sourceKind !== "topic" ? form.sourceId : undefined,
        difficulty: form.difficulty,
      });
      const ev: ExamView = { id: exam.id, title: exam.title, sourceKind: form.sourceKind, difficulty: exam.difficulty, score: null, total: null, passed: null, createdAt: new Date().toISOString(), submittedAt: null, publicQuestions: exam.questions, review: null };
      setExams((x) => [ev, ...x]);
      setMcq({});
      setOpen({});
      setLastCert(null);
      setView({ mode: "exam", id: exam.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function submit(exam: ExamView) {
    if (!exam.publicQuestions) return;
    setBusy("submit");
    setError(null);
    try {
      const data = await expertFetch<{ score: number; total: number; percent: number; passed: boolean; results: ExamResults; certificate: Certificate | null }>(`/api/expert/exams/${exam.id}/submit`, {
        mcq: exam.publicQuestions.mcq.map((_, i) => mcq[i] ?? -1),
        open: exam.publicQuestions.open.map((_, i) => open[i] ?? ""),
      });
      // Les bonnes réponses ne sont connues qu'après correction : on recharge la page pour la revue complète.
      setExams((x) => x.map((e) => (e.id === exam.id ? { ...e, score: data.score, total: data.total, passed: data.passed, submittedAt: new Date().toISOString() } : e)));
      if (data.certificate) {
        setCertificates((c) => [data.certificate!, ...c]);
        setLastCert(data.certificate);
      }
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Correction impossible.");
    } finally {
      setBusy(null);
    }
  }

  const answeredCount = current?.publicQuestions ? Object.keys(mcq).length : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-4">
        <Button fullWidth onClick={() => setView({ mode: "new" })}>+ Nouvel examen</Button>
        {certificates.length > 0 && (
          <div>
            <p className="px-1 text-xs font-semibold uppercase tracking-wide text-foreground-muted">Mes certificats</p>
            <div className="mt-2 space-y-2">
              {certificates.map((c) => (
                <Link key={c.id} href={`/dashboard/expert/examens/certificat/${c.id}`} className="block rounded-xl border border-success/30 bg-success/[0.06] p-3">
                  <span className="block truncate text-sm font-medium text-foreground">🏅 {c.title}</span>
                  <span className="mt-0.5 block text-xs text-foreground-muted">{c.scorePercent} % · {c.code}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-foreground-muted">Mes examens</p>
          <div className="mt-2 space-y-2">
            {exams.map((e) => (
              <button key={e.id} type="button" onClick={() => setView({ mode: "exam", id: e.id })} className={`w-full rounded-xl border p-3 text-left ${view.mode === "exam" && view.id === e.id ? "border-accent-violet/40 bg-accent-violet/10" : "border-border-subtle bg-background-card hover:border-overlay/20"}`}>
                <span className="block truncate text-sm font-medium text-foreground">{e.title}</span>
                <span className="mt-0.5 block text-xs text-foreground-muted">
                  {e.submittedAt ? `${e.score}/${e.total} · ${e.passed ? "Réussi" : "Non réussi"}` : "À terminer"}
                </span>
              </button>
            ))}
            {exams.length === 0 && <p className="px-1 text-xs text-foreground-muted">Aucun examen pour l&apos;instant.</p>}
          </div>
        </div>
      </aside>

      <section className="min-w-0">
        {error && <p className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-light">{error}</p>}
        {lastCert && (
          <div className="mb-4 rounded-2xl border border-success/40 bg-success/10 p-4 text-sm text-foreground">
            🎉 Examen réussi ! Ton certificat est disponible.{" "}
            <Link className="font-semibold underline" href={`/dashboard/expert/examens/certificat/${lastCert.id}`}>Voir mon certificat</Link>
          </div>
        )}

        {view.mode === "new" || !current ? (
          <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">Passer un examen</h2>
            <p className="mt-1 text-sm text-foreground-muted">
              12 questions à choix multiple + 3 questions ouvertes, corrigées automatiquement. Certificat Tavyra à partir de {EXAM_PASS_PERCENT} %.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm text-foreground">
                Porte sur
                <select value={form.sourceKind} onChange={(e) => setForm({ ...form, sourceKind: e.target.value as typeof form.sourceKind, sourceId: "" })} className={inputClass}>
                  <option value="topic">Un sujet libre</option>
                  <option value="course" disabled={courses.length === 0}>Une de mes formations</option>
                  <option value="document" disabled={documents.length === 0}>Un de mes documents</option>
                </select>
              </label>
              <label className="block text-sm text-foreground">
                Difficulté
                <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className={inputClass}>
                  {EXAM_DIFFICULTIES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </label>
            </div>
            {form.sourceKind === "topic" ? (
              <label className="mt-4 block text-sm text-foreground">
                Sujet
                <input required minLength={3} maxLength={200} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Ex. les bases du marketing digital" className={inputClass} />
              </label>
            ) : (
              <label className="mt-4 block text-sm text-foreground">
                {form.sourceKind === "course" ? "Formation" : "Document"}
                <select required value={form.sourceId} onChange={(e) => setForm({ ...form, sourceId: e.target.value })} className={inputClass}>
                  <option value="">Choisir…</option>
                  {(form.sourceKind === "course" ? courses : documents).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </label>
            )}
            <Button type="submit" className="mt-6" disabled={busy === "create"}>{busy === "create" ? "Préparation de l'examen…" : "Commencer l'examen"}</Button>
          </form>
        ) : current.submittedAt ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-background-card p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-foreground">{current.title}</h2>
              <p className={`mt-2 text-3xl font-semibold ${current.passed ? "text-success-light" : "text-warning-light"}`}>
                {current.score} / {current.total}
                <span className="ml-2 text-base font-normal text-foreground-muted">
                  ({current.total ? Math.round(((current.score ?? 0) / current.total) * 100) : 0} %) · {current.passed ? "Réussi" : `Non réussi — ${EXAM_PASS_PERCENT} % requis`}
                </span>
              </p>
            </div>
            <Review exam={current} />
          </div>
        ) : current.publicQuestions ? (
          <form onSubmit={(e) => { e.preventDefault(); void submit(current); }} className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-background-card p-5">
              <h2 className="text-lg font-semibold text-foreground">{current.title}</h2>
              <p className="mt-1 text-xs text-foreground-muted">{answeredCount} / {current.publicQuestions.mcq.length} QCM répondus · une seule soumission possible</p>
            </div>
            {current.publicQuestions.mcq.map((q, i) => (
              <fieldset key={i} className="rounded-xl border border-border-subtle bg-background-card p-4">
                <legend className="sr-only">Question {i + 1}</legend>
                <p className="text-sm font-medium text-foreground">{i + 1}. {q.question}</p>
                <div className="mt-3 space-y-2">
                  {q.choices.map((c, ci) => (
                    <label key={ci} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${mcq[i] === ci ? "border-accent-violet/60 bg-accent-violet/10 text-foreground" : "border-border-subtle text-foreground-muted hover:border-overlay/25"}`}>
                      <input type="radio" name={`q${i}`} checked={mcq[i] === ci} onChange={() => setMcq((m) => ({ ...m, [i]: ci }))} className="accent-[var(--brand-via)]" />
                      {c}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {current.publicQuestions.open.map((q, i) => (
              <div key={`o${i}`} className="rounded-xl border border-border-subtle bg-background-card p-4">
                <p className="text-sm font-medium text-foreground">Question ouverte {i + 1} — {q.question}</p>
                <textarea value={open[i] ?? ""} onChange={(e) => setOpen((o) => ({ ...o, [i]: e.target.value.slice(0, 3000) }))} rows={4} className={`${inputClass} resize-y`} placeholder="Ta réponse…" />
              </div>
            ))}
            <Button type="submit" disabled={busy === "submit"}>{busy === "submit" ? "Correction en cours…" : "Rendre ma copie"}</Button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
