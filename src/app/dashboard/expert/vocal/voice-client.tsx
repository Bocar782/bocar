"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconMic } from "@/components/dashboard/icons";
import { expertFetch } from "@/components/expert/api";
import { Button } from "@/components/ui/button";

// Reconnaissance vocale du navigateur (Web Speech API) : pas de clé API
// supplémentaire. Disponible sur Chrome, Edge et Safari ; sinon on bascule
// sur la saisie au clavier (la réponse reste lue à voix haute).
type RecognitionResult = { 0: { transcript: string }; isFinal: boolean };
type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
};
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Turn = { id: string; role: "user" | "assistant"; content: string };
type Status = "idle" | "listening" | "thinking" | "speaking";

export function VoiceClient({ initialTurns }: { initialTurns: Turn[] }) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [conversation, setConversation] = useState(false);
  const [turns, setTurns] = useState<Turn[]>(initialTurns);
  const [interim, setInterim] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const transcriptRef = useRef("");
  const conversationRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Détection côté client uniquement (après le premier rendu, pour éviter
    // une différence entre le rendu serveur et le navigateur).
    const id = setTimeout(() => setSupported(getRecognitionCtor() !== null), 0);
    return () => {
      clearTimeout(id);
      recognitionRef.current?.abort();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, interim, status]);

  const speak = useCallback((text: string) => {
    return new Promise<void>((resolve) => {
      const synth =
        typeof window !== "undefined" ? window.speechSynthesis : undefined;
      if (!synth) return resolve();
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "fr-FR";
      const voice = synth
        .getVoices()
        .find((v) => v.lang?.toLowerCase().startsWith("fr"));
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      synth.speak(utterance);
    });
  }, []);

  async function sendToMentor(text: string) {
    const content = text.trim();
    if (!content) {
      setStatus("idle");
      return;
    }
    setTurns((t) => [...t, { id: `u-${Date.now()}`, role: "user", content }]);
    setStatus("thinking");
    setError(null);
    try {
      const { reply } = await expertFetch<{ reply: string }>(
        "/api/expert/mentor/message",
        {
          message: content.slice(0, 2000),
          channel: "voice",
        },
      );
      setTurns((t) => [
        ...t,
        { id: `a-${Date.now()}`, role: "assistant", content: reply },
      ]);
      setStatus("speaking");
      await speak(reply);
      setStatus("idle");
      if (conversationRef.current) startListening();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setStatus("idle");
      conversationRef.current = false;
      setConversation(false);
    }
  }

  function startListening() {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    window.speechSynthesis?.cancel();
    const recognition = new Ctor();
    recognition.lang = "fr-FR";
    recognition.interimResults = true;
    recognition.continuous = false;
    transcriptRef.current = "";
    setInterim("");
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      transcriptRef.current = finalText;
      setInterim(finalText + interimText);
    };
    recognition.onerror = (event) => {
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        setError(
          "Accès au micro refusé. Autorise le micro dans ton navigateur, puis réessaie.",
        );
        conversationRef.current = false;
        setConversation(false);
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setError("Je n'ai pas pu t'entendre. Réessaie.");
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      const text = transcriptRef.current;
      setInterim("");
      if (text.trim()) {
        void sendToMentor(text);
      } else {
        setStatus("idle");
        if (conversationRef.current) {
          conversationRef.current = false;
          setConversation(false);
        }
      }
    };
    recognitionRef.current = recognition;
    setStatus("listening");
    try {
      recognition.start();
    } catch {
      setStatus("idle");
    }
  }

  function startConversation() {
    setError(null);
    conversationRef.current = true;
    setConversation(true);
    startListening();
  }

  function stopConversation() {
    conversationRef.current = false;
    setConversation(false);
    recognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
    if (status === "speaking") setStatus("idle");
  }

  const statusLabel: Record<Status, string> = {
    idle: conversation ? "En pause" : "Prêt",
    listening: "Je t'écoute…",
    thinking: "Ton mentor réfléchit…",
    speaking: "Ton mentor répond…",
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_1fr]">
      <div className="flex flex-col items-center rounded-2xl border border-border-subtle bg-background-card p-6 text-center">
        <div
          className={`flex h-28 w-28 items-center justify-center rounded-full border-2 transition-colors ${
            status === "listening"
              ? "border-accent-violet bg-accent-violet/15 text-accent-violet-light"
              : status === "speaking"
                ? "border-success/60 bg-success/10 text-success-light"
                : "border-border-subtle bg-overlay/[0.03] text-foreground-muted"
          }`}
        >
          <IconMic width={40} height={40} />
        </div>
        <p
          className="mt-4 text-sm font-medium text-foreground"
          aria-live="polite"
        >
          {statusLabel[status]}
        </p>

        {supported === false ? (
          <p className="mt-4 text-xs text-foreground-muted">
            La reconnaissance vocale n&apos;est pas disponible dans ce
            navigateur (utilise Chrome, Edge ou Safari). Tu peux écrire ton
            message : la réponse te sera lue à voix haute.
          </p>
        ) : (
          <div className="mt-5 w-full space-y-2">
            {conversation ? (
              <Button fullWidth variant="secondary" onClick={stopConversation}>
                Arrêter la conversation
              </Button>
            ) : (
              <Button
                fullWidth
                disabled={supported === null || status === "thinking"}
                onClick={startConversation}
              >
                Démarrer la conversation
              </Button>
            )}
            <p className="text-[11px] text-foreground-muted">
              Parle naturellement : quand tu t&apos;arrêtes, ton message est
              envoyé et la réponse est lue à voix haute.
            </p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = typed;
            setTyped("");
            void sendToMentor(t);
          }}
          className="mt-5 w-full border-t border-border-subtle pt-4"
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value.slice(0, 2000))}
            placeholder="…ou écris ton message"
            className="w-full rounded-lg border border-border-subtle bg-background-elevated px-3 py-2 text-sm text-foreground focus:border-accent-violet/50 focus:outline-none"
          />
        </form>
        {error && <p className="mt-3 text-xs text-danger-light">{error}</p>}
      </div>

      <div className="rounded-2xl border border-border-subtle bg-background-card p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">Transcription</h2>
        <div
          className="mt-4 space-y-3 overflow-y-auto"
          style={{ maxHeight: "55vh" }}
        >
          {turns.length === 0 && !interim && (
            <p className="text-sm text-foreground-muted">
              Tes échanges vocaux apparaîtront ici, par écrit.
            </p>
          )}
          {turns.map((t) => (
            <div
              key={t.id}
              className={t.role === "user" ? "flex justify-end" : ""}
            >
              <p
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                  t.role === "user"
                    ? "rounded-tr-sm bg-brand-via text-white"
                    : "rounded-tl-sm bg-overlay/[0.04] text-foreground"
                }`}
              >
                {t.content}
              </p>
              {t.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => void speak(t.content)}
                  className="mt-1 text-[11px] text-foreground-muted hover:text-foreground"
                >
                  ▶ Réécouter
                </button>
              )}
            </div>
          ))}
          {interim && (
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-tr-sm border border-dashed border-accent-violet/40 px-3.5 py-2 text-sm text-foreground-muted">
                {interim}
              </p>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>
    </div>
  );
}
