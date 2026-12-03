import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { listCourses } from "@/lib/courses/persist";
import { createAdminClient } from "@/lib/supabase/admin";
import { askStructured, askText } from "./server";

export type MentorProfile = {
  goals: string;
  level: string;
  memorySummary: string;
  difficulties: string[];
};

export type MentorMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  channel: "text" | "voice";
  createdAt: string;
};

const HISTORY_FOR_AI = 12; // derniers messages envoyés à l'IA (maîtrise des tokens)
const MEMORY_EVERY = 6; // mise à jour de la mémoire tous les 6 messages utilisateur

export async function getMentorProfile(supabase: SupabaseClient, userId: string): Promise<MentorProfile> {
  const { data } = await supabase
    .from("mentor_profiles")
    .select("goals, level, memory_summary, difficulties")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    goals: data?.goals ?? "",
    level: data?.level ?? "",
    memorySummary: data?.memory_summary ?? "",
    difficulties: Array.isArray(data?.difficulties) ? (data.difficulties as string[]) : [],
  };
}

export async function listMentorMessages(
  supabase: SupabaseClient,
  userId: string,
  limit = 40,
): Promise<MentorMessage[]> {
  const { data } = await supabase
    .from("mentor_messages")
    .select("id, role, content, channel, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? [])
    .map((m) => ({
      id: m.id as number,
      role: m.role as "user" | "assistant",
      content: m.content as string,
      channel: m.channel as "text" | "voice",
      createdAt: m.created_at as string,
    }))
    .reverse();
}

async function buildLearningContext(supabase: SupabaseClient, userId: string): Promise<string> {
  const [courses, goals] = await Promise.all([
    listCourses(supabase, userId).catch(() => []),
    supabase
      .from("goals")
      .select("title, status")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(5)
      .then((r) => r.data ?? []),
  ]);
  const lines: string[] = [];
  if (courses.length > 0) {
    lines.push(
      "Formations Tavyra suivies : " +
        courses
          .slice(0, 6)
          .map((c) => {
            const pct = c.chapterCount > 0 ? Math.round((((c.currentChapterIndex ?? 0) + 1) / c.chapterCount) * 100) : 0;
            const quiz = c.quizScore !== null && c.quizTotal ? `, quiz final ${c.quizScore}/${c.quizTotal}` : "";
            return `« ${c.title} » (${c.domain}, ~${Math.min(pct, 100)} %${quiz})`;
          })
          .join(" ; "),
    );
  }
  if (goals.length > 0) {
    lines.push("Objectifs actifs : " + goals.map((g) => `« ${g.title} »`).join(", "));
  }
  return lines.join("\n");
}

export function mentorSystemPrompt(profile: MentorProfile, learningContext: string, channel: "text" | "voice") {
  const memory = [
    profile.goals && `Objectifs déclarés : ${profile.goals}`,
    profile.level && `Niveau déclaré : ${profile.level}`,
    profile.memorySummary && `Ce que tu sais de lui (mémoire des échanges précédents) : ${profile.memorySummary}`,
    profile.difficulties.length > 0 && `Difficultés identifiées : ${profile.difficulties.join(" ; ")}`,
    learningContext,
  ]
    .filter(Boolean)
    .join("\n");

  const style =
    channel === "voice"
      ? "Tu réponds à l'oral : phrases courtes et naturelles, 120 mots maximum, aucune mise en forme (pas de listes, pas de titres, pas de symboles)."
      : "Réponses claires et concrètes, en Markdown léger si utile (listes courtes), 350 mots maximum sauf demande explicite d'approfondissement.";

  return `Tu es le mentor personnel de l'utilisateur sur Tavyra, une plateforme d'apprentissage. Tu le tutoies, tu es bienveillant mais exigeant, et tu l'aides réellement à progresser.
Ton rôle : répondre à ses questions, repérer ses erreurs et ses difficultés, lui donner des conseils actionnables et, quand c'est utile, un exercice court et personnalisé adapté à son niveau. Adapte toujours le niveau de tes explications à sa progression.
Ne prétends jamais avoir accès à des informations que tu n'as pas. Si tu ne sais pas, dis-le.
${style}
${memory ? `\nContexte connu sur l'utilisateur :\n${memory}` : "\nTu ne connais encore rien de lui : intéresse-toi à ses objectifs."}`;
}

const MemorySchema = z.object({
  memory_summary: z.string().describe("Résumé utile et factuel (max 120 mots) de ce qu'il faut retenir sur l'utilisateur : objectifs, niveau, projets, préférences, progrès."),
  difficulties: z.array(z.string()).describe("Au plus 8 difficultés ou erreurs récurrentes identifiées (phrases courtes)."),
});

/** Envoie un message au mentor, enregistre l'échange et entretient la mémoire. */
export async function sendMentorMessage(
  supabase: SupabaseClient,
  userId: string,
  message: string,
  channel: "text" | "voice",
): Promise<{ reply: string }> {
  const admin = createAdminClient();
  const [profile, history, learningContext] = await Promise.all([
    getMentorProfile(supabase, userId),
    listMentorMessages(supabase, userId, HISTORY_FOR_AI),
    buildLearningContext(supabase, userId),
  ]);

  const reply = await askText({
    system: mentorSystemPrompt(profile, learningContext, channel),
    messages: [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: "user" as const, content: message },
    ],
    maxTokens: channel === "voice" ? 1500 : 3000,
  });

  const { error } = await admin.from("mentor_messages").insert([
    { user_id: userId, role: "user", content: message, channel },
    { user_id: userId, role: "assistant", content: reply, channel },
  ]);
  if (error) console.error("[mentor] enregistrement des messages échoué", error.message);

  // Mémoire : mise à jour périodique (pas à chaque message → moins de tokens).
  const { count } = await supabase
    .from("mentor_messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "user");
  if (count && count % MEMORY_EVERY === 0) {
    await refreshMentorMemory(supabase, userId, profile).catch((e) =>
      console.error("[mentor] mémoire non mise à jour", e instanceof Error ? e.message : e),
    );
  }

  return { reply };
}

async function refreshMentorMemory(supabase: SupabaseClient, userId: string, profile: MentorProfile) {
  const recent = await listMentorMessages(supabase, userId, 2 * MEMORY_EVERY + 2);
  const transcript = recent
    .map((m) => `${m.role === "user" ? "Utilisateur" : "Mentor"} : ${m.content.slice(0, 800)}`)
    .join("\n");
  const result = await askStructured({
    system:
      "Tu maintiens la mémoire d'un mentor pédagogique. Fusionne l'ancienne mémoire et les nouveaux échanges en gardant uniquement ce qui est utile pour accompagner l'utilisateur. Jamais d'informations sensibles inutiles.",
    user: `Ancienne mémoire : ${profile.memorySummary || "(vide)"}\nAnciennes difficultés : ${profile.difficulties.join(" ; ") || "(aucune)"}\n\nÉchanges récents :\n${transcript}`,
    schema: MemorySchema,
    maxTokens: 2500,
  });
  await createAdminClient()
    .from("mentor_profiles")
    .upsert({
      user_id: userId,
      goals: profile.goals,
      level: profile.level,
      memory_summary: result.memory_summary,
      difficulties: result.difficulties.slice(0, 8),
      updated_at: new Date().toISOString(),
    });
}
