import { BASE, amount, exportPlaces, headingMoney } from "./currency";
import { parseDelimited, sniffDelimiter } from "./importMaterials";

/**
 * Reads a table of inspired oils: this page's own export, a spreadsheet or a
 * supplier's list. A line that cannot be read is reported and skipped, and a
 * blank cell never clears what an oil already has.
 */

export type OilPatch = {
  name?: string;
  internalName?: string;
  supplier?: string;
  description?: string;
  formulaId?: string;
  quantity?: number;
  price?: number;
};

export interface OilImportRow {
  /** Set when the row is an oil already in the library. */
  id?: string;
  name: string;
  supplier: string | null;
  /** Only what is written: everything for a new oil, only the differences for a known one. */
  set: OilPatch;
}

export interface OilImportReport {
  rows: OilImportRow[];
  unchanged: number;
  skipped: { line: number; reason: string }[];
  /** Said, but nothing was skipped for it. */
  notes: string[];
  unknownColumns: string[];
}

interface ExistingOil {
  id?: string;
  name: string;
  supplier?: string | null;
  internalName?: string | null;
  description?: string | null;
  formulaId?: string | null;
  quantity: number;
  price: number;
}

const header = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const same = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** This page's own export headers first, then what a spreadsheet is likely to say. */
const FIELDS: Record<string, string[]> = {
  name: ["oil", "name", "oilname", "inspiredoil", "product", "perfume"],
  internalName: ["internalname", "ownname"],
  supplier: ["supplier", "vendor", "shop"],
  formula: ["recreatedby", "recreatedbyformula", "formula"],
  description: ["description", "notes", "profile"],
  quantity: ["batchml", "batchvol", "batchsize", "batchsizeml", "quantity", "quantityml", "qty", "volume", "volumeml", "size", "sizeml", "ml"],
  price: ["totalpaidaed", "totalpaid", "pricepaid", "pricepaidaed", "price", "priceaed", "batchcost", "batchcostaed", "totalaed"],
  // Worked out from the other two, so it is known but not read.
  derived: ["costmlaed", "costml", "costpermlaed", "costperml"],
};
const FIELD_OF = new Map(Object.entries(FIELDS).flatMap(([field, names]) => names.map((n) => [n, field] as const)));

/** A plain figure, with its own unit or none. Anything else is null: "$60" is not 60 AED. */
function figure(raw: string, unit: RegExp): number | null {
  const bare = raw.replace(unit, "").replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(bare) ? Number(bare) : null;
}

