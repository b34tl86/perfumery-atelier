/**
 * Regulatory and physicochemical properties of a material that have no column
 * of their own.
 *
 * They ride in the material's `tags` array as `spec:key=value` entries, so the
 * database schema and the save action stay exactly as they were. Everything
 * that reads or writes them goes through this module: the rest of the app sees
 * a typed `MaterialSpec` and a list of the user's own tags, never the encoding.
 * Moving these to real columns later means changing only `readSpec` and
 * `writeTags`.
 */

export const PHYSICAL_FORMS = ["liquid", "viscous-liquid", "crystals", "powder", "solid", "paste"] as const;
export type PhysicalForm = (typeof PHYSICAL_FORMS)[number];

/** How IFRA treats the material, independent of the numeric limit. */
export const IFRA_STATUSES = ["unrestricted", "restricted", "specification", "prohibited"] as const;
export type IfraStatus = (typeof IFRA_STATUSES)[number];

export const IFRA_STATUS_HELP: Record<IfraStatus, string> = {
  unrestricted: "No IFRA Standard applies.",
  restricted: "Capped at a percentage of the finished product.",
  specification: "Allowed only when it meets a purity or composition criterion.",
  prohibited: "Must not be used as a fragrance ingredient.",
};

export interface MaterialSpec {
  /** FEMA GRAS number, digits only. */
  fema: string | null;
  subFamily: string | null;
  ifraStatus: IfraStatus | null;
  /** Your own ceiling for leave-on skin products, percent of finished product. */
  skinLimit: number | null;
  /** Keys from EU_ALLERGENS this material contains or is. */
  allergens: string[];
  sdsUrl: string | null;
  form: PhysicalForm | null;
  /** Specific gravity at 20–25 °C, relative to water. */
  sg: number | null;
  /** Refractive index, nD20. */
  ri: number | null;
  /** Closed-cup flash point, °C. */
  flashC: number | null;
}

export const EMPTY_SPEC: MaterialSpec = {
  fema: null,
  subFamily: null,
  ifraStatus: null,
  skinLimit: null,
  allergens: [],
  sdsUrl: null,
  form: null,
  sg: null,
  ri: null,
  flashC: null,
};

const PREFIX = "spec:";

const isSpecTag = (t: string) => t.startsWith(PREFIX);

/** The tags a person typed, without the encoded properties. */
export const userTags = (tags: readonly string[]) => tags.filter((t) => !isSpecTag(t));

const oneOf = <T extends string>(allowed: readonly T[], v: string): T | null =>
  (allowed as readonly string[]).includes(v) ? (v as T) : null;

const finite = (v: string): number | null => {
  const n = Number(v);
  return v !== "" && Number.isFinite(n) ? n : null;
};

export function readSpec(tags: readonly string[]): MaterialSpec {
  const spec: MaterialSpec = { ...EMPTY_SPEC, allergens: [] };
  for (const tag of tags) {
    if (!isSpecTag(tag)) continue;
    const eq = tag.indexOf("=");
    if (eq < 0) continue;
    const key = tag.slice(PREFIX.length, eq);
    let value: string;
    try {
      value = decodeURIComponent(tag.slice(eq + 1));
    } catch {
      continue;
    }
    switch (key) {
      case "fema":
        spec.fema = value || null;
        break;
      case "subFamily":
        spec.subFamily = value || null;
        break;
      case "ifraStatus":
        spec.ifraStatus = oneOf(IFRA_STATUSES, value);
        break;
      case "skinLimit":
        spec.skinLimit = finite(value);
        break;
      case "allergens":
        spec.allergens = value.split("|").filter((k) => ALLERGEN_KEYS.has(k));
        break;
      case "sdsUrl":
        spec.sdsUrl = value || null;
        break;
      case "form":
        spec.form = oneOf(PHYSICAL_FORMS, value);
        break;
      case "sg":
        spec.sg = finite(value);
        break;
      case "ri":
        spec.ri = finite(value);
        break;
      case "flashC":
        spec.flashC = finite(value);
        break;
    }
  }
  return spec;
}

/**
 * The full `tags` array to store: the user's tags followed by one entry per
 * recorded property. Values are URI-encoded because the save action splits the
 * field on commas.
 */
export function writeTags(tags: readonly string[], spec: MaterialSpec): string[] {
  const out = userTags(tags);
  const put = (key: string, value: string | number | null) => {
    if (value === null || value === "") return;
    out.push(`${PREFIX}${key}=${encodeURIComponent(String(value))}`);
  };
  put("fema", spec.fema);
  put("subFamily", spec.subFamily);
  put("ifraStatus", spec.ifraStatus);
  put("skinLimit", spec.skinLimit);
  put("allergens", spec.allergens.length ? spec.allergens.join("|") : null);
  put("sdsUrl", spec.sdsUrl);
  put("form", spec.form);
  put("sg", spec.sg);
  put("ri", spec.ri);
  put("flashC", spec.flashC);
  return out;
}

