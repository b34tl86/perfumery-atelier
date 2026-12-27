"use server";

import { requireAny } from "@/lib/auth";

import { generateText, Output } from "ai";
import { z } from "zod";
import { getSettings } from "@/db/queries";
import { askEach, failureKind } from "@/lib/askAssistant";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import {
  type ParsedDoc,
  extractInlineCas,
  extractDilution,
  normalizeCas,
} from "@/lib/parseFormula";

/**
 * Reads a formula out of a photograph or a PDF.
 *
 * Text and markdown are parsed deterministically — see lib/parseFormula — so a
 * model is only asked for the cases that genuinely need vision: a photographed
 * bench sheet, a scanned page, a supplier PDF.
 */

const Extracted = z.object({
  name: z.string().nullable().describe("Title of the formula or accord, null if absent"),
  lines: z
    .array(
      z.object({
        name: z
          .string()
          .describe(
            "Clean material name without dilution prefixes or CAS (e.g. 'Bergamot' not '10% Bergamot')",
          ),
        parts: z.number().describe("Numeric quantity for this line"),
        dilution: z
          .number()
          .nullable()
          .describe("Dilution percent if stated on the line, else null"),
        comment: z.string().nullable().describe("Any remark on the line, else null"),
        cas: z
          .string()
          .nullable()
          .describe("CAS registry number if present on the document, e.g. 24851-98-7, else null"),
      }),
    )
    .describe("One entry per material. Omit totals and header rows."),
  total: z.number().nullable().describe("The total written on the page, exactly as written, null if none is written. Never add it up yourself"),
  unreadable: z
    .array(z.string())
    .describe("Lines that were visible but could not be read with confidence"),
});

const SYSTEM = `You transcribe perfumery formulas from images and PDFs.

Rules:
- Transcribe only what is written. Never invent a material, a number, or a name.
- One entry per material line. Skip totals, subtotals, headers and page furniture.
- Quantities may be labelled parts, pts, g, grams or drops — record the number as written.
- A dilution such as "10%" belongs in the dilution field (numeric, e.g. 10), not in the material name. Dilutions can appear after the name (e.g. "Bergamot 10%", "Bergamot @ 10%", "Bergamot (10%)") or in front of the material name (e.g. "10% Bergamot", "1% in DPG Oakmoss", "0.1% Civet"). Always extract the percentage number into the dilution field, any carrier (e.g. "in DPG") into comment, and keep ONLY the clean material name in the name field. If no percentage or dilution is stated on a line, it is neat, so record 100.
- If a CAS number is present on the line (e.g. "24851-98-7"), record it in the cas field.
- If a line is smudged, cropped or ambiguous, put the raw text in the unreadable
  list rather than guessing at it.
- If the page contains no formula at all, return empty lines.`;

export interface ScannedDoc extends ParsedDoc {
  /** Model-reported lines it could not read, surfaced for manual entry. */
  unreadable: string[];
  model: string;
}
export type ExtractResult = { ok: true; doc: ScannedDoc } | { ok: false; error: string; detail?: string };

/** Never throws for a failed scan: on the live site a thrown message reaches the owner blanked out. */
export async function extractFromDocument(formData: FormData): Promise<ExtractResult> {
  await requireAny(["materials", "edit"], ["oils", "edit"], ["formulas", "edit"], ["accords", "edit"]);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo or a PDF." };
  // The import screens only send images and PDFs; anything else is read locally.
  if (file.type !== "application/pdf" && !file.type.startsWith("image/")) return { ok: false, error: "Only photos and PDFs can be scanned." };
  const mediaType = file.type;
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

  const settings = await getSettings();
  const candidates = getAICandidates(settings.aiModel || "gemini-3.8-flash", savedKeys(settings));
  const asked = await askEach(candidates, async ({ model, options }, signal) => {
    const { output } = await generateText({
      model,
      providerOptions: options,
      maxRetries: 0,
      abortSignal: signal,
      instructions: SYSTEM,
      output: Output.object({ schema: Extracted }),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe the perfumery formula on this page." },
            { type: "file", data: base64, mediaType },
          ],
        },
      ],
    });
    return output;
  });
  if (!candidates.length && !asked.ok) return { ok: false, error: asked.error };
  if (!asked.ok) {
    console.error("extractFromDocument failed:", asked.error);
    const why = failureKind(asked.error);
    return {
      ok: false,
      error: why === "busy" ? "The AI that reads photos is busy right now. Try again in a minute, or paste the formula as text." : why === "limit" ? "Your AI accounts have reached their limit, so the photo cannot be read right now. Paste the formula as text, or try again later. Adding credit to one AI account stops this." : "The photo could not be read. Try again, or paste the formula as text.",
      detail: asked.error,
    };
  }
  const output = asked.answer;

  return { ok: true, doc: {
    name: output.name ?? undefined,
    total: output.total ?? undefined,
    lines: output.lines.map((l) => {
      let rawName = l.name.trim();
      const casExtract = extractInlineCas(rawName);
      rawName = casExtract.cleanText;
      const dilExtract = extractDilution(rawName);
      rawName = dilExtract.cleanText;

      const finalCas = normalizeCas(l.cas || casExtract.cas) ?? undefined;
      const finalDilution = l.dilution ?? dilExtract.dilution ?? 100;
      const carrier = dilExtract.carrier;
      const comment = carrier
        ? l.comment && l.comment !== carrier
          ? `${carrier} · ${l.comment}`
          : carrier
        : l.comment ?? undefined;

      return {
        name: rawName || l.name,
        parts: l.parts,
        dilution: finalDilution,
        comment,
        cas: finalCas,
      };
    }),
    skipped: [],
    unreadable: output.unreadable ?? [],
    model: asked.model,
  } };
}
