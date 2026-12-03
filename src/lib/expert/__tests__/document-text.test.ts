import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DocumentReadError, documentForAI, extractDocumentText } from "../document-text";

function fileFrom(bytes: Uint8Array<ArrayBuffer> | string, name: string, type = "") {
  return new File([bytes], name, { type });
}

describe("extractDocumentText (vrai code, vrais fichiers)", () => {
  it("extrait le texte d'un vrai PDF", async () => {
    const pdf = readFileSync(path.join(__dirname, "fixture-marges.pdf"));
    const text = await extractDocumentText(fileFrom(new Uint8Array(pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer), "marges.pdf", "application/pdf"));
    expect(text).toContain("marge brute");
    expect(text).toContain("18 €");
  });

  it("lit un fichier texte", async () => {
    const content = "Le chiffre d'affaires est la somme des ventes réalisées sur une période donnée. ".repeat(3);
    const text = await extractDocumentText(fileFrom(content, "notes.txt", "text/plain"));
    expect(text).toContain("chiffre d'affaires");
  });

  it("refuse un document presque vide (ex. PDF scanné)", async () => {
    await expect(extractDocumentText(fileFrom("trop court", "a.txt", "text/plain"))).rejects.toBeInstanceOf(DocumentReadError);
  });

  it("refuse un format non pris en charge", async () => {
    await expect(extractDocumentText(fileFrom("x".repeat(200), "image.png", "image/png"))).rejects.toThrow(/Format non pris en charge/);
  });

  it("refuse un fichier trop lourd", async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    await expect(extractDocumentText(fileFrom(big, "gros.txt", "text/plain"))).rejects.toThrow(/trop lourd/);
  });

  it("borne la taille envoyée à l'IA en gardant début et fin", () => {
    const long = "A".repeat(60_000) + "FIN";
    const out = documentForAI(long, 10_000);
    expect(out.length).toBeLessThan(10_200);
    expect(out.endsWith("FIN")).toBe(true);
  });
});
