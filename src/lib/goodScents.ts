import { FAMILIES } from "./format";
import { Suggested, type SuggestedMaterial } from "./materialLookup";
import { allergenForCas } from "./materialSpec";
import { descriptorsFrom, familyFrom, isValidCas, typeFrom } from "./onlineLookup";

export const GOOD_SCENTS = "https://www.thegoodscentscompany.com";

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code: string) => {
    if (code[0] === "#") {
      const number = code[1]?.toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isInteger(number) && number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[code.toLowerCase()] ?? entity;
  });
}

/** One table row as text, with its line breaks kept as "|". */
const plain = (html: string) =>
  decodeEntities(html.replace(/<br\s*\/?>/gi, " | ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** A bench name the way data sheets write it: "Lavender EO" is "lavender oil". */
const usualName = (name: string) =>
  name.toLowerCase()
    .replace(/\b(eo|essential oil)\b/g, "oil")
    .replace(/\babs\b\.?/g, "absolute")
    .replace(/\bphenyl ethyl\b/g, "phenethyl")
    .replace(/\bcrystals?\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
const words = (name: string): string[] => usualName(name).normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [];
const sameName = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

const STRENGTH: Record<string, number> = { low: 3, medium: 5, high: 8, "very high": 10 };

/** The physical form an appearance such as "colorless clear liquid" describes. */
export const formFrom = (appearance: string | null) =>
  !appearance ? null : /viscous/i.test(appearance) ? "viscous-liquid" : (["liquid", "crystals", "powder", "paste", "solid"].find((f) => appearance.toLowerCase().includes(f)) ?? null);

/** The facts on a material page. The site has two layouts; both keep one labelled fact to a table row. */
export function readGoodScents(html: string, name: string): SuggestedMaterial {
  const rows = html.split(/<\/(?:tr|h1|h2|div)\s*>/i).map(plain);
  const after = (label: string) => {
    const row = rows.find((r) => r.toLowerCase().startsWith(`${label.toLowerCase()}:`));
    return row?.slice(label.length + 1).replace(/^[\s|]+/, "").replace(/\s*\(est\)/g, "").trim() || null;
  };
  /** The middle of a published range such as "0.93200 to 0.94000 @ 25.00 °C." */
  const middle = (label: string) => {
    const m = after(label)?.match(/^([\d.]+)(?: to ([\d.]+))?/);
    return m ? Number(((Number(m[1]) + Number(m[2] ?? m[1])) / 2).toFixed(4)) : null;
  };
  /** The rows under a heading, up to the next heading. */
  const under = (heading: RegExp) => {
    const at = rows.findIndex((r) => heading.test(r));
    if (at < 0) return [];
    const rest = rows.slice(at + 1, at + 20);
    const end = rest.findIndex((r) => !r || r.includes(":"));
    return end < 0 ? rest : rest.slice(0, end);
  };

  const title = plain(html.match(/itemprop="name"[^>]*>([^<]*)/)?.[1] ?? "");
  const alias = plain(html.match(/class="headsynonym"[^>]*>([^<]*)/)?.[1] ?? "").replace(/\s*\([^)]*\)$/, "");
  const cas = after("CAS Number")?.match(/^\d+-\d\d-\d/)?.[0] ?? null;
  const appearance = after("Appearance");

  const odourType = after("Odor Type")?.toLowerCase() ?? null;
  const strength = after("Odor Strength")?.split(/[,|]/)[0].trim().toLowerCase() ?? null;
  const odour = after("Odor Description")?.replace(/^at [\d.]+ ?%[^.]*\.\s*/, "").split("|")[0].trim() ?? "";
  // One evaluator's list of single words; anything longer is prose, from which only known odour words are taken.
  const descriptors = /^[a-z\s-]+$/.test(odour) && !/\b(de|and|with|of)\b/.test(odour) ? [...new Set(odour.split(" "))].slice(0, 10) : descriptorsFrom([odour]);
  const family = FAMILIES.find((f) => f === odourType) ?? familyFrom([odourType ?? ""]) ?? familyFrom(descriptors);
  const hours = Number(after("Substantivity")?.match(/([\d.]+)\s*hour/i)?.[1]) || null;

  const solvents = under(/^Soluble in:$/i).map((r) => r.replace(/\s*\(est\)/g, ""));
  const usage = under(/^Recommendation for .* usage levels up to:$/i)[0]?.match(/^([\d.]+) ?% in the fragrance concentrate/i)?.[1];
  const smellAt = after("Odor Strength")?.match(/([\d.]+) ?% solution or less/)?.[1];
  const hazards = [...new Set(rows.join(" | ").match(/H3\d\d - [^|]+/g)?.map((h) => h.trim().replace("harmfulif", "harmful if")))].slice(0, 4);
  const allergen = allergenForCas(cas);

  return Suggested.parse({
    synonym: [title, alias].find((n) => n && n.length <= 60 && !sameName(n, name)) ?? null,
    cas,
    type: typeFrom(title, true),
    family,
    note: hours ? (hours <= 24 ? "top" : hours <= 120 ? "heart" : "base") : null,
    colour: appearance,
    form: formFrom(appearance),
    solubility: solvents.filter((s) => !/^water\b/i.test(s)).join("; ") || solvents[0] || null,
    description: descriptors.length
      ? `${odourType ? `${odourType[0].toUpperCase()}${odourType.slice(1)} odour` : "Odour"}${strength ? `, ${strength} strength` : ""}: ${descriptors.join(", ")}.${hours ? ` Lasts about ${hours} hours on a blotter.` : ""}`
      : null,
    descriptors,
    usageNotes:
      [usage && `Up to ${Number(usage)} % in the fragrance concentrate.`, smellAt && `Smell it in a ${Number(smellAt)} % solution or less.`].filter(Boolean).join(" ") || null,
    safetyNotes: hazards.length ? `GHS hazards (neat material, not IFRA): ${hazards.join("; ")}` : null,
    tenacity: hours,
    impact: STRENGTH[strength ?? ""] ?? null,
    fema: after("FEMA Number")?.match(/^\d{4}\b/)?.[0] ?? null,
    sg: middle("Specific Gravity"),
    ri: middle("Refractive Index"),
    flashC: Number(after("Flash Point")?.match(/\(\s*(-?[\d.]+) ?°C/)?.[1] ?? NaN),
    allergens: allergen ? [allergen.key] : [],
    confidence: "high",
    notesForUser: `Read from their page “${title}”. Impact is worked out from the odour strength, and the note from how long it lasts. It gives no IFRA limit: check that yourself.`,
  });
}

const casOrder = (cas: string) => Number(cas.replace(/-/g, ""));

/**
 * Finds a material's page the way a reader would: through the site's public
 * lists of CAS numbers. The site asks programs to keep out of its search, so
 * that is never called, and only the one matching page is read.
 */
export async function findOnGoodScents(
  { name, synonym, cas }: { name: string; synonym: string; cas: string },
  getPage: (path: string) => Promise<string>,
  casByName: (name: string) => Promise<string | null>,
): Promise<{ suggestion: SuggestedMaterial; path: string; title: string } | null> {
  const own = isValidCas(cas.trim()) ? cas.trim() : null;
  let wanted = own;
  if (!wanted) {
    const tries = [name.trim(), usualName(name), synonym.trim()];
    for (const n of tries.filter((n, i) => n && tries.findIndex((t) => t.toLowerCase() === n.toLowerCase()) === i)) {
      wanted = await casByName(n);
      if (wanted) break;
    }
  }
  if (!wanted) return null;

  // Every list links to the others by the range it covers, except itself.
  const first = await getPage("/allproc-1.html");
  const range = [...first.matchAll(/href="(\/allproc-\d+\.html)"[^>]*>\s*([\d-]+) to ([\d-]+)/g)].find(
    ([, , from, to]) => casOrder(from) <= casOrder(wanted) && casOrder(wanted) <= casOrder(to),
  );
  const list = range ? await getPage(range[1]) : first;

  const target = words(name);
  let best: { path: string; score: number } | null = null;
  for (const row of list.split(/<\/tr\s*>/i)) {
    const path = row.match(/\/data\/[a-z]+\d+\.html/)?.[0];
    if (!path || row.match(/<td>([\d-]+)<\/td>/)?.[1] !== wanted) continue;
    const listed = words(plain(row.match(/<\/td>([\s\S]*?)<\/a>/)?.[1] ?? ""));
    const shared = listed.filter((w) => target.includes(w)).length;
    const score = shared * 10 - (listed.length - shared);
    if (!best || score > best.score) best = { path, score };
  }
  if (!best) return null;

  const html = await getPage(best.path);
  const suggestion = readGoodScents(html, name);
  if (suggestion.cas !== wanted) return null;
  const title = plain(html.match(/itemprop="name"[^>]*>([^<]*)/)?.[1] ?? name);
  if (!own) {
    // Its title, its trade name, what suppliers call it, and its synonyms (split over two cells).
    const names = [
      ...[...html.matchAll(/(?:itemprop="name"|class="headsynonym")[^>]*>([^<]*)/g)].map((m) => plain(m[1]).replace(/\s*\([^)]*\)$/, "")),
      ...html.split(/<\/tr\s*>/i).filter((r) => r.includes('itemprop="alternateName"')).map(plain),
    ];
    const known = names.some((n) => [name, synonym].some((mine) => mine.trim() && sameName(n, mine)));
    suggestion.confidence = known ? "medium" : "low";
    if (!known) suggestion.notesForUser = `That page does not use the name “${name}”: check it is the same material before you use it. ${suggestion.notesForUser}`;
  }
  return { suggestion, path: best.path, title };
}
