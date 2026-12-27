/**
 * The internal names a label can be shown and printed for, from Inspired Oils, formulas and batches.
 * One without an internal name is left out: its oil or formula name never stands in. Pure.
 */
import { oilBatch, oilLabelValues } from "./inspiredOils";
import { labelValues, resolveTitle, type FieldKey, type TitleOil } from "./labelFields";

export const NAME_GROUPS = ["Inspired oils", "Formulas", "Batches"] as const;

export type NameChoice = {
  id: string;
  group: (typeof NAME_GROUPS)[number];
  /** The internal name; what it belongs to is added only when two in a group share it. */
  label: string;
  values: Record<FieldKey, string>;
  /** Where the name came from, as the print window says it. */
  source: string;
  /** An oil with no batch is dated the day it was bought, in the browser's own time zone. */
  madeAt?: string;
};

type Oil = TitleOil & { targetVolume: number; concentratePercent: number; date: Date };
type Formula = { id: string; name: string; version: number; parentId: string | null; concentration: number; deletedAt: Date | null };
type Batch = { id: string; code: string; date: string; formulaId: string | null; volumeMl: number; concentration: number };

export function nameChoices(o: {
  oils: Oil[];
  formulas: Formula[];
  batches: Batch[];
  settings: { maturationDays: number; macerationDays: number; defaultTargetVolume: number };
  /** Without this the batches only date the oils they made: no codes, and no names of their own. */
  seesBatches: boolean;
}): NameChoice[] {
  const { formulas, batches, settings } = o;
  const days = { maturationDays: settings.maturationDays, macerationDays: settings.macerationDays };
  const byName = (a: NameChoice, b: NameChoice) => a.label.localeCompare(b.label);
  const labelled = (group: (NameChoice & { of: string })[]): NameChoice[] =>
    group.map(({ of, ...n }) => ({ ...n, label: group.filter((x) => x.label === n.label).length > 1 ? `${n.label} · ${of}` : n.label })).sort(byName);

  const oils = o.oils
    .filter((x) => !x.deletedAt && x.internalName?.trim())
    .map((oil) => {
      const batch = oilBatch(oil, batches, days, o.seesBatches);
      const formula = formulas.find((f) => f.id === oil.formulaId && !f.deletedAt) ?? null;
      const name = oil.internalName!.trim();
      return {
        id: `oil:${oil.id}`,
        group: "Inspired oils" as const,
        label: name,
        of: oil.name,
        values: oilLabelValues({ oil, formula, made: oil.date.toISOString().slice(0, 10), batch }),
        source: `Inspired Oil '${oil.name}'`,
        ...(batch ? {} : { madeAt: oil.date.toISOString() }),
      };
    });

  const fromFormulas = formulas
    .filter((f) => !f.deletedAt)
    .flatMap((formula) => {
      const { title, source } = resolveTitle({ batchId: "", formula, formulas, oils: o.oils });
      if (source === "formula name") return [];
      return [{
        id: `formula:${formula.id}`,
        group: "Formulas" as const,
        label: title,
        of: `${formula.name} v${formula.version}`,
        // Nothing has been made from it here, so the batch code and dates stay blank.
        values: {
          ...labelValues({
            batch: { code: "", date: "2000-01-01", volumeMl: settings.defaultTargetVolume, concentration: formula.concentration },
            formula,
            title,
            ...days,
          }),
          made: "",
          ready: "",
        },
        source,
      }];
    });

  const fromBatches = (o.seesBatches ? batches : []).flatMap((batch) => {
    const formula = formulas.find((f) => f.id === batch.formulaId);
    if (!formula) return [];
    const { title, source } = resolveTitle({ batchId: batch.id, formula, formulas, oils: o.oils });
    if (source === "formula name") return [];
    return [{ id: `batch:${batch.id}`, group: "Batches" as const, label: title, of: batch.code, values: labelValues({ batch, formula, title, ...days }), source }];
  });

  return [...labelled(oils), ...labelled(fromFormulas), ...labelled(fromBatches)];
}
