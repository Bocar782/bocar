import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ExpertLocked } from "@/components/expert/expert-locked";
import type { DocAnalysis, DocOutput, ExpertDocument } from "@/lib/expert/documents";
import { getExpertFeature } from "@/lib/expert/features";
import { loadExpertPage } from "@/lib/expert/page";
import { signOut } from "../../actions";
import { DocumentsClient } from "./documents-client";

export default async function DocumentsPage() {
  const feature = getExpertFeature("documents");
  const { supabase, user, tier } = await loadExpertPage();
  if (tier !== "expert") return <ExpertLocked feature={feature} tier={tier} userEmail={user.email ?? ""} />;

  const [{ data: docRows }, { data: outRows }] = await Promise.all([
    supabase
      .from("expert_documents")
      .select("id, title, file_name, analysis, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("document_outputs")
      .select("id, document_id, kind, prompt, result, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const documents: ExpertDocument[] = (docRows ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    fileName: d.file_name,
    charCount: 0,
    analysis: d.analysis as DocAnalysis | null,
    createdAt: d.created_at,
  }));
  const outputs: Record<string, DocOutput[]> = {};
  for (const o of outRows ?? []) {
    (outputs[o.document_id as string] ??= []).push({
      id: o.id,
      kind: o.kind,
      prompt: o.prompt,
      result: o.result,
      createdAt: o.created_at,
    } as DocOutput);
  }

  return (
    <DashboardShell userEmail={user.email ?? ""} isPro isExpert onSignOut={signOut}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{feature.label}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{feature.tagline}</p>
        <div className="mt-6">
          <DocumentsClient initialDocuments={documents} initialOutputs={outputs} />
        </div>
      </div>
    </DashboardShell>
  );
}
