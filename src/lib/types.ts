// Core domain model for the perfumery bench.
// All quantities are stored in grams unless a field name says otherwise.

export type NotePosition = "top" | "heart" | "base";

export type IngredientType =
  | "essential-oil"
  | "absolute"
  | "aroma-chemical"
  | "resinoid"
  | "tincture"
  | "co2-extract"
  | "base"
  | "solvent";

export type OdorFamily =
  | "citrus"
  | "floral"
  | "green"
  | "herbal"
  | "spicy"
  | "woody"
  | "resinous"
  | "balsamic"
  | "amber"
  | "musk"
  | "animalic"
  | "gourmand"
  | "aldehydic"
  | "marine"
  | "earthy"
  | "fruity"
  | "leather"
  | "tobacco";

export interface Ingredient {
  id: string;
  name: string;
  /** Trade or INCI synonym, shown as a dim subtitle in tables. */
  synonym?: string;
  cas?: string;
  type: IngredientType;
  family: OdorFamily;
  note: NotePosition;
  /** Perceived odour strength 1-10; drives the impact-weighted pyramid. */
  impact: number;
  /** Substantivity in hours on a blotter. */
  tenacity: number;
  /** Working dilution in perfumer's alcohol or DPG, percent of neat material. */
  dilution: number;
  solvent?: string;
  /** IFRA category 4 limit as percent of finished product. Null = unrestricted. */
  ifraLimit?: number | null;
  supplier?: string;
  /** Purchase price per kilogram of the neat material, in the app currency. */
  pricePerKg: number;
  /** Stock on hand of the neat material, grams. */
  stockG: number;
  /** Reorder threshold, grams. */
  reorderG: number;
  descriptors: string[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** A component line inside an accord or a formula. */
export interface Component {
  /** Ingredient id, or an accord id when `kind` is "accord". */
  refId: string;
  kind: "ingredient" | "accord";
  /** Relative parts. Percentages are derived, never stored. */
  parts: number;
  /** Dilution this line is dosed at, percent. Defaults to the ingredient's. */
  dilution?: number;
  comment?: string;
}

export interface Accord {
  id: string;
  name: string;
  family: OdorFamily;
  components: Component[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type FormulaStatus = "concept" | "trial" | "refining" | "approved" | "archived";

export interface Formula {
  id: string;
  name: string;
  code?: string;
  version: number;
  /** Id of the formula this was branched from, for version lineage. */
  parentId?: string;
  status: FormulaStatus;
  /** Target concentration of compound in the finished product, percent. */
  concentration: number;
  components: Component[];
  brief?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Evaluation {
  id: string;
  formulaId: string;
  /** ISO date of the assessment. */
  date: string;
  /** Hours after application. */
  timepoint: number;
  substrate: "blotter" | "skin" | "fabric";
  /** 1-10 overall. */
  rating: number;
  impression: string;
  /** Free-form corrective intent, e.g. "drop vetiver 2 parts". */
  action?: string;
  createdAt: number;
}

export interface Batch {
  id: string;
  formulaId: string;
  /** Batch code, e.g. 2026-014. */
  code: string;
  date: string;
  /** Finished product volume in millilitres. */
  volumeMl: number;
  /** Concentration actually used, percent. */
  concentration: number;
  /** Density of the finished product, g/ml. Alcohol-based sits near 0.87. */
  density: number;
  /** Cost of bottle, cap, label and carton per unit. */
  packagingCost: number;
  units: number;
  notes?: string;
  createdAt: number;
}

export interface Settings {
  id: "settings";
  currency: string;
  /** Default ethanol cost per kg, used in finished-product costing. */
  alcoholPricePerKg: number;
  /** Default maceration time in days, shown on production cards. */
  macerationDays: number;
}
