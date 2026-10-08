"use server";

import { requireSession } from "@/lib/auth";

import { generateText, Output } from "ai";
import { z } from "zod";
import { getSettings } from "@/db/queries";
import { getAIAgent, getAIAgentModelName } from "@/lib/aiWrapper";import {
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

export interface ExtractResult extends ParsedDoc {
  /** Model-reported lines it could not read, surfaced for manual entry. */
  unreadable: string[];
  model: string;
}

export async function extractFromDocument(
  formData: FormData
): Promise<ExtractResult> {
  await requireSession();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("No file uploaded");
  // The import screens only send images and PDFs; anything else is read locally.
  if (file.type !== "application/pdf" && !file.type.startsWith("image/")) {
    throw new Error("Only images and PDFs can be scanned.");
  }
  const mediaType = file.type;
  const buffer = await file.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");
  
  const settings = await getSettings();
  const modelId = settings.aiModel || "gemini-3.8-flash";
  const model = getAIAgent(modelId, {
    googleKey: settings.googleApiKey,
    openaiKey: settings.openaiApiKey,
  }) as Parameters<typeof generateText>[0]["model"];

  let output: z.infer<typeof Extracted>;
  try {
    ({ output } = await generateText({
      model,
      system: SYSTEM,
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
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Scanning is the only part of the app that costs money, so say plainly
    // when it is unavailable instead of surfacing a provider stack trace.
    if (/credit card|billing|quota|insufficient|payment/i.test(msg)) {
      throw new Error(
        "Scanning needs AI Gateway billing enabled on your Vercel account. Add a card at vercel.com → AI Gateway, or paste the formula as text instead — text, markdown and CSV are read locally and free.",
      );
    }
    if (/rate limit|429/i.test(msg)) {
      throw new Error("The model is rate limited right now. Try again in a moment.");
    }
    throw new Error(`Could not scan that document: ${msg}`);
  }

  return {
    name: output.name ?? undefined,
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
    model: getAIAgentModelName(modelId),
  };
}
