import type { EnrichResult } from "@/app/actions/enrich";
import { isValidCas } from "./onlineLookup";
import { mergeSuggestions } from "./shopInfo";
import { DEFAULT_LOOKUP, type LookupSettings, type SourceKey } from "./lookupSettings";

export interface Wanted {
  name: string;
  synonym: string;
  cas: string;
  link: string;
}

/** Asks one source. Null when it has nothing to go on, such as no link to a shop. */
export type Reader = (material: Wanted) => Promise<EnrichResult | null>;

const join = (first: EnrichResult, next: EnrichResult): EnrichResult => ({
  ...first,
  suggestion: mergeSuggestions(first.suggestion!, next.suggestion!),
  model: `${first.model} and ${next.model}`,
  sources: [...(first.sources ?? []), ...(next.sources ?? [])],
});

/**
 * Asks the sources in the owner's order. The first sure answer wins and later
 * ones fill what it left blank. PubChem is only asked when nothing was found,
 * unless it is set to fill blanks or stands first; AI only ever when nothing
 * was found, whatever its place, because it has a daily limit.
 */
export async function runLookup(set: LookupSettings, material: Wanted, readers: Record<SourceKey, Reader>): Promise<EnrichResult> {
  const on = set.order.filter((s) => s.on).map((s) => s.key);
  const asked = on.length ? on : DEFAULT_LOOKUP.order.filter((s) => s.on).map((s) => s.key);
  let sure: EnrichResult | null = null;
  let doubtful: EnrichResult | null = null;
  const missed: string[] = [];
  let shopNote = "";

  for (const key of [...asked.filter((k) => k !== "ai"), ...asked.filter((k) => k === "ai")]) {
    if (key === "ai" && (sure || doubtful)) continue;
    if (key === "pubchem" && (doubtful || sure) && !(sure && set.pubchemFills)) continue;
    // A CAS number from a sure page helps the next source find the same material.
    const known: string = isValidCas(material.cas.trim()) ? material.cas.trim() : (sure?.suggestion?.cas ?? "");
    const res = await readers[key]({ ...material, cas: known });
    if (!res) continue;
    if (key === "ai" && res.readLink) shopNote = "";
    if (!res.ok || !res.suggestion) {
      if (res.error) missed.push(res.error);
      if (key === "shop") shopNote = res.error ?? "";
    } else if (res.suggestion.confidence === "low") {
      doubtful ??= res;
      if (key === "shop") shopNote = res.suggestion.notesForUser ?? "";
    } else sure = sure ? join(sure, res) : res;
  }

  const best = sure ?? doubtful;
  if (!best) return { ok: false, error: missed.join(" ") || "None of the sources in your lookup order could be asked. Add a supplier link, or switch on another source in Settings." };
  const notes = [...new Set([shopNote, best.suggestion!.notesForUser].filter(Boolean))].join(" ");
  return { ...best, suggestion: { ...best.suggestion!, notesForUser: notes || null } };
}
