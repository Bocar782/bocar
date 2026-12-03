import { NextResponse } from "next/server";
import { requireExpert } from "@/lib/expert/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Supprime un document et tout ce qui en a été généré.
export async function DELETE(request: Request, ctx: RouteContext<"/api/expert/documents/[id]">) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { user } = auth.ctx;
  const { id } = await ctx.params;
  const { error } = await createAdminClient().from("expert_documents").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
