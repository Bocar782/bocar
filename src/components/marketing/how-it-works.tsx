import { IconChat, IconGraduationCap, IconTarget } from "./icons";

// Reprend exactement le déroulé réel affiché dans /dashboard/creer
// (diagnostic → plan → formation générée) — jamais une description
// différente de ce que le produit fait vraiment.
const STEPS = [
  {
    icon: IconChat,
    title: "Diagnostic guidé",
    description: "Des questions adaptées à tes réponses pour cerner ton objectif, ton niveau et ta situation.",
  },
  {
    icon: IconTarget,
    title: "Plan proposé",
    description: "Un programme de modules et de chapitres que tu peux ajuster avant de valider.",
  },
  {
    icon: IconGraduationCap,
    title: "Formation générée",
    description: "Chapitres, exemples, exercices et quiz prêts à être lus dans la foulée.",
  },
] as const;

export function HowItWorks() {
  return (
    <ol className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
      {STEPS.map((step, i) => {
        const Icon = step.icon;
        return (
          <li
            key={step.title}
            className="lift relative rounded-xl border border-border-subtle bg-background-card p-6 sm:p-7"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle text-foreground-muted">
                <Icon width={19} height={19} />
              </span>
              <span className="text-sm font-medium tabular-nums text-foreground-muted/70">0{i + 1}</span>
            </div>
            <p className="mt-6 text-base font-semibold text-foreground">{step.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{step.description}</p>
          </li>
        );
      })}
    </ol>
  );
}