export function readOils(
  raw: string,
  library: readonly ExistingOil[],
  formulas: readonly { id: string; name: string; deletedAt: Date | null }[],
  /** The currency on screen, for a price whose heading names none. */
  shown: { code: string; aedPerUnit: number } = { code: BASE, aedPerUnit: 1 },
): OilImportReport {
  const report: OilImportReport = { rows: [], unchanged: 0, skipped: [], notes: [], unknownColumns: [] };
  if (!raw.trim()) return report;
  const table = parseDelimited(raw.trim(), sniffDelimiter(raw));

  const column = new Map<string, number>();
  // What one unit of the price column is in AED. A file from this app says so itself, so a rate that moved since changes nothing.
  let priced: { code: string; rate: number | null } = { code: shown.code, rate: shown.aedPerUnit };
  table[0].forEach((h, i) => {
    const { label, code, rate } = headingMoney(h);
    const field = FIELD_OF.get(header(h)) ?? FIELD_OF.get(header(label));
    if (field === "price" && code && !column.has(field)) priced = { code, rate: code === BASE ? 1 : (rate ?? (code === shown.code ? shown.aedPerUnit : null)) };
    if (!field) {
      if (h.trim()) report.unknownColumns.push(h.trim());
    } else if (!column.has(field)) column.set(field, i);
  });
  if (!column.has("name")) {
    report.skipped.push({ line: 1, reason: "The first line needs column names, one of them called Oil or Name." });
    return report;
  }

  if (!priced.rate) {
    report.skipped.push({ line: 1, reason: `The prices are in ${priced.code}. Choose ${priced.code} as the currency in Settings first, or convert them to AED.` });
    return report;
  }

  const seen = new Set<string>();
  table.slice(1).forEach((cells, k) => {
    const line = k + 2;
    if (cells.every((c) => !c.trim())) return;
    const skip = (reason: string) => void report.skipped.push({ line, reason });
    // The export puts an apostrophe before text a spreadsheet would run as a formula.
    const at = (field: string) => (cells[column.get(field) ?? -1] ?? "").trim().replace(/^'(?=[=+\-@])/, "");

    const name = at("name");
    if (!name) return skip("No oil name.");
    const supplier = at("supplier");

    const named = library.filter((o) => same(o.name) === same(name));
    const theirs = supplier ? named.filter((o) => same(o.supplier) === same(supplier)) : named;
    const own = at("internalName") ? theirs.filter((o) => same(o.internalName) === same(at("internalName"))) : [];
    const matches = own.length === 1 ? own : theirs;
    if (matches.length > 1) {
      const alike = `You have ${matches.length} oils called "${name}"`;
      return skip(supplier ? `${alike} from the same supplier. Give each its own internal name first, or edit them on the page.` : `${alike}. Fill in the supplier to tell them apart.`);
    }
    const known = matches[0];

    const key = known?.id ?? `${same(name)}|${same(supplier)}`;
    if (seen.has(key)) return skip(`"${name}" appears twice in this file.`);
    seen.add(key);

    const quantity = at("quantity") ? figure(at("quantity"), /\s*ml\.?$/i) : undefined;
    // A cell may name its currency too, but only AED or the column's own can be read.
    const paid = /aed/i.test(at("price")) ? { code: BASE, rate: 1 } : { code: priced.code, rate: priced.rate! };
    const written = at("price") ? figure(at("price"), new RegExp(`^${paid.code}\\s*|\\s*${paid.code}$`, "i")) : undefined;
    const price = typeof written === "number" ? written * paid.rate : written;
    if (quantity === null || quantity === 0) return skip(`"${at("quantity")}" is not an amount in ml.`);
    if (price === null) return skip(`"${at("price")}" is not a price in ${paid.code}.`);
    if (!known && (quantity === undefined || price === undefined)) return skip(`"${name}" is new, so it needs the ml bought and the total paid in ${priced.code}.`);

    const wanted = at("formula");
    const formula = wanted ? formulas.find((f) => !f.deletedAt && same(f.name) === same(wanted)) : undefined;
    if (wanted && !formula) report.notes.push(`Line ${line}: no formula called "${wanted}", so none is linked.`);

    const read: OilPatch = {
      name: known ? undefined : name,
      internalName: at("internalName").slice(0, 120) || undefined,
      supplier: supplier || undefined,
      description: at("description") || undefined,
      formulaId: formula?.id,
      quantity,
      price,
    };
    // An export is rounded, so a figure that reads the same is the same.
    const differs = ([field, v]: [string, unknown]) => {
      if (v === undefined) return false;
      const now = known?.[field as keyof ExistingOil];
      const as = field === "price" ? paid : { code: BASE, rate: 1 };
      const written = (n: number) => amount(n / as.rate, exportPlaces(as.code));
      return typeof v === "number" && typeof now === "number" ? written(v) !== written(now) : v !== now;
    };
    const set = Object.fromEntries(Object.entries(read).filter(known ? differs : ([, v]) => v !== undefined)) as OilPatch;
    if (known && same(supplier) === same(known.supplier)) delete set.supplier;
    if (Object.keys(set).length === 0) report.unchanged++;
    else report.rows.push({ ...(known ? { id: known.id } : {}), name: known?.name ?? name, supplier: known ? (known.supplier ?? null) : supplier || null, set });
  });
  return report;
}
