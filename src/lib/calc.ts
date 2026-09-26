import type { Accord, Component, Ingredient } from "@/db/schema";

/**
 * A formula line after accords have been expanded and every quantity
 * resolved to a real material. `parts` are treated as grams: the ratios
 * are what matter, so a 100-part formula is simply a 100 g compound.
 */
export interface ResolvedLine {
  ingredient: Ingredient;
  /** Path of accord names this line came through, empty if dosed directly. */
  via: string[];
  /** Parts of dilution *solution* dosed into the compound. */
  parts: number;
  /** Dilution of this line, percent. */
  dilution: number;
  /** Parts of actual odorous material, i.e. parts x dilution. */
  neatParts: number;
  /** Parts of carrier solvent contributed by this line. */
  solventParts: number;
  /** Share of the compound by solution mass, percent. */
  pct: number;
  /** Share of the compound by neat material, percent. */
  neatPct: number;
  /** Material cost of this line for the whole compound. */
  cost: number;
}

export interface IfraFlag {
  ingredientId: string;
  name: string;
  /** Concentration in the finished product, percent. */
  inProduct: number;
  limit: number;
  /** inProduct / limit. Over 1 is a breach. */
  ratio: number;
}

export interface Pyramid {
  top: number;
  heart: number;
  base: number;
}

export interface FormulaAnalysis {
  lines: ResolvedLine[];
  /** Total parts of solution — the compound mass in grams. */
  totalParts: number;
  /** Total parts of odorous material. */
  totalNeatParts: number;
  /** Total solvent carried in from dilutions. */
  totalSolventParts: number;
  /** Cost of one kilogram of the finished compound. */
  costPerKgCompound: number;
  /** Material cost of the whole compound as written. */
  totalCost: number;
  /** Mass share by note position, percent of neat material. */
  pyramid: Pyramid;
  /** Impact-weighted share by note position — closer to what the nose reads. */
  perceivedPyramid: Pyramid;
  /** Neat percent by odour family, descending. */
  families: { family: string; pct: number }[];
  ifra: IfraFlag[];
  /** Lines pointing at a material that no longer exists. */
  unresolved: Component[];
}

const EMPTY_PYRAMID: Pyramid = { top: 0, heart: 0, base: 0 };

/** Expands accords recursively into flat ingredient lines. */
function expand(
  components: Component[],
  ingredientsById: Map<string, Ingredient>,
  accordsById: Map<string, Accord>,
  scale: number,
  via: string[],
  out: ResolvedLine[],
  unresolved: Component[],
  seen: Set<string>,
) {
  for (const c of components) {
    if (c.kind === "accord") {
      const accord = accordsById.get(c.refId);
      // A cycle would otherwise recurse forever; drop the offending line.
      if (!accord || seen.has(accord.id)) {
        if (!accord) unresolved.push(c);
        continue;
      }
      const inner = accord.components;
      const innerTotal = inner.reduce((s, x) => s + (x.parts || 0), 0);
      if (innerTotal <= 0) continue;
      // The accord's own parts are distributed across its members.
      expand(
        inner,
        ingredientsById,
        accordsById,
        (scale * (c.parts || 0)) / innerTotal,
        [...via, accord.name],
        out,
        unresolved,
        new Set([...seen, accord.id]),
      );
      continue;
    }

    const ing = ingredientsById.get(c.refId);
    if (!ing) {
      unresolved.push(c);
      continue;
    }
    const parts = (c.parts || 0) * scale;
    if (parts <= 0) continue;
    const dilution = c.dilution ?? ing.dilution ?? 100;
    const neatParts = (parts * dilution) / 100;

    // Merge repeated doses of the same material at the same dilution,
    // so a material used in two accords reads as one row.
    const existing = out.find(
      (l) =>
        l.ingredient.id === ing.id &&
        l.dilution === dilution &&
        l.via.join(">") === via.join(">"),
    );
    if (existing) {
      existing.parts += parts;
      existing.neatParts += neatParts;
      existing.solventParts += parts - neatParts;
      continue;
    }

    out.push({
      ingredient: ing,
      via,
      parts,
      dilution,
      neatParts,
      solventParts: parts - neatParts,
      pct: 0,
      neatPct: 0,
      cost: 0,
    });
  }
}

