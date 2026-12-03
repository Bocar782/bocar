import { notFound, redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { parseCertificate } from "@/lib/expert/exams";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

const DIFFICULTY_LABEL: Record<string, string> = { facile: "Facile", intermediaire: "Intermédiaire", difficile: "Difficile" };

// Certificat Tavyra (imprimable / enregistrable en PDF). Lecture RLS :
// uniquement le titulaire peut l'ouvrir.
export default async function CertificatePage(props: PageProps<"/dashboard/expert/examens/certificat/[id]">) {
  const { id } = await props.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("certificates").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const cert = parseCertificate(data);
  const username = typeof user.user_metadata?.username === "string" ? user.user_metadata.username.trim() : "";
  const holder = username || user.email || "";

  return (
    <div data-theme="light" className="min-h-screen bg-background px-4 py-10 print:py-0">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex justify-between print:hidden">
          <a href="/dashboard/expert/examens" className="text-sm text-foreground-muted hover:text-foreground">← Retour aux examens</a>
          <PrintButton />
        </div>
        <div className="rounded-3xl border-2 border-accent-violet/30 bg-background-card p-8 text-center sm:p-14">
          <div className="flex items-center justify-center gap-2">
            <BrandMark size={36} />
            <span className="text-xl font-semibold tracking-tight text-foreground">Tavyra</span>
          </div>
          <p className="mt-10 text-xs font-semibold uppercase tracking-[0.25em] text-foreground-muted">Certificat de réussite</p>
          <p className="mt-6 text-sm text-foreground-muted">Ce certificat atteste que</p>
          <p className="mt-2 text-2xl font-semibold text-foreground sm:text-3xl">{holder}</p>
          <p className="mt-6 text-sm text-foreground-muted">a réussi l&apos;examen</p>
          <p className="mt-2 text-xl font-semibold text-foreground">{cert.title}</p>
          <p className="mt-4 text-sm text-foreground">
            Niveau {DIFFICULTY_LABEL[cert.difficulty] ?? cert.difficulty} · Score {cert.scorePercent} %
          </p>
          <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-border-subtle pt-6 text-xs text-foreground-muted sm:flex-row">
            <span>Délivré le {new Date(cert.issuedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span>
            <span>N° {cert.code}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
