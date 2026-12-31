import type { Accord, Batch, BottleMove, Formula, Ingredient, InspiredOil, InspiredOilRun, OrderItem, Settings } from "@/db/schema";
import { isWeighed } from "./batchEdit";
import { batchCosting } from "./batchRecord";
import { ALCOHOL_G_PER_ML, isAlcohol } from "./inspiredOilStock";
import { resolveTitle } from "./labelFields";
import { readyOn } from "./labels";

/*
 * Bottles by the batch or bottling run they came from. What is left is always
 * what was made less what left, worked out here and never stored.
 */

export type LotKind = BottleMove["lotKind"];
export type PerfumeKind = OrderItem["perfumeKind"];

export type Lot = {
  kind: LotKind;
  id: string;
  code: string;
  /** When it was made. */
  date: string;
  perfumeKind: PerfumeKind;
  perfumeId: string;
  /** What the owner calls it: the formula's or the oil's own name. */
  name: string;
  volumeMl: number;
  made: number;
  left: number;
  /** Sold before Atelier, so what they brought in is not known. */
  soldBefore: number;
  /** When it has rested, or null when there is nothing to wait for. */
  readyOn: string | null;
  unitCostAed: number;
  /** Materials without a price, so the cost is at least this. */
  unpriced: number;
};

const BATCH_OIL = "batch-";
const versioned = (f: { name: string; version: number }) => (f.version > 1 ? `${f.name} v${f.version}` : f.name);

/** What one bottle of a run cost: its share of what went in, its own bottle, box and labour, and the overhead on all of it. */
export function oilRunCost(
  run: Pick<InspiredOilRun, "units" | "volumeMl" | "oilUsedMl" | "alcoholUsedMl" | "deductions">,
  oil: Pick<InspiredOil, "price" | "quantity" | "bottleCost" | "boxCost" | "laborCost" | "overheadPercent">,
  alcoholPricePerG: number,
  alcoholInDraw: boolean,
): { unitCostAed: number; unpriced: number } {
  const units = Math.max(1, run.units);
  const oilPerMl = oil.quantity > 0 ? oil.price / oil.quantity : 0;
  const drawn = run.deductions.reduce((sum, d) => sum + (d.cost ?? 0), 0);
  const alcohol = alcoholInDraw ? 0 : run.alcoholUsedMl * ALCOHOL_G_PER_ML * alcoholPricePerG;
  // Recorded without touching stock, a run does not say which additives filled the rest.
  const unknown = run.deductions.length === 0 && run.oilUsedMl + run.alcoholUsedMl < units * run.volumeMl - 0.01;
  return {
    unitCostAed: ((run.oilUsedMl * oilPerMl + drawn + alcohol) / units + oil.bottleCost + oil.boxCost + oil.laborCost) * (1 + oil.overheadPercent / 100),
    unpriced: (run.oilUsedMl > 0 && !(oilPerMl > 0) ? 1 : 0) + run.deductions.filter((d) => d.grams > 0 && !d.cost).length + (unknown ? 1 : 0),
  };
}

export type LotSource = {
  batches: Batch[];
  runs: InspiredOilRun[];
  /** Deleted ones too: their bottles are still on the shelf. */
  oils: InspiredOil[];
  formulas: Pick<Formula, "id" | "name" | "version" | "components">[];
  ingredients: Ingredient[];
  accords: Accord[];
  moves: Pick<BottleMove, "lotKind" | "lotId" | "units" | "reason">[];
  settings: Pick<Settings, "alcoholPricePerG" | "maturationDays" | "macerationDays">;
};

