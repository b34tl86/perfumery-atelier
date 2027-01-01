export const TYPES = [
  "essential-oil",
  "absolute",
  "aroma-chemical",
  "resinoid",
  "tincture",
  "co2-extract",
  "base",
  "solvent",
] as const;

export const FAMILIES = [
  "citrus",
  "floral",
  "green",
  "herbal",
  "spicy",
  "woody",
  "resinous",
  "balsamic",
  "amber",
  "musk",
  "animalic",
  "gourmand",
  "aldehydic",
  "marine",
  "earthy",
  "fruity",
  "leather",
  "tobacco",
] as const;

export const NOTES = ["top", "heart", "base"] as const;
export const STATUSES = ["concept", "trial", "refining", "approved", "archived"] as const;
export const CLASSIFICATIONS = ["Original", "Bought", "Public", "Study", "Availability check"] as const;
export const SUBSTRATES = ["blotter", "skin", "fabric"] as const;

export const n2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "—");
export const n1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : "—");
export const n3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3) : "—");

/** Three decimals everywhere; the weighing screen passes its balance's precision. */
export const grams = (v: number, decimals = 3) => {
  if (!Number.isFinite(v)) return "—";
  return `${v.toFixed(decimals)} g`;
};

/** As grams, without decimals that say nothing: "50 g", "12.345 g". For narrow tables. */
export const shortGrams = (v: number) => (Number.isFinite(v) ? `${Number(v.toFixed(3))} g` : "—");

export const labelize = (s: string) =>
  s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * The stock views a material list can open on. One setting drives both the
 * dashboard's Materials table and the Materials page, so the keys live here.
 */
export const MATERIAL_VIEWS = [
  { key: "all", label: "Everything" },
  { key: "instock", label: "On hand (in stock)" },
  { key: "low", label: "Low stock" },
  { key: "out", label: "Out of stock" },
  { key: "wishlist", label: "Wishlist" },
] as const;

export type MaterialView = (typeof MATERIAL_VIEWS)[number]["key"];

export const materialView = (value: unknown): MaterialView =>
  MATERIAL_VIEWS.some((v) => v.key === value) ? (value as MaterialView) : "all";

/** How long since, in one unit: 12m, 4h, 5d, then months and years. */
export const ago = (then: Date, now = Date.now()) => {
  const m = Math.max(0, Math.floor((now - then.getTime()) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  const d = Math.floor(m / 1440);
  return d < 60 ? `${d}d ago` : d < 730 ? `${Math.floor(d / 30)}mo ago` : `${Math.floor(d / 365)}y ago`;
};

/**
 * What a number box shows while it is typed in. An empty box counts as 0, but
 * writing that 0 back would make the box impossible to clear.
 */
export function shownNumber(typed: string | null, value: number | string): string {
  return typed !== null && (typed === "" || Number(typed) === Number(value)) ? typed : String(value);
}
