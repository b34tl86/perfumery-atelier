"use server";

import { generateText, Output } from "ai";
import { z } from "zod";
import { FAMILIES, NOTES, TYPES } from "@/lib/format";

/**
 * Looks up public information about a material and returns it as
 * *suggestions*. Nothing here writes to the database and nothing is applied
 * without the user accepting it field by field.
 */

const Suggested = z.object({
  synonym: z.string().nullable().describe("Common trade or alternative name"),
  cas: z.string().nullable().describe("CAS registry number, digits and hyphens only"),
  type: z.enum(TYPES).nullable(),
  family: z.enum(FAMILIES).nullable(),
  note: z.enum(NOTES).nullable(),
  origin: z.string().nullable().describe("Botanical source or producing region"),
  colour: z.string().nullable().describe("Typical colour and physical appearance"),
  solubility: z.string().nullable().describe("What it dissolves in"),
  description: z.string().nullable().describe("Two or three sentences on odour and behaviour"),
  descriptors: z.array(z.string()).describe("Short odour descriptors, lower case"),
  usageNotes: z.string().nullable().describe("Typical dosage and handling at the bench"),
  safetyNotes: z.string().nullable().describe("Restrictions, sensitisers, phototoxicity"),
  ifraLimit: z.number().nullable().describe("IFRA limit as percent of finished product, if well established"),
  tenacity: z.number().nullable().describe("Typical substantivity in hours"),
  impact: z.number().nullable().describe("Odour strength from 1 to 10"),
  confidence: z.enum(["high", "medium", "low"]).describe("How certain the identification is"),
  notesForUser: z.string().nullable().describe("Anything ambiguous the user should check"),
});

export type SuggestedMaterial = z.infer<typeof Suggested>;

export interface EnrichResult {
  ok: boolean;
  suggestion?: SuggestedMaterial;
  error?: string;
}

const MODEL = "anthropic/claude-sonnet-5";

const SYSTEM = `You provide reference information about perfumery raw materials.

Rules:
- Only state what is well established about the named material. If you are not
  confident it is a real perfumery material, set confidence to "low" and leave
  fields null.
- Never invent a CAS number. Omit it unless you are certain.
- IFRA limits change between amendments. Give a figure only for materials where
  a restriction is well known, and say so in notesForUser.
- Leave a field null rather than guessing. Partial data is expected and fine.`;

export async function enrichMaterial(name: string, hint?: string): Promise<EnrichResult> {
  const subject = name.trim();
  if (!subject) return { ok: false, error: "Enter a material name first." };

  try {
    const { output } = await generateText({
      model: MODEL,
      system: SYSTEM,
      output: Output.object({ schema: Suggested }),
      prompt: `Perfumery raw material: "${subject}".${
        hint ? ` Additional context from the user: ${hint}.` : ""
      }\n\nReturn reference information for a perfumer's material database.`,
    });
    return { ok: true, suggestion: output };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/credit card|billing|quota|insufficient|payment/i.test(msg)) {
      return {
        ok: false,
        error:
          "Auto-fill needs AI Gateway billing enabled on your Vercel account, or a Gemini key. Everything else on this form works without it.",
      };
    }
    if (/rate limit|429/i.test(msg)) return { ok: false, error: "Rate limited — try again shortly." };
    return { ok: false, error: `Lookup failed: ${msg}` };
  }
}
