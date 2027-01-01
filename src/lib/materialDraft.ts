import type { Ingredient, SupplierOffer } from "@/db/schema";
import { isValidCas } from "@/lib/onlineLookup";
import {
  type IfraStatus,
  type MaterialSpec,
  type PhysicalForm,
  readSpec,
  userTags,
  writeTags,
} from "@/lib/materialSpec";

/**
 * A material while it is being edited.
 *
 * Numbers are held as the text that was typed, so a half-entered "0." or an
 * out-of-range figure can be shown back and explained instead of being
 * silently coerced. `validate` reads them; `toFormData` hands the save action
 * exactly the fields it has always received.
 */
export interface MaterialDraft {
  // Identity
  name: string;
  synonym: string;
  cas: string;
  fema: string;
  maker: string;
  origin: string;
  type: string;
  description: string;
  tags: string[];
  notes: string;
  // Olfactory
  family: string;
  subFamily: string;
  note: string;
  pyramidIcon: string;
  descriptors: string[];
  impact: string;
  tenacity: string;
  usageNotes: string;
  // Safety
  ifraStatus: IfraStatus;
  ifraLimit: string;
  skinLimit: string;
  allergens: string[];
  sdsUrl: string;
  safetyNotes: string;
  // Physical
  form: PhysicalForm | "";
  colour: string;
  sg: string;
  ri: string;
  flashC: string;
  solubility: string;
  dilution: string;
  dilutions: number[];
  solvent: string;
  // Inventory
  owned: boolean;
  stockG: string;
  reorderG: string;
  organLocation: string;
  lotNumber: string;
  expiryDate: string;
  pricePerG: string;
  priceCurrency: string;
  suppliers: SupplierOffer[];
}

export type DraftField = keyof MaterialDraft;

