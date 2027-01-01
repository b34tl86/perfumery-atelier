import { BASE, CURRENCIES, amount, exportPlaces, headingMoney } from "./currency";
import { FAMILIES, NOTES, TYPES } from "./format";
import { familyNames, readName, typeNames } from "./materialLists";

/**
 * Reads a table of materials — whatever a supplier, a spreadsheet or this
 * app's own export produced — into rows the bench can store.
 *
 * The rule throughout is that a file should never be rejected wholesale for a
 * fault in one line: an unreadable row is reported and skipped, and a missing
 * column falls back to the same default the material form uses.
 */

export interface ImportRow {
  /** Set when the row matches a material already in the library. */
  id?: string;
  name: string;
  synonym: string | null;
  cas: string | null;
  maker: string | null;
  origin: string | null;
  type: string;
  family: string;
  note: string;
  impact: number;
  tenacity: number;
  dilution: number;
  ifraLimit: number | null;
  pricePerG: number;
  priceOriginal?: number;
  priceCurrency?: string;
  packG?: number;
  stockG: number;
  reorderG: number;
  owned: boolean;
  supplier: string | null;
  descriptors: string[];
  tags: string[];
  description: string | null;
  notes: string | null;
}

export interface ImportReport {
  rows: ImportRow[];
  /**
   * "list" when the text was a bare list of names rather than a table with a
   * header — a shopping list, or names copied out of a supplier's catalogue.
   */
  mode: "table" | "list";
  /**
   * Which fields the header actually carried. An update writes only these, so
   * a price list cannot blank the stock and notes it knew nothing about.
   */
  fields: string[];
  /** Rows that could not be read, with the line number and the reason. */
  skipped: { line: number; reason: string }[];
  /** Headers present in the file that nothing here knows about. */
  unknownColumns: string[];
  created: number;
  updated: number;
}

