import { NextResponse } from "next/server";
import { DocAnalysisAISchema } from "@/lib/expert/documents";
import { DocumentReadError, documentForAI, extractDocumentText } from "@/lib/expert/document-text";
import { aiErrorResponse, askStructured, consumeExpertQuota, requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Importe un document, en extrait le texte et l'analyse (résumé, points clés).
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  }

  let content: string;
  try {
    content = await extractDocumentText(file);
  } catch (error) {
    const message = error instanceof DocumentReadError ? error.message : "Lecture du fichier impossible.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const quotaError = await consumeExpertQuota(supabase, "document_upload");
  if (quotaError) return quotaError;

  try {
    const ai = await askStructured({
      system:
        "Tu analyses des documents pour aider un apprenant à les maîtriser. Tu restes strictement fidèle au contenu (aucune invention). Français.",
      user: `Nom du fichier : ${file.name}\n\n--- DOCUMENT ---\n${documentForAI(content)}\n--- FIN ---`,
      schema: DocAnalysisAISchema,
      maxTokens: 6000,
    });
    const analysis = {
      summary: ai.summary,
      keyPoints: ai.key_points.slice(0, 12),
      concepts: ai.concepts.slice(0, 10),
      suggestedQuestions: ai.suggested_questions.slice(0, 4),
    };
    const { data, error } = await createAdminClient()
      .from("expert_documents")
      .insert({ user_id: user.id, title: ai.title.slice(0, 200), file_name: file.name.slice(0, 200), content, analysis })
      .select("id, title, file_name, analysis, created_at")
      .single();
    if (error || !data) throw new Error(error?.message ?? "insert");
    return NextResponse.json({
      document: {
        id: data.id,
        title: data.title,
        fileName: data.file_name,
        charCount: content.length,
        analysis: data.analysis,
        createdAt: data.created_at,
      },
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
