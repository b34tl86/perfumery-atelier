import { FAMILIES, NOTES, TYPES } from "@/lib/format";

/**
 * Keyless reference lookup for a perfumery material, used when no AI provider
 * is reachable. PubChem supplies the chemistry (CAS, synonyms, odour,
 * appearance, solubility); Wikipedia supplies a readable summary.
 *
 * The shape matches the AI suggestion so the same review-and-accept UI works.
 */
export interface OnlineSuggestion {
  synonym: string | null;
  maker: string | null;
  cas: string | null;
  type: (typeof TYPES)[number] | null;
  family: (typeof FAMILIES)[number] | null;
  note: (typeof NOTES)[number] | null;
  origin: string | null;
  colour: string | null;
  solubility: string | null;
  description: string | null;
  descriptors: string[];
  usageNotes: string | null;
  safetyNotes: string | null;
  ifraLimit: number | null;
  tenacity: number | null;
  impact: number | null;
  confidence: "high" | "medium" | "low";
  notesForUser: string | null;
}

const PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";
const PUG_VIEW = "https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound";
const WIKI = "https://en.wikipedia.org";
const TIMEOUT_MS = 12_000;
const CAS = /^\d{2,7}-\d{2}-\d$/;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ponytail: shared by every lookup on this server, so two at once may both report a miss.
let nextSlot = 0;
let missed = 0;
let retryMs = 1000;

/** PubChem refuses more than five requests a second, so they leave 200 ms apart and a refusal is retried. */
async function getJson(url: string): Promise<unknown | null> {
  const pubchem = url.startsWith("https://pubchem.");
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(attempt * retryMs);
    if (pubchem) {
      const at = Math.max(Date.now(), nextSlot);
      nextSlot = at + 200;
      await sleep(at - Date.now());
    }
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json", "User-Agent": "perfumery-atelier/1.0" },
        cache: "no-store",
      });
      if (res.ok) return await res.json();
      if (res.status !== 503 && res.status !== 429) return null;
    } catch {
      break;
    }
  }
  if (pubchem) missed++;
  return null;
}

/** A CAS number is only trusted when its check digit is right. */
export function isValidCas(cas: string): boolean {
  if (!CAS.test(cas)) return false;
  const digits = cas.replace(/-/g, "");
  const check = Number(digits.at(-1));
  const body = digits.slice(0, -1).split("").reverse();
  const sum = body.reduce((acc, d, i) => acc + Number(d) * (i + 1), 0);
  return sum % 10 === check;
}

// ── PubChem ──────────────────────────────────────────────────────────────

async function pubchemCid(name: string): Promise<number | null> {
  const j = (await getJson(`${PUG}/compound/name/${encodeURIComponent(name)}/cids/JSON`)) as {
    IdentifierList?: { CID?: number[] };
  } | null;
  return j?.IdentifierList?.CID?.[0] ?? null;
}

async function pubchemSynonyms(cid: number): Promise<string[]> {
  const j = (await getJson(`${PUG}/compound/cid/${cid}/synonyms/JSON`)) as {
    InformationList?: { Information?: { Synonym?: string[] }[] };
  } | null;
  return j?.InformationList?.Information?.[0]?.Synonym ?? [];
}

/**
 * Naturals (essential oils, absolutes) are mixtures with no compound record,
 * but depositors list them as substances. The CAS most of them agree on wins.
 */
async function substanceCas(name: string): Promise<string | null> {
  const j = (await getJson(`${PUG}/substance/name/${encodeURIComponent(name)}/synonyms/JSON`)) as {
    InformationList?: { Information?: { Synonym?: string[] }[] };
  } | null;
  const counts = new Map<string, number>();
  for (const info of j?.InformationList?.Information ?? []) {
    for (const s of new Set(info.Synonym ?? [])) {
      if (isValidCas(s)) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
  }
  let best: string | null = null;
  let top = 0;
  for (const [cas, n] of counts) {
    if (n > top) [best, top] = [cas, n];
  }
  return best;
}

/** The CAS number PubChem has for a name, if it knows the name at all. */
export async function casByName(name: string): Promise<string | null> {
  const cid = await pubchemCid(name);
  return cid ? ((await pubchemSynonyms(cid)).find(isValidCas) ?? null) : substanceCas(name);
}

async function pubchemDescription(cid: number): Promise<string | null> {
  const j = (await getJson(`${PUG}/compound/cid/${cid}/description/JSON`)) as {
    InformationList?: { Information?: { Description?: string }[] };
  } | null;
  return j?.InformationList?.Information?.find((i) => i.Description)?.Description ?? null;
}

interface ViewNode {
  Section?: ViewNode[];
  Information?: { Value?: { StringWithMarkup?: { String?: string }[] } }[];
}

/** Every string under one PUG-View heading, e.g. "Odor" or "Solubility". */
async function pubchemHeading(cid: number, heading: string): Promise<string[]> {
  const j = (await getJson(`${PUG_VIEW}/${cid}/JSON?heading=${encodeURIComponent(heading)}`)) as {
    Record?: ViewNode;
  } | null;
  const out: string[] = [];
  const walk = (n?: ViewNode) => {
    if (!n) return;
    for (const info of n.Information ?? []) {
      for (const s of info.Value?.StringWithMarkup ?? []) if (s.String) out.push(s.String.trim());
    }
    n.Section?.forEach(walk);
  };
  walk(j?.Record);
  return [...new Set(out)];
}

// ── Wikipedia ────────────────────────────────────────────────────────────

/** Wikipedia answers an unknown name with the nearest spelling, which is about something else. */
function isAbout(name: string, title: string): boolean {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return plain(title.replace(/\s*\([^)]*\)$/, "")) === plain(name);
}

