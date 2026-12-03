"use client";

import { useEffect, useRef, useState } from "react";
import { MarkdownContent } from "@/components/markdown-content";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";

type Message = { id: string; role: "user" | "assistant"; content: string; channel: "text" | "voice" };

const STARTERS = [
  "Aide-moi à faire le point sur ma progression",
  "Donne-moi un exercice adapté à mon niveau",
  "Quelles sont mes principales difficultés ?",
  "Comment organiser ma semaine d'apprentissage ?",
];

export function MentorClient({
  initialMessages,
  initialGoals,
  initialLevel,
  memorySummary,
  difficulties,
}: {
  initialMessages: Message[];
  initialGoals: string;
  initialLevel: string;
  memorySummary: string;
  difficulties: string[];
}) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [goals, setGoals] = useState(initialGoals);
  const [level, setLevel] = useState(initialLevel);
  const [profileState, setProfileState] = useState<"idle" | "saving" | "saved">("idle");
  const [profileOpen, setProfileOpen] = useState(!initialGoals);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    setError(null);
    setInput("");
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content, channel: "text" }]);
    setSending(true);
    try {
      const { reply } = await expertFetch<{ reply: string }>("/api/expert/mentor/message", {
        message: content,
        channel: "text",
      });
      setMessages((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", content: reply, channel: "text" }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setMessages((m) => m.slice(0, -1));
      setInput(content);
    } finally {
      setSending(false);
    }
  }

  async function saveProfile(resetMemory = false) {
    setProfileState("saving");
    setError(null);
    try {
      await expertFetch("/api/expert/mentor/profile", { goals, level, resetMemory });
      if (resetMemory) setMessages([]);
      setProfileState("saved");
      setTimeout(() => setProfileState("idle"), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
      setProfileState("idle");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="flex min-h-[32rem] flex-col rounded-2xl border border-border-subtle bg-background-card">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" style={{ maxHeight: "60vh" }}>
          {messages.length === 0 && !sending && (
            <div className="py-6 text-center">
              <p className="text-sm font-medium text-foreground">Ton mentor est prêt.</p>
              <p className="mt-1 text-xs text-foreground-muted">
                Pose une question, parle de ton objectif ou demande un exercice.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-border-subtle bg-overlay/[0.03] px-3 py-1.5 text-xs text-foreground-muted transition-colors hover:border-accent-violet/40 hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-brand-via px-3.5 py-2 text-sm text-white">
                  {m.channel === "voice" && <span className="mr-1 opacity-70">🎙</span>}
                  {m.content}
                </p>
              </div>
            ) : (
              <div key={m.id} className="max-w-[92%] rounded-2xl rounded-tl-sm bg-overlay/[0.04] px-4 py-3 text-sm text-foreground">
                <MarkdownContent content={m.content} />
              </div>
            ),
          )}
          {sending && (
            <div className="w-fit rounded-2xl bg-overlay/[0.04] px-4 py-3 text-sm text-foreground-muted">
              Ton mentor réfléchit…
            </div>
          )}
          <div ref={endRef} />
        </div>
        {error && <p className="px-4 pb-2 text-xs text-danger-light sm:px-6">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 border-t border-border-subtle p-3 sm:p-4"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={2}
            placeholder="Écris à ton mentor…"
            className="min-h-[2.75rem] flex-1 resize-none rounded-xl border border-border-subtle bg-background-elevated px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-accent-violet/50 focus:outline-none"
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            Envoyer
          </Button>
        </form>
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-border-subtle bg-background-card p-4">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="flex w-full items-center justify-between text-sm font-semibold text-foreground"
          >
            Ce que ton mentor sait de toi
            <span className="text-xs text-foreground-muted">{profileOpen ? "Masquer" : "Modifier"}</span>
          </button>
          {profileOpen && (
            <div className="mt-3 space-y-3">
              <label className="block text-xs text-foreground-muted">
                Tes objectifs
                <textarea
                  value={goals}
                  onChange={(e) => setGoals(e.target.value.slice(0, 600))}
                  rows={3}
                  placeholder="Ex. lancer ma boutique en ligne d'ici 3 mois"
                  className="mt-1 w-full resize-none rounded-lg border border-border-subtle bg-background-elevated px-2.5 py-2 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
                />
              </label>
              <label className="block text-xs text-foreground-muted">
                Ton niveau actuel
                <input
                  value={level}
                  onChange={(e) => setLevel(e.target.value.slice(0, 200))}
                  placeholder="Ex. débutant en marketing"
                  className="mt-1 w-full rounded-lg border border-border-subtle bg-background-elevated px-2.5 py-2 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
                />
              </label>
              <Button fullWidth disabled={profileState === "saving"} onClick={() => saveProfile(false)}>
                {profileState === "saved" ? "Enregistré ✓" : profileState === "saving" ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          )}
          {memorySummary && (
            <p className="mt-4 border-t border-border-subtle pt-3 text-xs leading-relaxed text-foreground-muted">
              <span className="font-medium text-foreground">Mémoire :</span> {memorySummary}
            </p>
          )}
          {difficulties.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-foreground">Points à travailler</p>
              <ul className="mt-1 space-y-1 text-xs text-foreground-muted">
                {difficulties.map((d) => (
                  <li key={d}>• {d}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (confirm("Effacer la conversation et la mémoire du mentor ?")) saveProfile(true);
          }}
          className="w-full text-center text-xs text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
        >
          Effacer la conversation et la mémoire
        </button>
      </aside>
    </div>
  );
}