export const SECTIONS = [
  { key: "identity", label: "Identity" },
  { key: "inventory", label: "Inventory" },
  { key: "olfactory", label: "Olfactory" },
  { key: "safety", label: "Safety" },
  { key: "physical", label: "Physical" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];

export const FIELD_SECTION: Record<DraftField, SectionKey> = {
  name: "identity",
  synonym: "identity",
  cas: "identity",
  fema: "identity",
  maker: "identity",
  origin: "identity",
  type: "identity",
  description: "identity",
  tags: "identity",
  notes: "identity",
  family: "olfactory",
  subFamily: "olfactory",
  note: "olfactory",
  pyramidIcon: "olfactory",
  descriptors: "olfactory",
  impact: "olfactory",
  tenacity: "olfactory",
  usageNotes: "olfactory",
  ifraStatus: "safety",
  ifraLimit: "safety",
  skinLimit: "safety",
  allergens: "safety",
  sdsUrl: "safety",
  safetyNotes: "safety",
  form: "physical",
  colour: "physical",
  sg: "physical",
  ri: "physical",
  flashC: "physical",
  solubility: "physical",
  dilution: "physical",
  dilutions: "physical",
  solvent: "physical",
  owned: "inventory",
  stockG: "inventory",
  reorderG: "inventory",
  organLocation: "inventory",
  lotNumber: "inventory",
  expiryDate: "inventory",
  pricePerG: "inventory",
  priceCurrency: "inventory",
  suppliers: "inventory",
};

const text = (v: number | null | undefined) => (v == null ? "" : String(v));

export function toDraft(i: Ingredient | null): MaterialDraft {
  const spec = readSpec(i?.tags ?? []);
  // The formula maths treats a limit of zero as "no limit", so the editor does too.
  const ifraLimit = i?.ifraLimit != null && i.ifraLimit > 0 ? i.ifraLimit : null;

  let draftPrice = i?.priceOriginal ?? i?.pricePerG ?? 0;
  if (i?.suppliers && i.suppliers.length > 0) {
    const preferred = i.suppliers.find((o) => o.preferred) ?? i.suppliers[0];
    if (preferred.packSizeG && preferred.packSizeG > 0) {
      const raw = preferred.sourceAmount ?? preferred.pricePerG ?? 0;
      draftPrice = raw / preferred.packSizeG;
    }
  }

  return {
    name: i?.name ?? "",
    synonym: i?.synonym ?? "",
    cas: i?.cas ?? "",
    fema: spec.fema ?? "",
    maker: i?.maker ?? "",
    origin: i?.origin ?? "",
    type: i?.type ?? "aroma-chemical",
    description: i?.description ?? "",
    tags: userTags(i?.tags ?? []),
    notes: i?.notes ?? "",
    family: i?.family ?? "woody",
    subFamily: spec.subFamily ?? "",
    note: i?.note ?? "heart",
    pyramidIcon: i?.pyramidIcon ?? i?.note ?? "",
    descriptors: i?.descriptors ?? [],
    impact: text(i?.impact ?? 5),
    tenacity: text(i?.tenacity ?? 24),
    usageNotes: i?.usageNotes ?? "",
    ifraStatus: spec.ifraStatus ?? (ifraLimit != null ? "restricted" : "unrestricted"),
    ifraLimit: text(ifraLimit),
    skinLimit: text(spec.skinLimit),
    allergens: spec.allergens,
    sdsUrl: spec.sdsUrl ?? "",
    safetyNotes: i?.safetyNotes ?? "",
    form: spec.form ?? "",
    colour: i?.colour ?? "",
    sg: text(spec.sg),
    ri: text(spec.ri),
    flashC: text(spec.flashC),
    solubility: i?.solubility ?? "",
    dilution: text(i?.dilution ?? 100),
    dilutions: i?.dilutions ?? [],
    solvent: i?.solvent ?? "",
    owned: i?.owned ?? true,
    stockG: text(i?.stockG ?? 0),
    reorderG: text(i?.reorderG ?? 0),
    organLocation: i?.organLocation ?? "",
    lotNumber: i?.lotNumber ?? "",
    expiryDate: i?.expiryDate ?? "",
    pricePerG: text(draftPrice),
    priceCurrency: i?.priceCurrency ?? "AED",
    suppliers: i?.suppliers ?? [],
  };
}

/** Blank is "not recorded" (null); anything unparseable is NaN. */
export function parseNum(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  if (s === "") return null;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

export function specFromDraft(d: MaterialDraft): MaterialSpec {
  const n = (raw: string) => {
    const v = parseNum(raw);
    return v != null && Number.isFinite(v) ? v : null;
  };
  return {
    fema: d.fema.trim() || null,
    subFamily: d.subFamily.trim() || null,
    ifraStatus: d.ifraStatus,
    skinLimit: n(d.skinLimit),
    allergens: d.allergens,
    sdsUrl: d.sdsUrl.trim() || null,
    form: d.form || null,
    sg: n(d.sg),
    ri: n(d.ri),
    flashC: n(d.flashC),
  };
}

/* ------------------------------------------------------------ validation */

export interface Issue {
  field: DraftField;
  /** An error blocks saving; a warning is advice the perfumer may overrule. */
  level: "error" | "warn";
  message: string;
}

/** Bounds a figure must sit inside to be physically believable at all. */
const HARD = {
  sg: [0.5, 2.5],
  ri: [1.3, 1.75],
  flashC: [-50, 400],
} as const;

/** The range nearly every perfumery material falls in; outside it, ask. */
const TYPICAL = {
  sg: [0.75, 1.35],
  ri: [1.38, 1.62],
} as const;

export function validate(d: MaterialDraft, today = new Date()): Issue[] {
  const out: Issue[] = [];
  const error = (field: DraftField, message: string) => out.push({ field, level: "error", message });
  const warn = (field: DraftField, message: string) => out.push({ field, level: "warn", message });

  /** Reads a number, reporting text that is not one. Returns null when blank or bad. */
  const number = (field: DraftField, label: string): number | null => {
    const v = parseNum(d[field] as string);
    if (v !== null && Number.isNaN(v)) {
      error(field, `${label} must be a number.`);
      return null;
    }
    return v;
  };
  const percent = (field: DraftField, label: string): number | null => {
    const v = number(field, label);
    if (v !== null && (v < 0 || v > 100)) {
      error(field, `${label} is a percentage: enter 0 to 100.`);
      return null;
    }
    return v;
  };

  // Identity
  if (!d.name.trim()) error("name", "Give the material a name.");
  const cas = d.cas.trim();
  if (cas) {
    if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) warn("cas", "CAS numbers look like 78-70-6: digits, two digits, one digit.");
    else if (!isValidCas(cas)) warn("cas", "The check digit does not match. Look for a mistyped digit.");
  }
  if (d.fema.trim() && !/^\d{4}$/.test(d.fema.trim())) warn("fema", "FEMA numbers are four digits, such as 2635.");

  // Olfactory
  const impact = number("impact", "Impact");
  if (impact === null && !d.impact.trim()) error("impact", "Rate the impact from 1 to 10.");
  else if (impact !== null && (!Number.isInteger(impact) || impact < 1 || impact > 10))
    error("impact", "Impact is a whole number from 1 to 10.");
  const tenacity = number("tenacity", "Tenacity");
  if (tenacity === null && !d.tenacity.trim()) error("tenacity", "Enter the tenacity in hours.");
  else if (tenacity !== null && tenacity < 0) error("tenacity", "Tenacity cannot be negative.");
  else if (tenacity !== null && tenacity > 1000)
    warn("tenacity", "Over 1000 hours is longer than six weeks on a blotter. Check the unit is hours.");

  // Safety
  // An unrestricted material has no limit to check; the field is disabled and not saved.
  const ifra = d.ifraStatus === "unrestricted" ? null : percent("ifraLimit", "The IFRA limit");
  const skin = percent("skinLimit", "The skin-use limit");
  if (d.ifraStatus === "restricted" && ifra === null && !out.some((x) => x.field === "ifraLimit"))
    warn("ifraLimit", "Marked restricted, but no limit is recorded. Formulas cannot check it.");
  if (d.ifraStatus === "prohibited")
    warn("ifraStatus", "Prohibited by IFRA. Keep it for study only and out of anything worn.");
  if (ifra !== null && skin !== null && ifra > 0 && skin > ifra)
    warn("skinLimit", `Above the IFRA limit of ${ifra}%.`);
  const sds = d.sdsUrl.trim();
  if (sds && !/^https?:\/\/\S+\.\S+/i.test(sds)) error("sdsUrl", "Enter a full link starting with https://");

  // Physical
  (["sg", "ri"] as const).forEach((field) => {
    const label = field === "sg" ? "Specific gravity" : "Refractive index";
    const v = number(field, label);
    if (v === null) return;
    const [lo, hi] = HARD[field];
    const [tLo, tHi] = TYPICAL[field];
    if (v < lo || v > hi) error(field, `${label} must be between ${lo} and ${hi}.`);
    else if (v < tLo || v > tHi) warn(field, `Unusual: most materials sit between ${tLo} and ${tHi}.`);
  });
  const flash = number("flashC", "Flash point");
  if (flash !== null) {
    const [lo, hi] = HARD.flashC;
    if (flash < lo || flash > hi) error("flashC", `Flash point must be between ${lo} and ${hi} °C.`);
    else if (flash < 60) warn("flashC", "Below 60 °C: flammable liquid. Store away from heat; ships as dangerous goods.");
  }
  const dilution = number("dilution", "Working strength");
  if (dilution === null && !d.dilution.trim()) error("dilution", "Enter the working strength. 100 means neat.");
  else if (dilution !== null && (dilution <= 0 || dilution > 100))
    error("dilution", "Working strength must be above 0 and at most 100%.");
  else if (dilution !== null && dilution < 100 && !d.solvent.trim())
    warn("solvent", `The other ${trim(100 - dilution)}% is unnamed. Record the solvent.`);

  // Inventory
  const stock = number("stockG", "Stock");
  if (stock !== null && stock < 0) error("stockG", "Stock cannot be negative.");
  const reorder = number("reorderG", "The reorder level");
  if (reorder !== null && reorder < 0) error("reorderG", "The reorder level cannot be negative.");
  if (!d.owned && stock !== null && stock > 0)
    warn("stockG", "Wishlist materials hold no stock. This figure is cleared on save.");
  const price = number("pricePerG", "Price");
  if (price !== null && price < 0) error("pricePerG", "Price cannot be negative.");
  if (d.expiryDate && d.expiryDate < today.toISOString().slice(0, 10))
    warn("expiryDate", "This date has passed. Smell the bottle before dosing from it.");
  if (d.suppliers.some((o) => (o.sourceAmount ?? o.pricePerG ?? 0) < 0 || (o.packSizeG ?? 0) < 0))
    error("suppliers", "A supplier has a negative price or pack size.");
  else if (d.suppliers.some((o) => !o.name.trim())) warn("suppliers", "A supplier has no name.");

  return out;
}

/** 90, 99.5, 99.75 — no trailing zeros, no float noise. */
export const trim = (v: number) => String(Math.round(v * 1000) / 1000);

/* ----------------------------------------------------------------- dirty */

export function dirtyFields(initial: MaterialDraft, current: MaterialDraft): DraftField[] {
  return (Object.keys(current) as DraftField[]).filter(
    (k) => JSON.stringify(initial[k]) !== JSON.stringify(current[k]),
  );
}

/* ------------------------------------------------------------------ save */

/**
 * The form payload `saveIngredient` expects, field for field. The properties
 * with no column of their own are folded into `tags`.
 *
 * `opened` is the saved material the draft started from. Its stock and its
 * strengths change without anybody editing it, so they are sent only when they
 * were touched, together with what they were.
 */
export function toFormData(d: MaterialDraft, id: string | null, opened?: { draft: MaterialDraft; rev: string }): FormData {
  const fd = new FormData();
  const set = (k: string, v: string) => fd.set(k, v);
  const num = (raw: string) => {
    const v = parseNum(raw);
    return v != null && Number.isFinite(v) ? String(v) : "";
  };
  // Commas separate list items on the wire, so none may survive inside one.
  const list = (items: readonly string[]) => items.map((s) => s.replace(/,/g, " ").trim()).filter(Boolean).join(", ");

  set("id", id ?? "");
  set("name", d.name.trim());
  set("synonym", d.synonym);
  set("cas", d.cas);
  set("maker", d.maker);
  set("origin", d.origin);
  set("type", d.type);
  set("description", d.description);
  set("notes", d.notes);
  set("family", d.family);
  set("note", d.note);
  set("pyramidIcon", d.pyramidIcon);
  set("descriptors", list(d.descriptors));
  set("impact", num(d.impact));
  set("tenacity", num(d.tenacity));
  set("usageNotes", d.usageNotes);
  set("ifraLimit", d.ifraStatus === "unrestricted" ? "" : num(d.ifraLimit));
  set("safetyNotes", d.safetyNotes);
  set("colour", d.colour);
  set("solubility", d.solubility);
  set("dilution", num(d.dilution));
  const touched = new Set(opened && dirtyFields(opened.draft, d));
  if (!opened || touched.has("dilutions")) set("dilutions", d.dilutions.join(", "));
  set("solvent", d.solvent);
  if (!opened || touched.has("stockG") || touched.has("owned")) {
    set("owned", d.owned ? "1" : "0");
    set("stockG", num(d.stockG));
    if (opened) set("stockWas", num(opened.draft.stockG));
  }
  if (opened) {
    set("rev", opened.rev);
    if (touched.has("dilutions")) set("dilutionsWas", JSON.stringify(opened.draft.dilutions));
  }
  set("reorderG", num(d.reorderG));
  set("organLocation", d.organLocation);
  set("lotNumber", d.lotNumber);
  set("expiryDate", d.expiryDate);
  set("pricePerG", num(d.pricePerG));
  set("priceCurrency", d.priceCurrency);
  set("suppliers", JSON.stringify(d.suppliers));
  set("tags", list(writeTags(d.tags, specFromDraft(d))));
  return fd;
}
