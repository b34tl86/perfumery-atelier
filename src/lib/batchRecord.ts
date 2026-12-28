import { z } from "zod";
import type { Accord, Ingredient } from "@/db/schema";
import { analyseFormula, scaleToMass } from "./calc";
import { unpricedCount } from "./formulaHealth";
import type { Component } from "./types";

/**
 * What a batch was made from and what that cost, kept with the batch so that a
 * later change to the formula, a price or an exchange rate never alters it.
 * Shares and prices per gram, not totals: the batch's own size gives the rest.
 */
export const BatchRecordShape = z.object({
  name: z.string(),
  version: z.number(),
  /** AED for one gram of the compound. */
  costPerG: z.number().nonnegative(),
  alcoholPricePerG: z.number().nonnegative(),
  /** Materials that had no price, so the cost is at least this. */
  unpriced: z.number().int().nonnegative(),
  /** AED for one unit of each currency on the day. */
  rates: z.record(z.string(), z.number().positive()),
  lines: z.array(z.object({ name: z.string(), via: z.array(z.string()), pct: z.number(), dilution: z.number(), pricePerG: z.number() })),
});
export type BatchRecord = z.infer<typeof BatchRecordShape>;

/** One line as weighed on the bench. */
export type Reading = { refId: string; kind: "ingredient" | "accord"; dilution?: number | null; actualG: number };

export function batchRecord(input: {
  formula: { name: string; version: number; components: Component[] };
  ingredients: Ingredient[];
  accords: Accord[];
  alcoholPricePerG: number;
  rates: Record<string, number>;
  /** What was really weighed, when it was; the formula as written otherwise. */
  readings?: Reading[];
}): BatchRecord {
  const { formula, ingredients, accords, alcoholPricePerG, rates, readings } = input;
  // What was weighed is a formula too: its parts are the grams on the scale.
  const components: Component[] = readings?.length
    ? readings.map((r) => ({ refId: r.refId, kind: r.kind, parts: r.actualG, dilution: r.dilution ?? undefined }))
    : formula.components;
  const analysis = analyseFormula(components, ingredients, accords, { concentration: 100, alcoholPricePerG });
  return {
    name: formula.name,
    version: formula.version,
    costPerG: analysis.costPerGCompound,
    alcoholPricePerG,
    unpriced: unpricedCount(analysis.lines),
    rates,
    lines: scaleToMass(analysis, 100).map(({ line, grams }) => ({
      name: line.ingredient.name,
      via: line.via,
      pct: grams,
      dilution: line.dilution,
      pricePerG: line.ingredient.pricePerG,
    })),
  };
}
