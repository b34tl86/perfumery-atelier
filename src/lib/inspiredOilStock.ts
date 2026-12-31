/**
 * Pure stock math for bottling inspired oils, and for finding the alcohol a
 * bottle is filled up with. Free of database and framework imports so the
 * screen, the server and the tests all use the same sums.
 */

export type StockIngredientLike = {
  id: string;
  name: string;
  type?: string | null;
  owned?: boolean | null;
  deletedAt?: Date | string | null;
  stockG: number;
  pricePerG: number;
};

export type OilAdditive = {
  ingredientId: string;
  percentage: number;
};

export type OilDrawLine = {
  ingredientId: string;
  name: string;
  grams: number;
  stockG: number;
  cost: number;
  kind: "additive" | "alcohol";
  short: boolean;
};

/** Perfumer's alcohol, 96%. Bottles are measured in ml and stock is held in grams. */
export const ALCOHOL_G_PER_ML = 0.81;

/** What is left of an oil. `quantity` stays as bought, because price per ml is price over quantity. */
export const remainingOilMl = (oil: { quantity: number; usedQuantity?: number | null }) =>
  Math.max(0, (Number(oil.quantity) || 0) - (Number(oil.usedQuantity) || 0));

/**
 * A Production batch already took the materials and the alcohol for its own
 * bottles, so bottling its oil again would take them twice. A batch from the
 * weigh bench is only the concentrate, so its bottling is still to come.
 */
export const canBottle = (oil: { id: string; concentrateOnly?: boolean | null }) =>
  !oil.id.startsWith("batch-") || !!oil.concentrateOnly;

type AlcoholLike = Omit<StockIngredientLike, "pricePerG">;
const ALCOHOL_NAME = /\bethanol\b|\bperfumer'?s'?\s+alcohol\b|(?<!phenyl\s+)\bethyl\s+alcohol\b/i;
/** A solvent named as ethanol, whether or not it is still owned: an older batch may have used it. */
export const isAlcohol = (i: Pick<AlcoholLike, "name" | "type">) => i.type === "solvent" && ALCOHOL_NAME.test(i.name);

/**
 * The owned solvent named as ethanol, or null: nothing is guessed, since a
 * wrong match would take stock from another material. The most stock wins.
 */
export function findAlcoholIngredient<T extends AlcoholLike>(ingredients: readonly T[]): T | null {
  return ingredients
    .filter((i) => !i.deletedAt && i.owned !== false && isAlcohol(i))
    .reduce<T | null>((best, i) => (best && best.stockG >= i.stockG ? best : i), null);
}

/** Why a run cannot be recorded, in words for the screen, or null when it can. */
export function oilRunProblem(input: {
  units: number;
  volumeMl: number;
  concentratePercent: number;
  additives: readonly OilAdditive[];
}): string | null {
  const { units, volumeMl, concentratePercent, additives } = input;
  if (!Number.isInteger(units) || units < 1 || units > 10_000) return "Units must be a whole number from 1 to 10,000.";
  if (!Number.isFinite(volumeMl) || volumeMl <= 0) return "Volume must be more than 0 ml.";
  if (!(concentratePercent > 0 && concentratePercent <= 100)) return "Concentrate must be more than 0% and at most 100%.";
  if (additives.some((a) => !(a.percentage >= 0))) return "An additive cannot be below 0%.";
  const total = additives.reduce((sum, a) => sum + a.percentage, concentratePercent);
  return total > 100 + 1e-9 ? "Oil and additives come to more than 100%." : null;
}

export type BottleSize = { units: number; volumeMl: number };

/** Why a production in one or more bottle sizes cannot be recorded, or null when it can. */
export function oilSizesProblem({ sizes, ...mix }: { sizes: readonly BottleSize[]; concentratePercent: number; additives: readonly OilAdditive[] }): string | null {
  if (sizes.length === 0) return "Add a size first.";
  if (sizes.length > 20) return "Record at most 20 sizes at once.";
  for (const size of sizes) {
    const problem = oilRunProblem({ ...mix, ...size });
    if (problem) return problem;
  }
  const twice = sizes.find((s, i) => sizes.findIndex((o) => o.volumeMl === s.volumeMl) !== i);
  return twice ? `${twice.volumeMl} ml is there twice. Put those bottles in one row.` : null;
}

/** Everything a bottling run takes: the oil, each additive, and the alcohol that fills the rest of the bottle. */
export function computeOilBottlingDraw(input: {
  oil: { quantity: number; usedQuantity?: number | null };
  units: number;
  volumeMl: number;
  concentratePercent: number;
  additives: readonly OilAdditive[];
  ingredients: readonly StockIngredientLike[];
  includeAlcohol?: boolean;
}) {
  const totalMl = input.volumeMl * input.units;
  const oilAvailableMl = remainingOilMl(input.oil);
  const oilUsedMl = totalMl * (input.concentratePercent / 100);
  const oilShort = oilUsedMl > oilAvailableMl + 1e-9;

  const additives = input.additives.filter((a) => a.percentage > 0);
  const alcoholPct = Math.max(0, 100 - input.concentratePercent - additives.reduce((sum, a) => sum + a.percentage, 0));
  const alcoholUsedMl = totalMl * (alcoholPct / 100);

  const byId = new Map<string, OilDrawLine>();
  const take = (ing: StockIngredientLike, grams: number, kind: OilDrawLine["kind"]) => {
    const total = (byId.get(ing.id)?.grams ?? 0) + grams;
    byId.set(ing.id, {
      ingredientId: ing.id,
      name: ing.name,
      grams: total,
      stockG: ing.stockG,
      cost: total * (ing.pricePerG || 0),
      kind: byId.get(ing.id)?.kind ?? kind,
      short: total > ing.stockG + 1e-9,
    });
  };

  const live = new Map(input.ingredients.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  let missingAdditives = 0;
  for (const a of additives) {
    const ing = live.get(a.ingredientId);
    // Additives are dosed by volume and counted 1 ml = 1 g, as the costing table does.
    if (ing) take(ing, totalMl * (a.percentage / 100), "additive");
    else missingAdditives++;
  }
  const alcohol = findAlcoholIngredient(input.ingredients);
  if (alcohol && alcoholUsedMl > 0 && input.includeAlcohol !== false) take(alcohol, alcoholUsedMl * ALCOHOL_G_PER_ML, "alcohol");

  const lines = [...byId.values()];
  return {
    oilAvailableMl,
    oilUsedMl,
    oilAfterMl: Math.max(0, oilAvailableMl - oilUsedMl),
    oilShort,
    alcoholPct,
    alcoholUsedMl,
    alcoholName: alcohol?.name ?? null,
    missingAdditives,
    lines,
    shortCount: (oilShort ? 1 : 0) + lines.filter((l) => l.short).length,
    movements: lines.map(({ ingredientId, grams, cost }) => ({ ingredientId, grams, cost })),
  };
}
