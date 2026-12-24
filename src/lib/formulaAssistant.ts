import { z } from "zod";
import type { Accord, Component, Ingredient } from "@/db/schema";
import type { FormulaAnalysis, Pyramid } from "./calc";

export type SheetInput = {
  name: string;
  brief: string | null;
  notes: string | null;
  concentration: number;
  alcoholPricePerG: number;
  components: Component[];
  ingredients: Ingredient[];
  accords: Accord[];
  evaluations: { date: string; timepoint: number; rating: number; impression: string; action: string | null }[];
};

/** Dilution is null for an accord. */
export type Dose = { parts: number; dilution: number | null };

export type AssistantChange =
  | { kind: "set"; index: number; name: string; from: Dose; to: Dose; reason: string }
  | { kind: "add"; refId: string; name: string; to: Dose; reason: string }
  | { kind: "remove"; index: number; name: string; from: Dose; reason: string };

export type Turn = { role: "user" | "assistant"; text: string };

/** What the model must return. Refs are L1 for a line, M1 for a material. */
export const Answer = z.object({
  reply: z.string(),
  changes: z.array(
    z.object({
      action: z.enum(["set", "add", "remove"]),
      ref: z.string(),
      parts: z.number().nullable(),
      dilution: z.number().nullable(),
      reason: z.string(),
    }),
  ),
});
export type RawAnswer = z.infer<typeof Answer>;

/** What the browser sends to the server action. */
export const AskInput = z.object({
  formulaId: z.string(),
  components: z.array(z.custom<Component>()),
  concentration: z.number(),
  turns: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string() })),
});

export type AssistantReply =
  | { ok: true; reply: string; changes: AssistantChange[]; leftOut: number; model: string }
  | { ok: false; error: string };

export type Effect = {
  costPerG: number;
  unpriced: number;
  ifra: FormulaAnalysis["ifra"];
  overLimit: string[];
  pyramid: Pyramid;
  fadeHour: number;
};

/** The sheet as text for the model, and the materials it may add: palette[0] is M1. */
export function describeSheet(input: SheetInput): { text: string; palette: Ingredient[] } {
  throw new Error(`not built: ${input.name}`);
}

/** Keeps only suggestions that name a real line or material at a strength the owner keeps. */
export function checkChanges(raw: RawAnswer["changes"], input: SheetInput, palette: Ingredient[]): { changes: AssistantChange[]; leftOut: number } {
  throw new Error(`not built: ${raw.length} ${input.name} ${palette.length}`);
}

export function applyChanges(components: Component[], changes: AssistantChange[]): Component[] {
  throw new Error(`not built: ${components.length} ${changes.length}`);
}

export function effectOf(
  components: Component[],
  ingredients: Ingredient[],
  accords: Accord[],
  opts: { concentration: number; alcoholPricePerG: number },
): Effect {
  throw new Error(`not built: ${components.length} ${ingredients.length} ${accords.length} ${opts.concentration}`);
}
