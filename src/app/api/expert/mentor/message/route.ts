import { NextResponse } from "next/server";
import { z } from "zod";
import { sendMentorMessage } from "@/lib/expert/mentor";
import { aiErrorResponse, consumeExpertQuota, requireExpert } from "@/lib/expert/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  channel: z.enum(["text", "voice"]).default("text"),
});

export async function POST(request: Request) {
  const auth = await requireExpert(request);
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Message invalide (2000 caractères maximum)." }, { status: 400 });
  }
  const { message, channel } = parsed.data;

  const quotaError = await consumeExpertQuota(supabase, channel === "voice" ? "voice_message" : "mentor_message");
  if (quotaError) return quotaError;

  try {
    const { reply } = await sendMentorMessage(supabase, user.id, message, channel);
    return NextResponse.json({ reply });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
