import { FAMILIES } from "./format";
import { decodeEntities, formFrom } from "./goodScents";
import { Suggested, type SuggestedMaterial } from "./materialLookup";
import { sameName } from "./materialLists";
import { allergenForCas } from "./materialSpec";
import { descriptorsFrom, familyFrom, isValidCas, typeFrom } from "./onlineLookup";
import { namesAgree } from "./shopPhoto";

/** The page as lines of text, from its main part on. */
const linesOf = (html: string) =>
  decodeEntities(
    html
      .slice(Math.max(0, html.search(/<main\b/i)))
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|svg|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<\/?(?:p|div|li|h\d|tr|td|th|dt|dd|summary)\b[^>]*>|<\/(?:span|button)\s*>|<br[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && l !== "-->");

/** Odour words a text claims, leaving out what it says the material is without. */
const odourIn = (texts: string[]) => descriptorsFrom(texts.map((t) => t.replace(/\b(?:without|minimi[sz]ing|avoid\w*|rather than|none of|less)\b[^,.;]*/gi, " ")));

/** Vendors that are the shop or a stand-in, not who made it. */
const NOT_A_MAKER = /^$|my store|bulkaroma|fraterworks|aromology|manufacturer|supplier|generic|unknown|various|import/i;

type Mine = { name: string; synonym: string; cas: string };

/** A maker already in the owner's list, named as the brand or as "by Symrise" at the start of a text. A brand that is not in the list may only be a distributor. */
function knownMaker(makers: readonly string[], brand: string, text: string): string | null {
  const real = makers.filter((m) => !NOT_A_MAKER.test(m));
  const start = ` ${text.slice(0, 80).toLowerCase()} `;
  return real.find((m) => sameName(m, brand)) ?? real.find((m) => new RegExp(`\\bby ${m.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(start)) ?? null;
}

/** The official ingredient name as a synonym, when it says more than the name does. */
function fromInci(inci: string | null, name: string): string | null {
  const text = (inci ?? "").replace(/^100 ?% /, "").trim();
  if (!/\p{L}{3}/u.test(text) || text.length > 60 || sameName(text, name) || /^(?:n\/?a|none|tba|mixture|parfum|fragrance)$/i.test(text)) return null;
  return text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (_, gap: string, c: string) => gap + c.toUpperCase()) : text;
}

/** A name from a shop's list a perfumer would recognise: not the material's own, nor a chemical formula. */
const usefulName = (names: string[], own: string) =>
  names.map((s) => s.replace(/(?:\s*(?:100 ?%|:))+$/, "").trim()).find((s) => s.length > 2 && s.length <= 40 && !/[()[\]]|\d,\d|\d-[a-z]|^[\d\s-]+$|^(?:n\/a|none|nil|tba|unknown|not (?:available|applicable))$/i.test(s) && !sameName(s, own)) ?? null;

/** Whether the page is for this material, and what to say when that is in doubt. */
function judge(shop: string, title: string, cas: string | null, others: string[], material: Mine): Pick<SuggestedMaterial, "confidence" | "notesForUser"> {
  const mine = material.cas.trim();
  if (isValidCas(mine) && cas && mine !== cas)
    return { confidence: "low", notesForUser: `${shop}'s page “${title}” gives CAS ${cas}, but this material has ${mine}. Check it is the same material before you use these.` };
  if (!namesAgree(`${material.name} ${material.synonym}`, `${title} ${others.join(" ")}`))
    return { confidence: "low", notesForUser: `${shop}'s page is called “${title}”. Check it is the same material before you use these.` };
  return { confidence: "high", notesForUser: null };
}

/**
 * What a PerfumersWorld or Perfumer's Apprentice page says about a material.
 * Their pages are only text, so the labels are found in it. PerfumersWorld's
 * temperatures mix °C and °F, so none are read.
 */
export function readShopPage(shop: string, html: string, material: Mine, makers: readonly string[] = []): SuggestedMaterial {
  const heading = decodeEntities((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "").replace(/<[^>]+>/g, " ")).replace(/[*\s]+/g, " ").trim();
  if (!heading) throw new Error("The page has no product on it.");
  const lines = linesOf(html);
  /** What follows a label, on its line or on the one under it. */
  const after = (label: RegExp) => {
    for (const [k, line] of lines.entries()) {
      const found = line.match(label);
      if (found?.index !== 0) continue;
      const rest = line.slice(found[0].length).replace(/^[\s:=>.]+/, "").trim();
      const value = rest || lines[k + 1] || "";
      if (value && !/^(?:tba|n\/?a|none|0+(?:\.0+)?)$/i.test(value)) return value;
    }
    return null;
  };
  // "Terrasol FCC (Bedoukian)": who made it, when the owner's list knows the name.
  const bracket = heading.match(/\(([^()]+)\)$/)?.[1] ?? "";
  const title = heading.replace(/\s*\([^()]*\)$/, "") || heading;
  const cas = after(/^CAS(?: No\.?| number)?(?= ?[#:\d.]| *$) ?#?/i)?.match(/\d{2,7}-\d\d-\d/g)?.find(isValidCas) ?? null;
  const names = (after(/^Synonn?yms(?: & Uses)?(?= ?:|$)/i) ?? "").split(/ : |[,;]\s*/).filter((s) => !s.startsWith("$"));
  const odour = after(/^Odou?r(?: Description)?(?= ?(?::|=>)|$)/i);
  const botanical = after(/^Botanical Name(?= ?:|$)/i);
  const appearance = after(/^Physical State$|^Appearance(?= ?:)/i);
  const stated = after(/^Manufacturer(?= ?:|$)/i);
  const allergen = allergenForCas(cas);
  return Suggested.parse({
    synonym: usefulName(names, material.name) ?? fromInci(after(/^INCI(?: Name)?(?= ?:|$)/i), material.name),
    maker: stated && stated.length <= 40 && !NOT_A_MAKER.test(stated) ? stated : knownMaker(makers, bracket, ""),
    cas,
    fema: after(/^FEMA(?= ?[#:\d]| *$) ?#?/i)?.match(/^\d{4}$/)?.[0] ?? null,
    type: typeFrom(title, false),
    family: familyFrom(descriptorsFrom([after(/^Fragrance Family(?= ?:|$)/i) ?? "", odour ?? ""])),
    origin: after(/^Country of Origin(?= ?:|$)/i)?.replace(/^gathering: ?/i, "") ?? null,
    colour: appearance,
    form: formFrom(appearance),
    description: [odour && odour.length > 20 ? odour : null, botanical && `Botanical source: ${botanical.replace(/\.$/, "")}.`].filter(Boolean).join(" ") || null,
    descriptors: odourIn([odour ?? ""]).slice(0, 10),
    allergens: allergen ? [allergen.key] : [],
    ...judge(shop, heading, cas, names, material),
  });
}

/**
 * What a shop's product page says about a material. The three shops label their
 * facts differently; each label is read wherever it appears. Nothing is guessed:
 * a fact the page does not state stays blank.
 */
export function readShopInfo(shop: string, html: string, product: unknown, material: Mine, makers: readonly string[] = []): SuggestedMaterial {
  const p = (product ?? {}) as { title?: unknown; vendor?: unknown; type?: unknown; tags?: unknown; description?: unknown };
  const title = String(p.title ?? "");
  const kind = String(p.type ?? "");
  const lines = linesOf(html);
  /** The value beside a label ("CAS: 80-56-8") or on the line under it. */
  const after = (...labels: string[]) => {
    for (const label of labels) {
      for (const [k, line] of lines.entries()) {
        const low = line.toLowerCase();
        if (low === label || low === `${label}:`) return lines[k + 1] ?? null;
        if (low.startsWith(`${label}:`)) return line.slice(label.length + 1).trim() || null;
      }
    }
    return null;
  };

  const casText = after("cas#", "cas", "cas number") ?? "";
  const cas = casText.match(/\d{2,7}-\d\d-\d/g)?.find(isValidCas) ?? null;
  const other = (after("synonyms", "other names") ?? "").split(/[,;]\s*/).map((s) => s.trim());
  const synonym = usefulName(other, material.name) ?? fromInci(after("inci name"), material.name);

  // The shop's own words, a sentence at a time: what it smells like, then how it is used.
  const sentences = linesOf(String(p.description ?? "").replace(/LEGAL DISCLAIMER[\s\S]*/i, ""))
    .filter((l) => l.length > 60 && !/^(?:cas#|appearance|other names|\*)/i.test(l))
    .flatMap((l) => l.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]?/g) ?? [])
    .map((s) => s.trim());
  const aboutUse = /\b(?:blends?|pairs?|use|used|usage|ideal|recommended|compositions?|accords?)\b/i;
  const smells = sentences.filter((s) => !aboutUse.test(s) && odourIn([s]).length >= 2).slice(0, 2).join(" ");
  const usage = sentences.filter((s) => /\b(?:blends?|pairs?|usage levels?|usually used|less than \d)\b/i.test(s)).slice(0, 2).join(" ");
  const median = lines.join(" ").match(/used at a median of ([\d.]+) ?% of the concentrate/i)?.[1];

  const profile = after("odour profile");
  const scent = after("scent profile") ?? "";
  const tags = shop === "Bulkaroma" && Array.isArray(p.tags) ? p.tags.map(String) : [];
  const listed = [...scent.split(","), ...tags].map((t) => t.trim().toLowerCase().replace(/^slightly /, "")).filter((t) => /^[a-z -]{3,20}$/.test(t));
  const botanical = after("botanical name");
  const plant = botanical && !/^ex\b/i.test(botanical) ? `Botanical source: ${botanical.replace(/\.$/, "")}.` : null;
  const description = [[profile, smells].find((t) => t && t.length > 20), plant].filter(Boolean).join(" ") || null;
  const descriptors = [...new Set([...listed, ...odourIn([profile ?? "", smells])])].slice(0, 10);

  const familyText = (after("odour family", "scent family") ?? "").toLowerCase();
  const noteText = (after("classification", "note") ?? "").toLowerCase();
  const hours = Number(after("longevity")?.match(/(\d+(?:\.\d+)?) hours/i)?.[1]) || null;
  const appearance = after("appearance");
  const vendor = String(p.vendor ?? "");

  const limitText = after("ifra 51") ?? "";
  const cat4 = limitText.match(/([\d.]+) ?% .*cat(?:egory|\.)? ?4/i)?.[1] ?? (after("cat 4") ?? "").match(/^([\d.]+) ?%/)?.[1];
  const limit = Number(cat4);
  const strength = Number(lines.join(" ").match(/\bStrength (\d+) (?:·|&middot;) Impact \d+/)?.[1]);
  const allergen = allergenForCas(cas);

  return Suggested.parse({
    synonym,
    maker: shop === "Bulkaroma" && !NOT_A_MAKER.test(vendor) ? vendor : knownMaker(makers, vendor, String(p.description ?? "").replace(/<[^>]+>/g, " ").trim()),
    cas,
    type: /aroma ?chem|aromatic chem/i.test(kind) ? "aroma-chemical" : (typeFrom(title, false) ?? (/essential oil/i.test(kind) ? "essential-oil" : null)),
    family: FAMILIES.find((f) => f === familyText) ?? familyFrom(descriptorsFrom([familyText])) ?? familyFrom(descriptors),
    note: noteText.match(/top|heart|base/)?.[0] ?? null,
    origin: after("origin"),
    colour: appearance,
    form: formFrom(appearance),
    description,
    descriptors,
    usageNotes: [after("uses") ?? usage, median && `Median ${median} % of the concentrate in the formulas ${shop} analysed.`].filter(Boolean).join(" ") || null,
    ifraLimit: limit > 0 && limit < 100 ? limit : null,
    tenacity: hours,
    impact: strength >= 1 && strength <= 10 ? strength : null,
    allergens: allergen ? [allergen.key] : [],
    ...judge(shop, title, cas, other, material),
  });
}

/** Two readings of the same material as one: the first wins, and the second fills what it left blank. */
export function mergeSuggestions(first: SuggestedMaterial, second: SuggestedMaterial): SuggestedMaterial {
  const blank = (v: unknown) => v == null || (Array.isArray(v) && v.length === 0);
  const merged = Object.fromEntries(Object.entries(first).map(([k, v]) => [k, blank(v) ? second[k as keyof SuggestedMaterial] : v])) as SuggestedMaterial;
  return {
    ...merged,
    descriptors: [...new Set([...first.descriptors, ...second.descriptors])].slice(0, 10),
    allergens: [...new Set([...first.allergens, ...second.allergens])],
    confidence: [first, second].some((s) => s.confidence === "low") ? "low" : first.confidence,
    notesForUser: [first.notesForUser, second.notesForUser].filter(Boolean).join(" ") || null,
  };
}