async function wikipediaSummary(name: string): Promise<{ title: string; extract: string } | null> {
  const search = (await getJson(
    `${WIKI}/w/api.php?action=opensearch&limit=1&format=json&search=${encodeURIComponent(name)}`,
  )) as [string, string[]] | null;
  const title = search?.[1]?.[0];
  if (!title || !isAbout(name, title)) return null;
  const page = (await getJson(`${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(title)}`)) as {
    type?: string;
    extract?: string;
  } | null;
  if (!page?.extract || page.type === "disambiguation") return null;
  return { title, extract: page.extract };
}

// ── Interpretation ───────────────────────────────────────────────────────

/** Odour words a perfumer would write on a blotter, each tied to a family. */
const ODOUR_WORDS: Record<string, (typeof FAMILIES)[number]> = {
  citrus: "citrus", lemon: "citrus", orange: "citrus", bergamot: "citrus", lime: "citrus",
  grapefruit: "citrus", mandarin: "citrus",
  floral: "floral", flowery: "floral", rose: "floral", rosy: "floral", jasmine: "floral",
  lily: "floral", muguet: "floral", violet: "floral", lavender: "floral", orris: "floral",
  green: "green", grassy: "green", leafy: "green", cucumber: "green",
  herbal: "herbal", herbaceous: "herbal", minty: "herbal", mint: "herbal", camphoraceous: "herbal",
  camphor: "herbal", medicinal: "herbal",
  spicy: "spicy", clove: "spicy", cinnamon: "spicy", peppery: "spicy", pepper: "spicy",
  woody: "woody", wood: "woody", cedar: "woody", sandalwood: "woody", vetiver: "woody",
  resinous: "resinous", resin: "resinous", incense: "resinous", piney: "resinous", pine: "resinous",
  balsamic: "balsamic", balsam: "balsamic",
  amber: "amber", ambery: "amber",
  musky: "musk", musk: "musk", powdery: "musk",
  animalic: "animalic", fecal: "animalic", civet: "animalic",
  sweet: "gourmand", vanilla: "gourmand", caramel: "gourmand", chocolate: "gourmand",
  coumarinic: "gourmand", honey: "gourmand", almond: "gourmand",
  aldehydic: "aldehydic", waxy: "aldehydic", soapy: "aldehydic", metallic: "aldehydic",
  marine: "marine", ozonic: "marine", aquatic: "marine", watery: "marine",
  earthy: "earthy", mossy: "earthy", mushroom: "earthy", rooty: "earthy",
  fruity: "fruity", apple: "fruity", pear: "fruity", peach: "fruity", berry: "fruity",
  pineapple: "fruity", banana: "fruity", coconut: "fruity",
  leather: "leather", leathery: "leather", smoky: "leather", phenolic: "leather",
  tobacco: "tobacco", hay: "tobacco",
  fresh: "citrus", fatty: "aldehydic",
};

/** Families whose materials mostly sit at the top or the base of a pyramid. */
const NOTE_BY_FAMILY: Partial<Record<(typeof FAMILIES)[number], (typeof NOTES)[number]>> = {
  citrus: "top", aldehydic: "top", herbal: "top", marine: "top",
  floral: "heart", spicy: "heart", green: "heart", fruity: "heart",
  woody: "base", resinous: "base", balsamic: "base", amber: "base", musk: "base",
  animalic: "base", gourmand: "base", leather: "base", tobacco: "base", earthy: "base",
};

export function descriptorsFrom(texts: string[]): string[] {
  const found: string[] = [];
  for (const t of texts) {
    for (const word of t.toLowerCase().match(/[a-z]+/g) ?? []) {
      if (word in ODOUR_WORDS && !found.includes(word)) found.push(word);
    }
  }
  return found.slice(0, 8);
}

export function familyFrom(descriptors: string[]): (typeof FAMILIES)[number] | null {
  const tally = new Map<(typeof FAMILIES)[number], number>();
  for (const d of descriptors) {
    const f = ODOUR_WORDS[d];
    // "fresh" and "sweet" describe almost everything, so they only break ties.
    const weight = d === "fresh" || d === "sweet" ? 0.5 : 1;
    if (f) tally.set(f, (tally.get(f) ?? 0) + weight);
  }
  let best: (typeof FAMILIES)[number] | null = null;
  let top = 0;
  for (const [f, n] of tally) if (n > top) [best, top] = [f, n];
  return best;
}