/**
 * The 26 fragrance allergens that EU Regulation 1223/2009 (Annex III) requires
 * on a cosmetic label above 0.001% leave-on or 0.01% rinse-off. Two of them,
 * HICC and butylphenyl methylpropional, have since been banned outright; they
 * stay on the list because old stock and old formulas still contain them.
 */
export interface Allergen {
  key: string;
  /** INCI name, as it must appear on the label. */
  name: string;
  cas: string;
  banned?: boolean;
}

export const EU_ALLERGENS: readonly Allergen[] = [
  { key: "amyl-cinnamal", name: "Amyl cinnamal", cas: "122-40-7" },
  { key: "amylcinnamyl-alcohol", name: "Amylcinnamyl alcohol", cas: "101-85-9" },
  { key: "anise-alcohol", name: "Anise alcohol", cas: "105-13-5" },
  { key: "benzyl-alcohol", name: "Benzyl alcohol", cas: "100-51-6" },
  { key: "benzyl-benzoate", name: "Benzyl benzoate", cas: "120-51-4" },
  { key: "benzyl-cinnamate", name: "Benzyl cinnamate", cas: "103-41-3" },
  { key: "benzyl-salicylate", name: "Benzyl salicylate", cas: "118-58-1" },
  { key: "cinnamal", name: "Cinnamal", cas: "104-55-2" },
  { key: "cinnamyl-alcohol", name: "Cinnamyl alcohol", cas: "104-54-1" },
  { key: "citral", name: "Citral", cas: "5392-40-5" },
  { key: "citronellol", name: "Citronellol", cas: "106-22-9" },
  { key: "coumarin", name: "Coumarin", cas: "91-64-5" },
  { key: "eugenol", name: "Eugenol", cas: "97-53-0" },
  { key: "farnesol", name: "Farnesol", cas: "4602-84-0" },
  { key: "geraniol", name: "Geraniol", cas: "106-24-1" },
  { key: "hexyl-cinnamal", name: "Hexyl cinnamal", cas: "101-86-0" },
  { key: "hydroxycitronellal", name: "Hydroxycitronellal", cas: "107-75-5" },
  { key: "hicc", name: "HICC (Lyral)", cas: "31906-04-4", banned: true },
  { key: "isoeugenol", name: "Isoeugenol", cas: "97-54-1" },
  { key: "lilial", name: "Butylphenyl methylpropional (Lilial)", cas: "80-54-6", banned: true },
  { key: "limonene", name: "Limonene", cas: "5989-27-5" },
  { key: "linalool", name: "Linalool", cas: "78-70-6" },
  { key: "methyl-2-octynoate", name: "Methyl 2-octynoate", cas: "111-12-6" },
  { key: "alpha-isomethyl-ionone", name: "Alpha-isomethyl ionone", cas: "127-51-5" },
  { key: "oakmoss", name: "Evernia prunastri (oakmoss) extract", cas: "90028-68-5" },
  { key: "treemoss", name: "Evernia furfuracea (treemoss) extract", cas: "90028-67-4" },
];

const ALLERGEN_KEYS = new Set(EU_ALLERGENS.map((a) => a.key));

/** The allergen a CAS number identifies, when the material is one itself. */
export const allergenForCas = (cas: string | null | undefined) =>
  EU_ALLERGENS.find((a) => a.cas === cas?.trim()) ?? null;

/** Common sub-families, offered as suggestions. The field stays free text. */
export const SUB_FAMILIES: Record<string, readonly string[]> = {
  citrus: ["bergamot", "lemon", "orange", "grapefruit", "mandarin", "petitgrain"],
  floral: ["rose", "jasmine", "muguet", "white floral", "violet", "orange blossom", "powdery floral"],
  green: ["leafy", "galbanum", "cut grass", "watery green"],
  herbal: ["aromatic", "lavender", "minty", "camphoraceous"],
  spicy: ["warm spice", "cold spice", "pepper", "clove"],
  woody: ["cedar", "sandalwood", "vetiver", "patchouli", "dry amber wood", "oud"],
  resinous: ["incense", "pine", "myrrh", "labdanum"],
  balsamic: ["benzoin", "tolu", "vanillic"],
  amber: ["ambergris", "labdanum amber", "woody amber"],
  musk: ["macrocyclic", "polycyclic", "nitro", "alicyclic"],
  animalic: ["civet", "castoreum", "indolic", "leathery"],
  gourmand: ["vanilla", "caramel", "chocolate", "nutty", "lactonic"],
  aldehydic: ["fatty", "waxy", "soapy", "metallic"],
  marine: ["ozonic", "aquatic", "salty"],
  earthy: ["mossy", "rooty", "mushroom", "mineral"],
  fruity: ["red fruit", "tropical", "orchard", "lactonic peach", "blackcurrant"],
  leather: ["smoky", "suede", "birch tar"],
  tobacco: ["hay", "honeyed", "dried fruit"],
};
