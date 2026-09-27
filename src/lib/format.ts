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

export const grams = (v: number) => {
  if (!Number.isFinite(v)) return "—";
  if (v === 0) return "0.000 g";
  return `${v.toFixed(3)} g`;
};

export const labelize = (s: string) =>
  s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
