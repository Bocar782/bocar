import Link from "next/link";
import { CourseCover } from "./dashboard/course-cover";
import { IconTelescope } from "./marketing/icons";
import { Badge } from "./ui/badge";

type DeepAnalysisListItemData = {
  id: string;
  title: string;
  domain: string;
  caseCount: number;
};

/** Carte d'analyse approfondie (bibliothèque) : toute la carte est cliquable. */
export function DeepAnalysisListItem({ analysis }: { analysis: DeepAnalysisListItemData }) {
  return (
    <li className="h-full">
      <Link
        href={`/dashboard/analyses/${analysis.id}`}
        className="surface-card group flex h-full flex-col rounded-xl border border-border-subtle bg-background-card p-4 transition-colors hover:border-overlay/[0.18]"
      >
        <div className="flex items-start justify-between gap-2">
          <CourseCover seed={analysis.id} icon={<IconTelescope width={16} height={16} />} className="h-9 w-9" />
          <Badge tone="info">Analyse</Badge>
        </div>

        <p className="mt-3 line-clamp-2 text-[15px] font-medium leading-snug text-foreground">{analysis.title}</p>
        <p className="mt-1 text-xs text-foreground-muted">{analysis.domain}</p>

        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-foreground-muted">
          <span>
            {analysis.caseCount} cas analysé{analysis.caseCount > 1 ? "s" : ""}
          </span>
          <span className="font-medium transition-colors group-hover:text-foreground">Consulter →</span>
        </div>
      </Link>
    </li>
  );
}
