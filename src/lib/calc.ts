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
  /** Cost of one gram of the finished compound. */
  costPerGCompound: number;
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
  opts: { concentration: number; alcoholPricePerG?: number },
): FormulaAnalysis {
  const ingredientsById = new Map(ingredients.map((i) => [i.id, i]));
  const accordsById = new Map(accords.map((a) => [a.id, a]));
  const lines: ResolvedLine[] = [];
  const unresolved: Component[] = [];

  expand(components, ingredientsById, accordsById, 1, [], lines, unresolved, new Set());

  const totalParts = lines.reduce((s, l) => s + l.parts, 0);
  const totalNeatParts = lines.reduce((s, l) => s + l.neatParts, 0);
  const totalSolventParts = lines.reduce((s, l) => s + l.solventParts, 0);
  const alcoholPerG = opts.alcoholPricePerG ?? 0;

  for (const l of lines) {
    l.pct = totalParts > 0 ? (l.parts / totalParts) * 100 : 0;
    l.neatPct = totalNeatParts > 0 ? (l.neatParts / totalNeatParts) * 100 : 0;
    // Parts are grams and prices are per gram, so cost is a plain product.
    l.cost = l.neatParts * l.ingredient.pricePerG + l.solventParts * alcoholPerG;
  }
  lines.sort((a, b) => b.pct - a.pct);

  const totalCost = lines.reduce((s, l) => s + l.cost, 0);
  const costPerGCompound = totalParts > 0 ? totalCost / totalParts : 0;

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
  const ingTotals = new Map<string, { ingredient: Ingredient; neatParts: number }>();
  for (const l of lines) {
    if (l.ingredient.ifraLimit == null || l.ingredient.ifraLimit <= 0) continue;
    const existing = ingTotals.get(l.ingredient.id);
    if (existing) {
      existing.neatParts += l.neatParts;
    } else {
      ingTotals.set(l.ingredient.id, { ingredient: l.ingredient, neatParts: l.neatParts });
    }
  }

  for (const { ingredient, neatParts } of ingTotals.values()) {
    const limit = ingredient.ifraLimit!;
    const inCompound = totalParts > 0 ? (neatParts / totalParts) * 100 : 0;
    const inProduct = (inCompound * opts.concentration) / 100;
    ifra.push({
      ingredientId: ingredient.id,
      name: ingredient.name,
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
    costPerGCompound,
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
    alcoholPricePerG: number;
  },
): BatchCosting {
  const unitMassG = opts.volumeMl * opts.density;
  const compoundG = (unitMassG * opts.concentration) / 100;
  const alcoholG = unitMassG - compoundG;
  const compoundCost = compoundG * analysis.costPerGCompound;
  const alcoholCost = alcoholG * opts.alcoholPricePerG;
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

/* -------------------------------------------------------------- evaporation */

/**
 * A material's perceived intensity decays roughly exponentially. We treat the
 * recorded tenacity as the point where it has all but gone — 5% left — which
 * fixes the decay constant:
 *
 *   intensity(t) = impact x neatShare x exp(-t x ln(20) / tenacity)
 *
 * It is a model, not a measurement: real substantivity depends on substrate,
 * temperature and the rest of the blend. It is calibrated to be useful for
 * comparing two drafts of the same formula, not to predict wear time.
 */
const DECAY = Math.log(20);

export interface ArcPoint {
  hour: number;
  top: number;
  heart: number;
  base: number;
  total: number;
  families: Record<string, number>;
  familyShare: Record<string, number>;
}

export interface TemporalArc {
  points: ArcPoint[];
  topFamilies: string[];
  /** Hours spanned by the curve. */
  horizon: number;
  /** First sampled hour. The axis is logarithmic, so it cannot start at zero. */
  tMin: number;
  /** Hour at which total intensity falls below 10% of its peak. */
  fadeHour: number;
  /** Hour at which each position stops being the loudest voice. */
  handover: { topToHeart: number | null; heartToBase: number | null };
  peak: number;
}

export function temporalArc(analysis: FormulaAnalysis, steps = 80): TemporalArc {
  const lines = analysis.lines.filter((l) => l.ingredient.tenacity > 0);
  // Show the curve out to where the most tenacious material is spent.
  const horizon = Math.max(12, ...lines.map((l) => l.ingredient.tenacity)) * 1.1;
  // A perfume does most of its moving in the first hour, while a musk can run
  // for ten days. On a linear axis that opening collapses into the y-axis, so
  // both the samples and the axis are logarithmic in time.
  const tMin = 0.05;

  // Extract top families from this formula
  const activeFamilies = (analysis.families || [])
    .filter((f) => f.pct > 0)
    .sort((a, b) => b.pct - a.pct);
  const topFamilies = activeFamilies.slice(0, 6).map((f) => f.family);
  const hasOther = activeFamilies.length > 6;
  const allFamilies = hasOther ? [...topFamilies, "other"] : topFamilies;

  const points: ArcPoint[] = [];
  for (let s = 0; s <= steps; s++) {
    const hour = tMin * Math.pow(horizon / tMin, s / steps);
    const acc = { top: 0, heart: 0, base: 0 };
    const famAcc: Record<string, number> = {};
    for (const f of allFamilies) famAcc[f] = 0;

    for (const l of lines) {
      const share = analysis.totalNeatParts > 0 ? l.neatParts / analysis.totalNeatParts : 0;
      const v =
        (l.ingredient.impact || 1) *
        share *
        Math.exp((-hour * DECAY) / l.ingredient.tenacity);
      const pos = l.ingredient.note as "top" | "heart" | "base";
      if (pos in acc) acc[pos] += v;

      const fam = l.ingredient.family;
      if (topFamilies.includes(fam)) {
        famAcc[fam] = (famAcc[fam] || 0) + v;
      } else if (hasOther) {
        famAcc["other"] = (famAcc["other"] || 0) + v;
      }
    }
    points.push({
      hour,
      ...acc,
      total: acc.top + acc.heart + acc.base,
      families: famAcc,
      familyShare: {},
    });
  }

  const peak = Math.max(...points.map((p) => p.total), 0.0001);
  // Normalise so the opening reads as 100 and drafts compare on shape.
  for (const p of points) {
    p.top = (p.top / peak) * 100;
    p.heart = (p.heart / peak) * 100;
    p.base = (p.base / peak) * 100;
    p.total = (p.total / peak) * 100;
    const hourTotal = Object.values(p.families).reduce((sum, v) => sum + v, 0);
    p.familyShare = {};
    for (const f of Object.keys(p.families)) {
      const raw = p.families[f];
      p.families[f] = (raw / peak) * 100;
      p.familyShare[f] = hourTotal > 0 ? (raw / hourTotal) * 100 : 0;
    }
  }

  const fade = points.find((p) => p.total < 10);
  const crossing = (a: "top" | "heart" | "base", b: "top" | "heart" | "base") => {
    for (const p of points) if (p[b] > p[a]) return p.hour;
    return null;
  };

  return {
    points,
    topFamilies: allFamilies,
    horizon,
    tMin,
    peak,
    fadeHour: fade ? fade.hour : horizon,
    handover: { topToHeart: crossing("top", "heart"), heartToBase: crossing("heart", "base") },
  };
}

/* ------------------------------------------------------------ substitutions */

export interface Substitute {
  ingredient: Ingredient;
  /** 0-1, higher is closer. */
  score: number;
  /** Human-readable reasons the match was made. */
  why: string[];
  /** True when there is enough on the shelf to stand in. */
  inStock: boolean;
}

/**
 * Finds materials that could stand in for another. Odour is not actually
 * reducible to these fields, so this narrows the shelf to sensible candidates
 * to smell — it does not claim two materials are interchangeable.
 */
export function findSubstitutes(
  target: Ingredient,
  library: Ingredient[],
  opts: { neededG?: number; limit?: number } = {},
): Substitute[] {
  const needed = opts.neededG ?? 0;

  return library
    .filter((c) => c.id !== target.id && c.type !== "solvent")
    .map((c) => {
      const why: string[] = [];
      let score = 0;

      // Note position is the structural constraint: a base cannot replace a top.
      if (c.note === target.note) {
        score += 0.3;
        why.push(`same ${c.note} note`);
      }
      if (c.family === target.family) {
        score += 0.3;
        why.push(`${labelFamily(c.family)} family`);
      }

      const shared = c.descriptors.filter((d) =>
        target.descriptors.some((t) => t.toLowerCase() === d.toLowerCase()),
      );
      if (shared.length > 0) {
        score += Math.min(0.25, shared.length * 0.1);
        why.push(shared.join(", "));
      }

      // Similar strength matters: swapping impact 10 for impact 3 rewrites the
      // formula rather than substituting into it.
      const impactGap = Math.abs(c.impact - target.impact);
      if (impactGap <= 2) {
        score += 0.1 * (1 - impactGap / 3);
        if (impactGap <= 1) why.push("similar impact");
      }

      // Tenacity within roughly a factor of two keeps the arc intact.
      const ratio =
        target.tenacity > 0 && c.tenacity > 0
          ? Math.max(c.tenacity, target.tenacity) / Math.min(c.tenacity, target.tenacity)
          : Infinity;
      if (ratio <= 2) {
        score += 0.05;
        why.push("similar tenacity");
      }

      return {
        ingredient: c,
        score,
        why,
        // A shared note position is structural, not olfactory. Without a family
        // or descriptor in common there is no reason to smell it, so it is not
        // a suggestion — it is just another material of the same weight.
        odourLink: c.family === target.family || shared.length > 0,
        inStock: c.stockG > 0 && (needed === 0 || c.stockG >= needed),
      };
    })
    .filter((s) => s.odourLink && s.score >= 0.45)
    .sort(
      (a, b) =>
        Number(b.inStock) - Number(a.inStock) ||
        b.score - a.score ||
        a.ingredient.name.localeCompare(b.ingredient.name),
    )
    .slice(0, opts.limit ?? 6);
}

const labelFamily = (s: string) => s.replace(/-/g, " ");

/* ---------------------------------------------------------------- comparing */

export type DiffStatus = "added" | "removed" | "raised" | "lowered" | "shifted" | "same";

export interface DiffRow {
  ingredient: Ingredient;
  /** Percent of compound, solution basis, in each side. */
  a: number;
  b: number;
  delta: number;
  /** Parts as dosed, before normalising. */
  aParts: number;
  bParts: number;
  status: DiffStatus;
}

export interface FormulaDiff {
  rows: DiffRow[];
  changed: number;
  /** Signed differences, b minus a. */
  costPerG: number;
  pyramid: Pyramid;
  /** Families whose share moved by more than a tenth of a percent. */
  families: { family: string; a: number; b: number; delta: number }[];
}

/**
 * Compares two formulas on what is actually in the bottle: accords are
 * expanded and each material is totalled, so moving a material between an
 * accord and the top level correctly reads as no change.
 */
export function diffFormulas(a: FormulaAnalysis, b: FormulaAnalysis): FormulaDiff {
  const totals = (an: FormulaAnalysis) => {
    const m = new Map<string, { ing: Ingredient; pct: number; parts: number }>();
    for (const l of an.lines) {
      const hit = m.get(l.ingredient.id);
      if (hit) {
        hit.pct += l.pct;
        hit.parts += l.parts;
      } else m.set(l.ingredient.id, { ing: l.ingredient, pct: l.pct, parts: l.parts });
    }
    return m;
  };

  const ma = totals(a);
  const mb = totals(b);
  const rows: DiffRow[] = [];

  for (const id of new Set([...ma.keys(), ...mb.keys()])) {
    const av = ma.get(id)?.pct ?? 0;
    const bv = mb.get(id)?.pct ?? 0;
    const aParts = ma.get(id)?.parts ?? 0;
    const bParts = mb.get(id)?.parts ?? 0;
    const ing = (ma.get(id) ?? mb.get(id))!.ing;
    const delta = bv - av;

    // A hundredth of a percent is below weighing resolution at bench scale.
    // A material whose dose is untouched but whose share moved was not edited:
    // the rest of the formula changed around it. Saying "raised" there would
    // be wrong, so it reads as "shifted".
    const doseChanged = Math.abs(bParts - aParts) > 0.001;
    const status: DiffStatus =
      av === 0
        ? "added"
        : bv === 0
          ? "removed"
          : Math.abs(delta) < 0.01
            ? "same"
            : !doseChanged
              ? "shifted"
              : delta > 0
                ? "raised"
                : "lowered";
    rows.push({ ingredient: ing, a: av, b: bv, delta, aParts, bParts, status });
  }

  rows.sort(
    (x, y) =>
      Math.abs(y.delta) - Math.abs(x.delta) || x.ingredient.name.localeCompare(y.ingredient.name),
  );

  const famMap = new Map<string, { a: number; b: number }>();
  for (const f of a.families)
    famMap.set(f.family, { a: f.pct, b: famMap.get(f.family)?.b ?? 0 });
  for (const f of b.families)
    famMap.set(f.family, { a: famMap.get(f.family)?.a ?? 0, b: f.pct });

  const families = [...famMap.entries()]
    .map(([family, v]) => ({ family, ...v, delta: v.b - v.a }))
    .filter((f) => Math.abs(f.delta) > 0.1)
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));

  return {
    rows,
    // Only deliberate edits count as changes; a shifted share is a consequence.
    changed: rows.filter((r) => !["same", "shifted"].includes(r.status)).length,
    costPerG: b.costPerGCompound - a.costPerGCompound,
    pyramid: {
      top: b.pyramid.top - a.pyramid.top,
      heart: b.pyramid.heart - a.pyramid.heart,
      base: b.pyramid.base - a.pyramid.base,
    },
    families,
  };
}
