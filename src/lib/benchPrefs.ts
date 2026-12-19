/**
 * The settings that change how the bench behaves, in the shape the screens
 * read them. A saved value that makes no sense falls back to how the app
 * behaved before the setting was connected, so a bad entry cannot break a page.
 */
export interface BenchPrefs {
  /** Shown beside the app's name. */
  houseName: string;
  /** The reorder level for a material that has none of its own, in grams. 0 switches it off. */
  lowStockFloorG: number;
  /** "Requires retest" lists materials whose retest date falls within this many days. */
  retestWindowDays: number;
  /** Decimal places on the weighing screen, from the balance's precision. */
  weighDecimals: number;
  /** The batch size a formula or accord opens at, in grams. */
  defaultBatchG: number;
  /** Suggested when a dilution has no solvent named. */
  defaultSolvent: string;
  /** The brand font and logo (asset ids) for the atelier's own prints, or null. */
  printFontId: string | null;
  printLogoId: string | null;
}

export const DEFAULT_BENCH_PREFS: BenchPrefs = {
  houseName: "",
  lowStockFloorG: 0,
  retestWindowDays: 30,
  weighDecimals: 3,
  defaultBatchG: 100,
  defaultSolvent: "",
  printFontId: null,
  printLogoId: null,
};

/** "0.01" → 2. Anything that is not a power of ten from 1 down to 0.0001 keeps the default. */
function decimalsOf(precision: string): number {
  const at = ["1", "0.1", "0.01", "0.001", "0.0001"].indexOf(String(precision).trim());
  return at === -1 ? DEFAULT_BENCH_PREFS.weighDecimals : at;
}

const positive = (v: number, fallback: number) => (Number.isFinite(v) && v > 0 ? v : fallback);

export function toBenchPrefs(s: {
  houseName: string;
  lowStockThresholdGrams: number;
  retestAlertIntervalDays: number;
  balancePrecision: string;
  defaultTrialBatchSize: number;
  defaultCarrierSolvent: string;
  printFontId?: string | null;
  printLogoId?: string | null;
}): BenchPrefs {
  return {
    houseName: (s.houseName ?? "").trim(),
    lowStockFloorG: positive(s.lowStockThresholdGrams, DEFAULT_BENCH_PREFS.lowStockFloorG),
    retestWindowDays: positive(s.retestAlertIntervalDays, DEFAULT_BENCH_PREFS.retestWindowDays),
    weighDecimals: decimalsOf(s.balancePrecision),
    defaultBatchG: positive(s.defaultTrialBatchSize, DEFAULT_BENCH_PREFS.defaultBatchG),
    defaultSolvent: (s.defaultCarrierSolvent ?? "").trim(),
    printFontId: s.printFontId || null,
    printLogoId: s.printLogoId || null,
  };
}