export function analyseFormula(
  components: Component[],
  ingredients: Ingredient[],
  accords: Accord[],
  opts: { concentration: number; alcoholPricePerKg?: number },
): FormulaAnalysis {
  const ingredientsById = new Map(ingredients.map((i) => [i.id, i]));
  const accordsById = new Map(accords.map((a) => [a.id, a]));
  const lines: ResolvedLine[] = [];
  const unresolved: Component[] = [];

  expand(components, ingredientsById, accordsById, 1, [], lines, unresolved, new Set());

  const totalParts = lines.reduce((s, l) => s + l.parts, 0);
  const totalNeatParts = lines.reduce((s, l) => s + l.neatParts, 0);
  const totalSolventParts = lines.reduce((s, l) => s + l.solventParts, 0);
  const alcoholPerKg = opts.alcoholPricePerKg ?? 0;

  for (const l of lines) {
    l.pct = totalParts > 0 ? (l.parts / totalParts) * 100 : 0;
    l.neatPct = totalNeatParts > 0 ? (l.neatParts / totalNeatParts) * 100 : 0;
    // Parts are grams, prices are per kilogram.
    l.cost =
      (l.neatParts * l.ingredient.pricePerKg) / 1000 +
      (l.solventParts * alcoholPerKg) / 1000;
  }
  lines.sort((a, b) => b.pct - a.pct);

  const totalCost = lines.reduce((s, l) => s + l.cost, 0);
  const costPerKgCompound = totalParts > 0 ? (totalCost / totalParts) * 1000 : 0;

  const pyramid = { ...EMPTY_PYRAMID };
  const perceived = { ...EMPTY_PYRAMID };
  const familyMass = new Map<string, number>();
  let impactTotal = 0;

  for (const l of lines) {
    const pos = l.ingredient.note as keyof Pyramid;
    if (pos in pyramid) pyramid[pos] += l.neatParts;
    const weighted = l.neatParts * (l.ingredient.impact || 1);
    if (pos in perceived) perceived[pos] += weighted;
    impactTotal += weighted;
    familyMass.set(
      l.ingredient.family,
      (familyMass.get(l.ingredient.family) ?? 0) + l.neatParts,
    );
  }

  const toPct = (v: Pyramid, total: number): Pyramid =>
    total > 0
      ? { top: (v.top / total) * 100, heart: (v.heart / total) * 100, base: (v.base / total) * 100 }
      : { ...EMPTY_PYRAMID };

  const families = [...familyMass.entries()]
    .map(([family, mass]) => ({
      family,
      pct: totalNeatParts > 0 ? (mass / totalNeatParts) * 100 : 0,
    }))
    .sort((a, b) => b.pct - a.pct);

  // IFRA limits are expressed against the finished product, so a material's
  // share of the compound is scaled down by the dilution in alcohol.
  const ifra: IfraFlag[] = [];
  for (const l of lines) {
    const limit = l.ingredient.ifraLimit;
    if (limit == null || limit <= 0) continue;
    const inCompound = totalParts > 0 ? (l.neatParts / totalParts) * 100 : 0;
    const inProduct = (inCompound * opts.concentration) / 100;
    ifra.push({
      ingredientId: l.ingredient.id,
      name: l.ingredient.name,
      inProduct,
      limit,
      ratio: inProduct / limit,
    });
  }
  ifra.sort((a, b) => b.ratio - a.ratio);

  return {
    lines,
    totalParts,
    totalNeatParts,
    totalSolventParts,
    costPerKgCompound,
    totalCost,
    pyramid: toPct(pyramid, totalNeatParts),
    perceivedPyramid: toPct(perceived, impactTotal),
    families,
    ifra,
    unresolved,
  };
}

/** Scales a formula to a target compound mass, returning grams per line. */
export function scaleToMass(analysis: FormulaAnalysis, targetG: number) {
  const factor = analysis.totalParts > 0 ? targetG / analysis.totalParts : 0;
  return analysis.lines.map((l) => ({
    line: l,
    grams: l.parts * factor,
  }));
}

export interface BatchCosting {
  /** Mass of one finished unit, grams. */
  unitMassG: number;
  compoundG: number;
  alcoholG: number;
  compoundCost: number;
  alcoholCost: number;
  packagingCost: number;
  unitCost: number;
  totalCost: number;
  /** Total compound needed for the whole batch, grams. */
  batchCompoundG: number;
}

export function costBatch(
  analysis: FormulaAnalysis,
  opts: {
    volumeMl: number;
    concentration: number;
    density: number;
    packagingCost: number;
    units: number;
    alcoholPricePerKg: number;
  },
): BatchCosting {
  const unitMassG = opts.volumeMl * opts.density;
  const compoundG = (unitMassG * opts.concentration) / 100;
  const alcoholG = unitMassG - compoundG;
  const compoundCost = (compoundG * analysis.costPerKgCompound) / 1000;
  const alcoholCost = (alcoholG * opts.alcoholPricePerKg) / 1000;
  const unitCost = compoundCost + alcoholCost + opts.packagingCost;
  return {
    unitMassG,
    compoundG,
    alcoholG,
    compoundCost,
    alcoholCost,
    packagingCost: opts.packagingCost,
    unitCost,
    totalCost: unitCost * opts.units,
    batchCompoundG: compoundG * opts.units,
  };
}
