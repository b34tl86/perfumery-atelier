import { parseDelimited, sniffDelimiter } from "./importMaterials";
import { matchIngredient, parseFormulaText } from "./parseFormula";

/**
 * Reads a list of materials to buy, in grams: this page's own export, a
 * spreadsheet, or plain lines like "Hedione 50 g". A line that cannot be read
 * or matched is reported, never guessed.
 */

export interface BuyRow {
  id: string;
  /** The material's name in the library. */
  name: string;
  readAs: string;
  grams: number;
  /** False when only a similar name was found. */
  sure: boolean;
}
export interface BuyList {
  rows: BuyRow[];
  skipped: string[];
}
type Library = { id: string; name: string; synonym?: string | null; cas?: string | null; owned?: boolean }[];
export type BuyLine = { name: string; grams: number; cas?: string | null };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const NAME = ["material", "materialname", "name", "ingredient", "product", "item"];
/** In order of preference: what to order comes before what is short. */
const GRAMS = ["orderg", "order", "buyg", "buy", "grams", "g", "quantityg", "quantity", "qtyg", "qty", "amountg", "amount", "weightg", "weight", "shortg", "shortfallg", "shortfall"];
const CAS = ["cas", "casnumber", "casno", "casrn"];

/** Grams from "25", "12,5 g", "1.5 kg" or "500 mg"; null for anything else, millilitres included. */
function toGrams(raw: string): number | null {
  const m = raw.trim().match(/^(\d[\d\s.,]*?)\s*(kg|mg|g|gr|grams?)?$/i);
  if (!m) return null;
  const bare = m[1].replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(bare)) return null;
  const unit = (m[2] ?? "g").toLowerCase();
  return Number(bare) * (unit === "kg" ? 1000 : unit === "mg" ? 0.001 : 1);
}

/** Finds each line's material; the same one twice is one row with both amounts. */
export function matchBuyLines(lines: BuyLine[], library: Library): BuyList {
  const rows = new Map<string, BuyRow>();
  const skipped: string[] = [];
  for (const { name, grams, cas } of lines) {
    const { match, confidence } = matchIngredient(name, library, cas);
    if (!match || confidence === "weak") {
      skipped.push(`${name}: not in Materials${match ? `. The nearest is ${match.name}` : ""}`);
      continue;
    }
    const had = rows.get(match.id);
    if (had) {
      had.grams += grams;
      had.sure &&= confidence === "exact";
    } else rows.set(match.id, { id: match.id, name: match.name, readAs: name, grams, sure: confidence === "exact" });
  }
  return { rows: [...rows.values()], skipped };
}

export function readBuyList(raw: string, library: Library): BuyList {
  if (!raw.trim()) return { rows: [], skipped: [] };
  const [head = [], ...body] = parseDelimited(raw, sniffDelimiter(raw));
  const heads = head.map(norm);
  const find = (names: string[]) => names.map((n) => heads.indexOf(n)).find((i) => i >= 0) ?? -1;
  const nameAt = find(NAME), gramsAt = find(GRAMS), casAt = find(CAS);

  if (nameAt < 0 || gramsAt < 0) {
    const doc = parseFormulaText(raw);
    const list = matchBuyLines(doc.lines.map((l) => ({ name: l.name, grams: l.parts, cas: l.cas })), library);
    return { rows: list.rows, skipped: [...doc.skipped.map((s) => `${s}: could not be read`), ...list.skipped] };
  }

  const lines: BuyLine[] = [];
  const skipped: string[] = [];
  body.forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const name = (cells[nameAt] ?? "").trim();
    const amount = (cells[gramsAt] ?? "").trim();
    const grams = toGrams(amount);
    if (!name) skipped.push(`Line ${i + 2}: no material name`);
    else if (!grams) skipped.push(`${name}: "${amount}" is not an amount in grams`);
    else lines.push({ name, grams, cas: casAt < 0 ? null : cells[casAt] });
  });
  const list = matchBuyLines(lines, library);
  // Unmatched names first: they are the ones to act on.
  return { rows: list.rows, skipped: [...list.skipped, ...skipped] };
}
