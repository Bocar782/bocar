import { NextResponse } from "next/server";
import { z } from "zod";
import { requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BodySchema = z.object({
  goals: z.string().trim().max(600),
  level: z.string().trim().max(200),
  resetMemory: z.boolean().optional(),
});

// Met à jour les objectifs/niveau connus du mentor (aucun appel IA).
export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides." }, { status: 400 });

  const admin = createAdminClient();
  const row: Record<string, unknown> = {
    user_id: user.id,
    goals: parsed.data.goals,
    level: parsed.data.level,
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.resetMemory) {
    row.memory_summary = "";
    row.difficulties = [];
    await admin.from("mentor_messages").delete().eq("user_id", user.id);
  }
  const { error } = await admin.from("mentor_profiles").upsert(row);
  if (error) {
    return NextResponse.json({ error: "Enregistrement impossible pour le moment." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