/** RFC 4180: quoted fields may hold commas, newlines and doubled quotes. */
export function parseDelimited(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (quoted) {
      if (c === '"') {
        if (text[k + 1] === '"') {
          field += '"';
          k++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** A tab-separated paste from a spreadsheet is as likely as a comma file. */
export function sniffDelimiter(text: string) {
  const head = text.slice(0, 2000);
  const tabs = (head.match(/\t/g) ?? []).length;
  const commas = (head.match(/,/g) ?? []).length;
  const semis = (head.match(/;/g) ?? []).length;
  if (tabs > commas && tabs > semis) return "\t";
  if (semis > commas) return ";";
  return ",";
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Header aliases. The app's own export headers come first, then the spellings
 * a supplier list or a spreadsheet is likely to use.
 */
const FIELDS: Record<string, string[]> = {
  name: ["material", "name", "materialname", "ingredient", "product"],
  synonym: ["synonym", "tradename", "synonymtradename", "alternativename", "inci"],
  cas: ["cas", "casnumber", "casno", "casrn"],
  maker: ["maker", "manufacturer", "producer", "brand", "house"],
  origin: ["origin", "source", "botanicalorigin", "country"],
  type: ["type", "category", "categorytype", "materialtype"],
  family: ["family", "odourfamily", "odorfamily", "olfactivefamily"],
  note: ["note", "noteposition", "position", "pyramid"],
  impact: ["impact", "strength", "odourstrength"],
  tenacity: ["tenacity", "tenacityh", "tenacityhours", "substantivity", "longevity"],
  dilution: ["dilution", "dilutionpercent", "workingdilution", "dilutionstrength"],
  ifraLimit: ["ifra", "ifrapercent", "ifralimit", "ifralimitpercent", "restriction"],
  priceOriginal: ["price", "unitprice", "cost"],
  pricePerG: ["aedg", "pricepergram", "priceperg", "aedpergram"],
  packG: ["pack", "packsize", "packg", "size", "packsizeg"],
  stockG: ["stockg", "stock", "qty", "quantity", "quantityavailable", "onhand", "grams"],
  reorderG: ["reorderatg", "reorder", "reorderg", "reorderlevel", "reorderthreshold"],
  owned: ["status", "owned", "ownership", "wishlist"],
  supplier: ["supplier", "vendor", "shop", "seller", "distributor"],
  descriptors: ["odourprofile", "odorprofile", "descriptors", "profile", "olfactivedescription"],
  tags: ["tags", "labels", "groups"],
  description: ["description", "notesdescription", "about"],
  notes: ["benchnotes", "comment", "comments", "remarks", "note2"],
};

const HEADER_TO_FIELD = new Map<string, string>();
for (const [field, aliases] of Object.entries(FIELDS)) {
  for (const a of aliases) if (!HEADER_TO_FIELD.has(a)) HEADER_TO_FIELD.set(a, field);
}

/** "Aroma Chemical" and "aroma-chemical" are the same thing to a human. */
function pickEnum(raw: string, allowed: readonly string[], fallback: string) {
  const want = norm(raw);
  if (!want) return fallback;
  const hit = allowed.find((a) => norm(a) === want);
  if (hit) return hit;
  // A partial match catches "woody amber" against "woody".
  const loose = allowed.find((a) => want.startsWith(norm(a)) || norm(a).startsWith(want));
  return loose ?? fallback;
}

/** A type or family from the file: a known one, or a new one kept as written. Only a blank gets the default. */
function pickName(key: "type" | "family", raw: string, fallback: string) {
  const known = (key === "type" ? typeNames() : familyNames()).find((n) => norm(n) === norm(raw));
  return known || pickEnum(raw, key === "type" ? TYPES : FAMILIES, "") || readName(key, raw) || fallback;
}

function num(raw: string, fallback: number) {
  if (!raw) return fallback;
  // Tolerates "AED 1.20", "1,20" and "12 g".
  const cleaned = raw.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

const list = (raw: string) =>
  raw
    .split(/[;,|]/)
    .map((s) => s.trim())
    .filter(Boolean);

const text = (raw: string) => {
  const v = raw.trim();
  return v === "" ? null : v;
};

export interface ExistingMaterial {
  id: string;
  name: string;
  cas?: string | null;
  pricePerG?: number;
}

/**
 * Turns a pasted or uploaded table into rows, matching each against the
 * library so an import updates a material rather than duplicating it.
 */
export function readMaterials(
  raw: string,
  library: ExistingMaterial[],
  listStatus: "owned" | "wishlist" = "wishlist",
  rates?: Record<string, number>,
): ImportReport {
  const table = parseDelimited(raw.trim(), sniffDelimiter(raw));
  const skipped: { line: number; reason: string }[] = [];
  if (table.length === 0) {
    return { rows: [], mode: "table", fields: [], skipped, unknownColumns: [], created: 0, updated: 0 };
  }

  const header = table[0].map((h) => norm(h));
  const map = new Map<string, number>();
  const unknownColumns: string[] = [];
  let detectedCurrency = "AED";
  // A file from this app names the rate it was made at, so a rate that moved since changes nothing.
  let fileRate: number | null = null;

  header.forEach((h, idx) => {
    let field = HEADER_TO_FIELD.get(h);
    const money = headingMoney(table[0][idx]);
    // "USD/g", as this app exports it.
    if (!field && money.code && norm(money.label) === "g") {
      field = "pricePerG";
      detectedCurrency = money.code;
      fileRate = money.rate;
    }
    
    // Auto-detect currency from price-like columns if not exactly matched
    if (!field && (h.includes("price") || h.includes("cost"))) {
      const found = money.code ?? CURRENCIES.slice(0, 10).find((c) => h.includes(c.code.toLowerCase()))?.code;
      if (found) {
        field = h.includes("gram") || h.includes("per") ? "pricePerG" : "priceOriginal";
        detectedCurrency = found;
        fileRate = money.rate;
      }
      if (!field) field = h.includes("gram") || h.includes("per") ? "pricePerG" : "priceOriginal";
    }

    if (!field) {
      if (h) unknownColumns.push(table[0][idx].trim());
      return;
    }
    if (!map.has(field)) map.set(field, idx);
  });

  // If a price column was found but no pack size column, assume it's price per gram.
  // This prevents prices from becoming 0 when the user omits the pack column.
  if (map.has("priceOriginal") && !map.has("packG") && !map.has("pricePerG")) {
    map.set("pricePerG", map.get("priceOriginal")!);
    map.delete("priceOriginal");
  }

  // Nothing in the first row is a column this knows: the text is a plain list
  // of names, so every line is a material — including the first.
  if (map.size === 0) return readList(table, library, listStatus);

  if (!map.has("name")) {
    return {
      rows: [],
      mode: "table",
      fields: [],
      skipped: [
        {
          line: 1,
          reason:
            "There are columns here, but none of them is the material name. Expected a column called Material or Name.",
        },
      ],
      unknownColumns,
      created: 0,
      updated: 0,
    };
  }

  const byName = new Map(library.map((m) => [norm(m.name), m]));
  const byCas = new Map(library.filter((m) => m.cas).map((m) => [norm(m.cas!), m]));
  const seen = new Set<string>();

  const at = (cells: string[], field: string) => {
    const idx = map.get(field);
    return idx === undefined ? "" : (cells[idx] ?? "").trim();
  };

  const rows: ImportRow[] = [];
  let created = 0;
  let updated = 0;

  table.slice(1).forEach((cells, k) => {
    const line = k + 2;
    // A blank line is not a fault, it is just a blank line.
    if (cells.every((c) => c.trim() === "")) return;
    const name = at(cells, "name");
    if (!name) {
      skipped.push({ line, reason: "No material name." });
      return;
    }
    if (seen.has(norm(name))) {
      skipped.push({ line, reason: `"${name}" appears twice in this file.` });
      return;
    }
    seen.add(norm(name));

    const cas = text(at(cells, "cas"));
    const match = byName.get(norm(name)) ?? (cas ? byCas.get(norm(cas)) : undefined);
    if (match) updated++;
    else created++;

    const statusRaw = at(cells, "owned");
    const owned = statusRaw === "" ? true : !/wish|no|false|0/i.test(statusRaw);
    const ifraRaw = at(cells, "ifraLimit");

    rows.push({
      id: match?.id,
      name,
      synonym: text(at(cells, "synonym")),
      cas,
      maker: text(at(cells, "maker")),
      origin: text(at(cells, "origin")),
      type: pickName("type", at(cells, "type"), "aroma-chemical"),
      family: pickName("family", at(cells, "family"), "woody"),
      note: pickEnum(at(cells, "note"), NOTES, "heart"),
      impact: Math.min(10, Math.max(1, num(at(cells, "impact"), 5))),
      tenacity: num(at(cells, "tenacity"), 24),
      dilution: num(at(cells, "dilution"), 100),
      ifraLimit: ifraRaw === "" ? null : num(ifraRaw, 0),
      packG: num(at(cells, "packG"), 0),
      priceOriginal: num(at(cells, "priceOriginal"), 0) || (detectedCurrency === BASE ? 0 : num(at(cells, "pricePerG"), 0)) || undefined,
      priceCurrency: detectedCurrency,
      pricePerG: (() => {
        const pOriginal = num(at(cells, "priceOriginal"), 0);
        const pPack = num(at(cells, "packG"), 0);
        const pPerG = num(at(cells, "pricePerG"), 0) || (pOriginal && pPack ? pOriginal / pPack : 0);
        
        const rate = detectedCurrency === BASE ? 1 : (fileRate ?? rates?.[detectedCurrency] ?? 1);
        // An export is rounded: a price that reads the same is the same.
        const written = (n: number) => amount(n, exportPlaces(detectedCurrency, true));
        if (match?.pricePerG && written(pPerG) === written(match.pricePerG / rate)) return match.pricePerG;
        return pPerG * rate;
      })(),
      stockG: owned ? num(at(cells, "stockG"), 0) : 0,
      reorderG: num(at(cells, "reorderG"), 0),
      owned,
      supplier: text(at(cells, "supplier")),
      descriptors: list(at(cells, "descriptors")),
      tags: list(at(cells, "tags")),
      description: text(at(cells, "description")),
      notes: text(at(cells, "notes")),
    });
  });

  const finalFields = new Set(map.keys());
  if (finalFields.has("priceOriginal") || finalFields.has("pricePerG")) {
    finalFields.add("pricePerG");
    finalFields.add("priceOriginal");
    finalFields.add("priceCurrency");
  }

  return { rows, mode: "table", fields: [...finalFields], skipped, unknownColumns, created, updated };
}

/** Leading bullets and numbering, without touching a name like 2-Phenylethanol. */
const debullet = (line: string) => line.replace(/^\s*(?:[-*•–—]|\d+[.)])\s+/, "").trim();

/**
 * A bare list of names. Each line becomes a material with the defaults of the
 * material form, and nothing else is claimed about it — a name on a list says
 * what you want, not what it costs or how it smells.
 *
 * A name already in the library is left alone rather than overwritten with
 * defaults: the list is asking for it to exist, and it already does.
 */
function readList(
  table: string[][],
  library: ExistingMaterial[],
  listStatus: "owned" | "wishlist",
): ImportReport {
  const byName = new Map(library.map((m) => [norm(m.name), m]));
  const skipped: { line: number; reason: string }[] = [];
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  const owned = listStatus === "owned";

  table.forEach((cells, k) => {
    const line = k + 1;
    const name = debullet(cells.join(" ").trim());
    if (!name) return;
    if (seen.has(norm(name))) {
      skipped.push({ line, reason: `"${name}" appears twice in this list.` });
      return;
    }
    seen.add(norm(name));
    if (byName.has(norm(name))) {
      skipped.push({ line, reason: `"${name}" is already in the library.` });
      return;
    }
    rows.push({
      name,
      synonym: null,
      cas: null,
      maker: null,
      origin: null,
      type: "aroma-chemical",
      family: "woody",
      note: "heart",
      impact: 5,
      tenacity: 24,
      dilution: 100,
      ifraLimit: null,
      pricePerG: 0,
      stockG: 0,
      reorderG: 0,
      owned,
      supplier: null,
      descriptors: [],
      tags: [],
      description: null,
      notes: "Added from a list — check note, family, dilution and price.",
    });
  });

  return {
    rows,
    mode: "list",
    fields: [],
    skipped,
    unknownColumns: [],
    created: rows.length,
    updated: 0,
  };
}
