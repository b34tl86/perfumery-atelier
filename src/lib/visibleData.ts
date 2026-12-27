import type { Settings } from "@/db/schema";
import { SHOWS, allows, type ModuleKey, type Permissions } from "./permissions";

/*
 * What leaves the server. A page passes on only what the person may see:
 * hiding a name on the screen does not take it out of the page's data.
 */

/**
 * Empties each list unless the person may open its module, or `page`, which
 * they can open, shows it. Formulas and accords on a page keep what they are
 * made of: without it their costs would be wrong and their lines look broken.
 * Evaluations and Settings show names only, so neither is a `page` here.
 */
export function visibleData<T extends { ingredients: unknown[]; accords: unknown[]; formulas: unknown[] }>(
  data: T,
  p: Permissions,
  page?: Exclude<ModuleKey, "evaluations" | "settings">,
): T {
  const shown = (key: ModuleKey) =>
    allows(p, key, "view") || (!!page && [page, "formulas" as const, "accords" as const].some((m) => allows(p, m, "view") && SHOWS[m].includes(key)));
  return {
    ...data,
    ingredients: shown("materials") ? data.ingredients : [],
    accords: shown("accords") ? data.accords : [],
    formulas: shown("formulas") ? data.formulas : [],
  };
}

const COUNTED = { materials: "materials", accords: "accords", formulas: "formulas", inspiredOils: "oils", toBuy: "shopping" } as const;

/** The menu's counts, with a zero for what this person cannot open. */
export const visibleCounts = (counts: Record<keyof typeof COUNTED, number>, p: Permissions) =>
  Object.fromEntries(Object.entries(COUNTED).map(([key, module]) => [key, allows(p, module, "view") ? counts[key as keyof typeof COUNTED] : 0])) as typeof counts;

/** The settings Production and Inspired Oils work with. The rest stays on the server. */
export const pageSettings = ({
  alcoholPricePerG, maturationDays, macerationDays, labelFormat, houseName, tableRowsPerPage, customFixatives, defaultTargetVolume,
  defaultConcentratePercent, defaultBottleCost, defaultBoxCost, defaultLaborCost, defaultOverheadPercent, defaultTargetMargin, defaultAdditives,
}: Settings) => ({
  alcoholPricePerG, maturationDays, macerationDays, labelFormat, houseName, tableRowsPerPage, customFixatives, defaultTargetVolume,
  defaultConcentratePercent, defaultBottleCost, defaultBoxCost, defaultLaborCost, defaultOverheadPercent, defaultTargetMargin, defaultAdditives,
});
export type PageSettings = ReturnType<typeof pageSettings>;

/** The photo versions of these records only: materials and oils keep theirs in one place. */
export const photosOf = (versions: Record<string, number>, records: { id: string }[]): Record<string, number> =>
  Object.fromEntries(records.flatMap(({ id }) => (versions[id] ? [[id, versions[id]]] : [])));