export function typeFrom(name: string, isCompound: boolean): (typeof TYPES)[number] | null {
  const n = name.toLowerCase();
  if (/\bco2\b/.test(n)) return "co2-extract";
  if (/\babsolute\b|\babs\.?\b/.test(n)) return "absolute";
  if (/\bresinoid\b/.test(n)) return "resinoid";
  if (/\btincture\b/.test(n)) return "tincture";
  if (/^(ethyl |perfumer'?s |denatured )?alcohol\b|\b(ethanol|dipropylene glycol|dpg|ipm|isopropyl myristate|triethyl citrate)\b/.test(n))
    return "solvent";
  if (/\b(essential )?oil\b|\bconcrete\b/.test(n)) return "essential-oil";
  return isCompound ? "aroma-chemical" : null;
}

/** The first trade-style alias: not the name itself, not a CAS, not IUPAC. */
function pickSynonym(name: string, synonyms: string[]): string | null {
  const self = name.trim().toLowerCase();
  return (
    synonyms.find((s) => {
      const l = s.toLowerCase();
      return l !== self && !CAS.test(s) && !/[\d,()[\]]/.test(s) && s.length <= 40 && !/^[A-Z0-9-]+$/.test(s);
    }) ?? null
  );
}

function firstSentences(text: string, n: number): string {
  const parts = text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+/g) ?? [text];
  return parts.slice(0, n).join("").trim();
}

/** Solubility in perfumery terms: what it dissolves in, not mg/L in water. */
function pickSolubility(lines: string[]): string | null {
  return (
    lines.find((l) => /alcohol|ethanol|oils?\b|soluble in/i.test(l) && l.length < 200) ??
    lines.find((l) => l.length < 120) ??
    null
  );
}

export async function lookupOnline(name: string, retryAfterMs = 1000): Promise<OnlineSuggestion | null> {
  const subject = name.trim();
  if (!subject) return null;
  retryMs = retryAfterMs;
  const missedBefore = missed;

  const [cid, wiki] = await Promise.all([pubchemCid(subject), wikipediaSummary(subject)]);

  let cas: string | null = null;
  let synonym: string | null = null;
  let colour: string | null = null;
  let solubility: string | null = null;
  let chemDescription: string | null = null;
  let odourLines: string[] = [];
  let safetyLines: string[] = [];

  if (cid) {
    const [syns, odour, form, sol, desc, ghs] = await Promise.all([
      pubchemSynonyms(cid),
      pubchemHeading(cid, "Odor"),
      pubchemHeading(cid, "Color/Form"),
      pubchemHeading(cid, "Solubility"),
      pubchemDescription(cid),
      pubchemHeading(cid, "GHS Classification"),
    ]);
    cas = syns.find(isValidCas) ?? null;
    synonym = pickSynonym(subject, syns);
    odourLines = odour;
    colour = form.find((l) => l.length < 100) ?? null;
    solubility = pickSolubility(sol);
    chemDescription = desc;
    const seen = new Set<string>();
    safetyLines = ghs
      .filter((l) => {
        const code = l.match(/^(H3\d\d)/)?.[1];
        if (!code || seen.has(code)) return false;
        seen.add(code);
        return true;
      })
      .slice(0, 4);
  } else {
    cas = await substanceCas(subject);
  }

  if (!cid && !cas && !wiki) return null;

  // PubChem's odour lines are the better source; prose only fills in when they are thin.
  let descriptors = descriptorsFrom(odourLines);
  if (descriptors.length < 2) descriptors = descriptorsFrom([...odourLines, wiki?.extract ?? ""]);
  const family = familyFrom(descriptors);
  const odour = odourLines.find((l) => l.length < 160);
  const summary = wiki ? firstSentences(wiki.extract, 2) : chemDescription ? firstSentences(chemDescription, 2) : null;
  const description = [summary, odour ? `Odour: ${odour.replace(/\.?$/, ".")}` : null]
    .filter(Boolean)
    .join(" ") || null;

  const sources = [cid ? `PubChem CID ${cid}` : cas ? "PubChem substances" : null, wiki ? `Wikipedia “${wiki.title}”` : null]
    .filter(Boolean)
    .join(" and ");

  return {
    synonym,
    maker: null,
    cas,
    type: typeFrom(subject, Boolean(cid)),
    family,
    note: family ? (NOTE_BY_FAMILY[family] ?? null) : null,
    origin: null,
    colour,
    solubility,
    description,
    descriptors,
    usageNotes: null,
    safetyNotes: safetyLines.length
      ? `GHS hazards notified to PubChem (neat material, not IFRA): ${safetyLines.join("; ")}`
      : null,
    ifraLimit: null,
    tenacity: null,
    impact: null,
    confidence: cid && cas ? "medium" : "low",
    notesForUser:
      `Looked up online from ${sources}, not by AI. Family and note are guessed from odour words — check them. ` +
      "IFRA limits, tenacity and impact are not available from these sources." +
      (missed > missedBefore ? " PubChem was busy, so some details may be missing. Search again later." : ""),
  };
}