export function lotsOf({ batches, runs, oils, formulas, ingredients, accords, moves, settings }: LotSource): Lot[] {
  const gone = new Map<string, number>();
  for (const m of moves) gone.set(`${m.lotKind}:${m.lotId}`, (gone.get(`${m.lotKind}:${m.lotId}`) ?? 0) + m.units);
  const left = (kind: LotKind, id: string, made: number) => Math.max(0, made - (gone.get(`${kind}:${id}`) ?? 0));
  const soldBefore = (kind: LotKind, id: string) => moves.filter((m) => m.reason === "sold_before" && m.lotKind === kind && m.lotId === id).reduce((sum, m) => sum + m.units, 0);
  const formulaOf = new Map(formulas.map((f) => [f.id, f]));
  const oilOf = new Map(oils.map((o) => [o.id, o]));
  const batchOf = new Map(batches.map((b) => [b.id, b]));
  const alcohols = new Set(ingredients.filter(isAlcohol).map((i) => i.id));
  const formulaName = (b: Batch) => {
    const f = formulaOf.get(b.formulaId);
    return f ? versioned(f) : (b.made?.name ?? "Deleted formula");
  };

  const fromBatches = batches
    // Weighed on the bench is only the concentrate: its bottles are its bottling runs.
    .filter((b) => !isWeighed(b, oilOf.get(BATCH_OIL + b.id)))
    .map((b): Lot => {
      const { costing, unpriced } = batchCosting(b, formulaOf.get(b.formulaId)?.components, ingredients, accords, settings.alcoholPricePerG);
      const dated = !b.doneOn && !Number.isNaN(Date.parse(b.date));
      return {
        kind: "batch", id: b.id, code: b.code, date: b.date, perfumeKind: "formula", perfumeId: b.formulaId, name: formulaName(b), volumeMl: b.volumeMl,
        made: b.units, left: left("batch", b.id, b.units), soldBefore: soldBefore("batch", b.id), readyOn: dated ? readyOn(b.date, settings.maturationDays, settings.macerationDays) : null,
        unitCostAed: costing.unitCost, unpriced,
      };
    });
  const fromRuns = runs.flatMap((r): Lot[] => {
    const oil = oilOf.get(r.inspiredOilId);
    if (!oil) return [];
    const batch = oil.id.startsWith(BATCH_OIL) ? batchOf.get(oil.id.slice(BATCH_OIL.length)) : undefined;
    return [{
      kind: "oil_run", id: r.id, code: r.code, date: r.date,
      ...(batch ? { perfumeKind: "formula", perfumeId: batch.formulaId, name: formulaName(batch) } : { perfumeKind: "oil", perfumeId: oil.id, name: oil.name }),
      volumeMl: r.volumeMl, made: r.units, left: left("oil_run", r.id, r.units), soldBefore: soldBefore("oil_run", r.id), readyOn: null,
      ...oilRunCost(r, oil, settings.alcoholPricePerG, r.deductions.some((d) => alcohols.has(d.ingredientId))),
    }];
  });
  return [...fromBatches, ...fromRuns];
}

/** Same perfume and size first, then the rest; lots with none left are dropped. */
export function lotsFor(item: Pick<OrderItem, "perfumeKind" | "perfumeId" | "volumeMl">, lots: Lot[]): { matching: Lot[]; others: Lot[] } {
  const same = (l: Lot) => l.perfumeKind === item.perfumeKind && l.perfumeId === item.perfumeId;
  const stocked = lots.filter((l) => l.left > 0);
  return {
    matching: stocked.filter((l) => same(l) && l.volumeMl === item.volumeMl),
    others: stocked.filter((l) => !(same(l) && l.volumeMl === item.volumeMl)).sort((a, b) => Number(same(b)) - Number(same(a))),
  };
}

export type Perfume = { kind: PerfumeKind; id: string; /** The owner's name for it. */ name: string; /** What its label and a receipt say. */ title: string };

/** Everything that can be ordered. A batch's own oil is left out: it is the formula's perfume. */
export function perfumesOf({ formulas, oils }: { formulas: Pick<Formula, "id" | "name" | "version" | "parentId" | "deletedAt">[]; oils: InspiredOil[] }): Perfume[] {
  return [
    ...formulas.filter((f) => !f.deletedAt).map((f): Perfume => ({ kind: "formula", id: f.id, name: versioned(f), title: resolveTitle({ batchId: "", formula: f, formulas, oils }).title })),
    ...oils.filter((o) => !o.deletedAt && !o.id.startsWith(BATCH_OIL)).map((o): Perfume => ({ kind: "oil", id: o.id, name: o.name, title: o.internalName?.trim() || o.name })),
  ].sort((a, b) => a.title.localeCompare(b.title));
}
