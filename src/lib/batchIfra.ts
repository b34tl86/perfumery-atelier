import type { FormulaAnalysis, IfraFlag } from "./calc";

/** How a batch stands against the IFRA limits, at the concentration it was analysed at. */
export function batchIfra(analysis: Pick<FormulaAnalysis, "lines" | "ifra" | "unresolved">): {
  over: IfraFlag[];
  near: IfraFlag[];
  /** Materials with no limit recorded: not checked, which is not a pass. A carrier has none to record. */
  unchecked: string[];
  /** Lines whose material no longer exists. */
  missing: number;
} {
  const { lines, ifra, unresolved } = analysis;
  return {
    over: ifra.filter((f) => f.ratio > 1),
    near: ifra.filter((f) => f.ratio > 0.8 && f.ratio <= 1),
    unchecked: [...new Set(lines.filter((l) => l.ingredient.type !== "solvent" && !((l.ingredient.ifraLimit ?? 0) > 0)).map((l) => l.ingredient.name))].sort((a, b) => a.localeCompare(b)),
    missing: unresolved.length,
  };
}
