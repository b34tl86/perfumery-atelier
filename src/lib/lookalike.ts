import { isValidCas } from "./onlineLookup";

type Material = { id: string; name: string; cas?: string | null; owned: boolean; stockG: number; archived?: boolean; deletedAt?: Date | null };

/** A name without spelling differences, purity or "essential oil". A dilution keeps its strength: it is another bottle. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b9\d([.,]\d+)?\s*%|\b(extra pure|pure|essential oil|eo|oil)\b/g, "")
    .replace(/[^\p{L}\p{N}%]/gu, "");

/**
 * Another entry on the shelf that may be this same material: the same name
 * written another way, or the same CAS number. Only ever a question to the
 * user, because relatives can share a CAS.
 */
export function lookalike<T extends Material>(material: Material, all: T[]): { match: T; by: "name" | "cas" } | undefined {
  const name = plain(material.name);
  const cas = material.cas?.trim() ?? "";
  const sameName = (o: T) => name !== "" && plain(o.name) === name;
  const sameCas = (o: T) => isValidCas(cas) && o.cas?.trim() === cas;
  const match = all
    .filter((o) => o.id !== material.id && !o.deletedAt && !o.archived && o.owned && o.stockG > 0 && (sameName(o) || sameCas(o)))
    .sort((a, b) => Number(sameName(b)) - Number(sameName(a)) || b.stockG - a.stockG)[0];
  return match && { match, by: sameName(match) ? "name" : "cas" };
}

/** Grams left, with only as many decimals as it takes not to read as the level they are under. */
export function leftOf(stockG: number, levelG: number): string {
  const places = [1, 2, 3].find((d) => Number(stockG.toFixed(d)) < levelG);
  return String(places ? Number(stockG.toFixed(places)) : Math.floor(stockG * 1000) / 1000);
}
