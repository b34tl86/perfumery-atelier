/**
 * Inspired oils: the search the list uses, and the record a production batch
 * leaves behind.
 */

/** Name, supplier, or the internal name the owner gave it. */
export function oilMatchesSearch(
  oil: { name: string; supplier?: string | null; internalName?: string | null },
  search: string,
): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return [oil.name, oil.supplier, oil.internalName].some((v) => (v ?? "").toLowerCase().includes(needle));
}

/** The live formula that recreates this oil, or null when none is set, it is unknown, or it was deleted. */
export function recreationOf(
  oil: { formulaId: string | null },
  formulas: { id: string; name: string; deletedAt: Date | null }[],
): { id: string; name: string } | null {
  const f = oil.formulaId ? formulas.find((x) => x.id === oil.formulaId && !x.deletedAt) : undefined;
  return f ? { id: f.id, name: f.name } : null;
}

/**
 * What a batch writes into Inspired oils, so the oil it made can be costed and
 * sold like any other. `insert` is the first record; `update` is what a later
 * save of the same batch refreshes.
 *
 * The update leaves out everything typed on the oil itself — its internal
 * name, its additives, its margin — so re-saving a batch never undoes that.
 */
export function batchOilRecord(input: {
  batch: { id: string; code: string; date: string; volumeMl: number; concentration: number; units: number };
  formula: { name: string; version?: number | null };
  /** Grams of compound the batch used. */
  compoundG: number;
  /** What the materials drawn for it cost. */
  materialCost: number;
}) {
  const { batch, formula, compoundG, materialCost } = input;
  const made = new Date(`${batch.date}T00:00:00Z`);
  const units = `${batch.units} ${batch.units === 1 ? "unit" : "units"}`;
  const update = {
    name: `${formula.name} - Batch ${batch.code}`,
    description:
      `Formula ${formula.name}${formula.version != null ? ` v${formula.version}` : ""}, batch ${batch.code}, ` +
      `${units} of ${batch.volumeMl} ml at ${batch.concentration}%, made ${batch.date}`,
    quantity: compoundG,
    price: materialCost,
    targetVolume: batch.volumeMl,
    concentratePercent: batch.concentration,
    date: Number.isNaN(made.getTime()) ? new Date() : made,
  };
  return { insert: { id: `batch-${batch.id}`, supplier: "In-House", ...update }, update };
}
