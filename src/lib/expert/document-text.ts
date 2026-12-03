import "server-only";
import { DOC_MAX_BYTES } from "./documents";

export class DocumentReadError extends Error {}

const MAX_STORED_CHARS = 80_000;

/** Extrait le texte d'un fichier importé (PDF, DOCX, TXT, MD, CSV). */
export async function extractDocumentText(file: File): Promise<string> {
  if (file.size === 0) throw new DocumentReadError("Le fichier est vide.");
  if (file.size > DOC_MAX_BYTES) throw new DocumentReadError("Fichier trop lourd (4 Mo maximum).");

  const name = file.name.toLowerCase();
  const buffer = new Uint8Array(await file.arrayBuffer());
  let text = "";

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    try {
      const pdf = await getDocumentProxy(buffer);
      const result = await extractText(pdf, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    } catch {
      throw new DocumentReadError("Impossible de lire ce PDF (fichier protégé ou endommagé).");
    }
  } else if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    try {
      const result = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
      text = result.value;
    } catch {
      throw new DocumentReadError("Impossible de lire ce document Word.");
    }
  } else if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".csv") || file.type.startsWith("text/")) {
    text = new TextDecoder("utf-8").decode(buffer);
  } else {
    throw new DocumentReadError("Format non pris en charge. Utilise un PDF, un Word (.docx), un .txt, .md ou .csv.");
  }

  const cleaned = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (cleaned.length < 80) {
    throw new DocumentReadError(
      "Ce document ne contient presque pas de texte lisible (un PDF scanné en image ne peut pas être analysé).",
    );
  }
  return cleaned.slice(0, MAX_STORED_CHARS);
}

/** Extrait envoyé à l'IA : borne la taille pour maîtriser les tokens. */
export function documentForAI(content: string, maxChars = 45_000): string {
  if (content.length <= maxChars) return content;
  const head = content.slice(0, Math.floor(maxChars * 0.75));
  const tail = content.slice(-Math.floor(maxChars * 0.25));
  return `${head}\n\n[… passage central omis pour la longueur …]\n\n${tail}`;
}
