/**
 * Seeds a starter palette: a compact but real perfumer's library covering
 * every note position and the main families, plus two accords and one
 * worked formula. Prices and IFRA figures are indicative starting points —
 * replace them with your own supplier data.
 *
 *   npm run db:seed
 */
import { getDb, uid } from "./index";
import { accords, formulas, ingredients, settings } from "./schema";

type Seed = {
  name: string;
  synonym?: string;
  cas?: string;
  type: string;
  family: string;
  note: string;
  impact: number;
  tenacity: number;
  dilution: number;
  ifraLimit?: number;
  supplier?: string;
  pricePerG: number;
  stockG: number;
  reorderG: number;
  descriptors: string[];
};

export const PALETTE: Seed[] = [
  // ---------------------------------------------------------------- top
  { name: "Bergamot FCF", synonym: "Bergamot, furocoumarin-free", cas: "8007-75-8", type: "essential-oil", family: "citrus", note: "top", impact: 6, tenacity: 2, dilution: 100, pricePerG: 0.21, stockG: 140, reorderG: 40, descriptors: ["fresh", "bright", "tea-like"] },
  { name: "Bergamot Calabria", synonym: "expressed, bergapten-containing", cas: "8007-75-8", type: "essential-oil", family: "citrus", note: "top", impact: 6, tenacity: 2, dilution: 100, ifraLimit: 0.4, pricePerG: 0.18, stockG: 120, reorderG: 40, descriptors: ["fresh", "bright", "rounder than FCF"] },
  { name: "Lemon Italy", cas: "8008-56-8", type: "essential-oil", family: "citrus", note: "top", impact: 6, tenacity: 1.5, dilution: 100, ifraLimit: 2, pricePerG: 0.095, stockG: 90, reorderG: 40, descriptors: ["zesty", "sparkling"] },
  { name: "Grapefruit", cas: "8016-20-4", type: "essential-oil", family: "citrus", note: "top", impact: 5, tenacity: 2, dilution: 100, pricePerG: 0.12, stockG: 25, reorderG: 40, descriptors: ["bitter", "juicy", "sulphury"] },
  { name: "Petitgrain Bigarade", cas: "8014-17-3", type: "essential-oil", family: "green", note: "top", impact: 7, tenacity: 4, dilution: 10, pricePerG: 0.13, stockG: 60, reorderG: 25, descriptors: ["green", "woody-floral", "cologne"] },
  { name: "Aldehyde C-11 undecylenic", cas: "112-45-8", type: "aroma-chemical", family: "aldehydic", note: "top", impact: 10, tenacity: 6, dilution: 1, pricePerG: 0.085, stockG: 30, reorderG: 15, descriptors: ["waxy", "soapy", "metallic"] },
  { name: "Pink Pepper CO2", cas: "68917-52-2", type: "co2-extract", family: "spicy", note: "top", impact: 7, tenacity: 4, dilution: 10, pricePerG: 0.34, stockG: 18, reorderG: 20, descriptors: ["rosy", "peppery", "dry"] },
  { name: "Lavender Population", cas: "8000-28-0", type: "essential-oil", family: "herbal", note: "top", impact: 7, tenacity: 6, dilution: 100, pricePerG: 0.22, stockG: 80, reorderG: 30, descriptors: ["camphoraceous", "floral", "herbal"] },
  { name: "Calone 1951", cas: "28940-11-6", type: "aroma-chemical", family: "marine", note: "top", impact: 10, tenacity: 12, dilution: 1, pricePerG: 0.26, stockG: 12, reorderG: 10, descriptors: ["melon", "ozonic", "sea air"] },

  // -------------------------------------------------------------- heart
  { name: "Rose Absolute Turkish", cas: "8007-01-0", type: "absolute", family: "floral", note: "heart", impact: 8, tenacity: 24, dilution: 10, pricePerG: 7.2, stockG: 6, reorderG: 5, descriptors: ["honeyed", "deep", "spicy rose"] },
  { name: "Jasmine Sambac Absolute", cas: "91770-14-8", type: "absolute", family: "floral", note: "heart", impact: 9, tenacity: 30, dilution: 10, pricePerG: 4.8, stockG: 8, reorderG: 5, descriptors: ["indolic", "narcotic", "green-floral"] },
  { name: "Geraniol", cas: "106-24-1", type: "aroma-chemical", family: "floral", note: "heart", impact: 7, tenacity: 18, dilution: 10, ifraLimit: 5.3, pricePerG: 0.045, stockG: 100, reorderG: 30, descriptors: ["rosy", "geranium", "sweet"] },
  { name: "Hedione", synonym: "Methyl dihydrojasmonate", cas: "24851-98-7", type: "aroma-chemical", family: "floral", note: "heart", impact: 4, tenacity: 24, dilution: 100, pricePerG: 0.06, stockG: 300, reorderG: 80, descriptors: ["transparent", "radiant", "jasmine"] },
  { name: "Orris Butter 8%", cas: "8002-73-1", type: "absolute", family: "floral", note: "heart", impact: 7, tenacity: 48, dilution: 10, pricePerG: 12, stockG: 3, reorderG: 4, descriptors: ["powdery", "rooty", "violet"] },
  { name: "Clary Sage", cas: "8016-63-5", type: "essential-oil", family: "herbal", note: "heart", impact: 7, tenacity: 12, dilution: 10, pricePerG: 0.28, stockG: 40, reorderG: 20, descriptors: ["ambery", "herbal", "tobacco"] },
  { name: "Cinnamon Leaf", cas: "8015-91-6", type: "essential-oil", family: "spicy", note: "heart", impact: 9, tenacity: 20, dilution: 1, ifraLimit: 0.05, pricePerG: 0.11, stockG: 25, reorderG: 15, descriptors: ["clove-like", "warm", "sharp"] },
  { name: "Violet Leaf Absolute", cas: "8024-08-6", type: "absolute", family: "green", note: "heart", impact: 9, tenacity: 24, dilution: 1, pricePerG: 3.8, stockG: 4, reorderG: 5, descriptors: ["cucumber", "metallic green", "earthy"] },

  // --------------------------------------------------------------- base
  { name: "Sandalwood Australian", cas: "8006-87-9", type: "essential-oil", family: "woody", note: "base", impact: 6, tenacity: 120, dilution: 10, pricePerG: 1.9, stockG: 22, reorderG: 15, descriptors: ["creamy", "milky", "soft wood"] },
  { name: "Vetiver Haiti", cas: "8016-96-4", type: "essential-oil", family: "earthy", note: "base", impact: 8, tenacity: 168, dilution: 10, pricePerG: 0.52, stockG: 45, reorderG: 20, descriptors: ["earthy", "smoky", "rooty"] },
  { name: "Cedarwood Virginia", cas: "8000-27-9", type: "essential-oil", family: "woody", note: "base", impact: 5, tenacity: 96, dilution: 10, pricePerG: 0.07, stockG: 150, reorderG: 40, descriptors: ["pencil shavings", "dry", "clean"] },
  { name: "Iso E Super", cas: "54464-57-2", type: "aroma-chemical", family: "woody", note: "base", impact: 3, tenacity: 120, dilution: 100, pricePerG: 0.055, stockG: 400, reorderG: 100, descriptors: ["velvety", "transparent wood", "ambery"] },
  { name: "Labdanum Absolute", cas: "8016-26-0", type: "absolute", family: "amber", note: "base", impact: 8, tenacity: 168, dilution: 10, pricePerG: 0.42, stockG: 30, reorderG: 15, descriptors: ["leathery", "sweet", "resinous"] },
  { name: "Benzoin Siam Resinoid", cas: "9000-72-0", type: "resinoid", family: "balsamic", note: "base", impact: 6, tenacity: 144, dilution: 10, pricePerG: 0.18, stockG: 55, reorderG: 25, descriptors: ["vanillic", "sweet", "balsamic"] },
  { name: "Oakmoss Absolute IFRA", cas: "9000-50-4", type: "absolute", family: "earthy", note: "base", impact: 9, tenacity: 168, dilution: 1, ifraLimit: 0.1, pricePerG: 0.9, stockG: 10, reorderG: 8, descriptors: ["inky", "forest floor", "green-bitter"] },
  { name: "Ambroxan", cas: "6790-58-5", type: "aroma-chemical", family: "amber", note: "base", impact: 7, tenacity: 200, dilution: 10, pricePerG: 0.48, stockG: 35, reorderG: 20, descriptors: ["mineral amber", "skin", "dry"] },
  { name: "Galaxolide 50 IPM", cas: "1222-05-5", type: "aroma-chemical", family: "musk", note: "base", impact: 4, tenacity: 240, dilution: 100, pricePerG: 0.04, stockG: 250, reorderG: 80, descriptors: ["clean musk", "sweet", "laundry"] },
  { name: "Habanolide", cas: "111879-80-2", type: "aroma-chemical", family: "musk", note: "base", impact: 5, tenacity: 220, dilution: 10, pricePerG: 0.32, stockG: 28, reorderG: 20, descriptors: ["metallic musk", "airy", "clean"] },
  { name: "Tonka Bean Absolute", cas: "8046-22-8", type: "absolute", family: "gourmand", note: "base", impact: 8, tenacity: 168, dilution: 10, ifraLimit: 3.5, pricePerG: 0.65, stockG: 14, reorderG: 10, descriptors: ["coumarin", "hay", "almond"] },
  { name: "Vanilla CO2 Bourbon", cas: "8024-06-4", type: "co2-extract", family: "gourmand", note: "base", impact: 7, tenacity: 200, dilution: 10, pricePerG: 3.2, stockG: 9, reorderG: 8, descriptors: ["boozy", "sweet", "dark"] },
  { name: "Castoreum Tincture 10%", cas: "8023-83-4", type: "tincture", family: "animalic", note: "base", impact: 9, tenacity: 168, dilution: 10, pricePerG: 0.88, stockG: 20, reorderG: 10, descriptors: ["leathery", "smoky", "animalic"] },
  { name: "Perfumer's Alcohol", type: "solvent", family: "woody", note: "base", impact: 1, tenacity: 0, dilution: 100, pricePerG: 0.012, stockG: 5000, reorderG: 1000, descriptors: ["neutral"] },
];

async function main() {
  const db = getDb();

  const existing = await db.select().from(ingredients);
  if (existing.length > 0) {
    console.log(
      `Database already holds ${existing.length} materials — seed skipped so nothing is overwritten.`,
    );
    return;
  }

  // Two indicative offers per material so the shopping list has somewhere to
  // order from. Replace these with your own accounts and pack sizes.
  const SUPPLIERS = ["Hermitage Oils", "Pell Wall", "Perfumer's Apprentice"];
  const rows = PALETTE.map((p, idx) => {
    const primary = SUPPLIERS[idx % SUPPLIERS.length];
    const secondary = SUPPLIERS[(idx + 1) % SUPPLIERS.length];
    const packFor = (price: number) => (price > 2 ? 5 : price > 0.5 ? 25 : 100);
    return {
      id: uid(),
      ...p,
      ifraLimit: p.ifraLimit ?? null,
      supplier: primary,
      suppliers: [
        {
          name: primary,
          pricePerG: p.pricePerG,
          packSizeG: packFor(p.pricePerG),
          leadTimeDays: 3,
          preferred: true,
        },
        {
          name: secondary,
          // A second source is rarely the same price.
          // A per-gram figure needs more places than a per-kilogram one did.
          pricePerG: Math.round(p.pricePerG * 1.12 * 10000) / 10000,
          packSizeG: packFor(p.pricePerG) * 2,
          leadTimeDays: 7,
        },
      ],
    };
  });
  await db.insert(ingredients).values(rows);
  const byName = new Map(rows.map((r) => [r.name, r.id]));
  const ref = (name: string) => {
    const id = byName.get(name);
    if (!id) throw new Error(`Seed palette has no material named "${name}"`);
    return id;
  };

  const fougereId = uid();
  const ambreId = uid();
  await db.insert(accords).values([
    {
      id: fougereId,
      name: "Fougère Base",
      family: "herbal",
      notes: "Classic lavender / coumarin / oakmoss triangle, dosed as one line.",
      components: [
        { kind: "ingredient", refId: ref("Lavender Population"), parts: 30 },
        { kind: "ingredient", refId: ref("Tonka Bean Absolute"), parts: 18 },
        { kind: "ingredient", refId: ref("Oakmoss Absolute IFRA"), parts: 6 },
        { kind: "ingredient", refId: ref("Geraniol"), parts: 8 },
        { kind: "ingredient", refId: ref("Cedarwood Virginia"), parts: 20 },
        { kind: "ingredient", refId: ref("Iso E Super"), parts: 18 },
      ],
    },
    {
      id: ambreId,
      name: "Amber Warmth",
      family: "amber",
      notes: "Labdanum / benzoin / vanilla, the usual soft amber scaffold.",
      components: [
        { kind: "ingredient", refId: ref("Labdanum Absolute"), parts: 35 },
        { kind: "ingredient", refId: ref("Benzoin Siam Resinoid"), parts: 30 },
        { kind: "ingredient", refId: ref("Vanilla CO2 Bourbon"), parts: 12 },
        { kind: "ingredient", refId: ref("Ambroxan"), parts: 15 },
        { kind: "ingredient", refId: ref("Galaxolide 50 IPM"), parts: 8 },
      ],
    },
  ]);

  await db.insert(formulas).values({
    id: uid(),
    name: "Fougère Study",
    code: "FG-01",
    version: 1,
    status: "trial",
    concentration: 18,
    brief:
      "A modern fougère: bright citrus head, lavender heart, mossy-ambery drydown. FCF bergamot carries the head so the expressed oil can stay inside its phototoxicity limit.",
    components: [
      { kind: "ingredient", refId: ref("Bergamot FCF"), parts: 16 },
      // Expressed bergamot is phototoxicity-restricted to 0.4% of the finished
      // product, which at 18% concentration caps it near 2 parts here.
      { kind: "ingredient", refId: ref("Bergamot Calabria"), parts: 2 },
      { kind: "ingredient", refId: ref("Lemon Italy"), parts: 6 },
      { kind: "ingredient", refId: ref("Petitgrain Bigarade"), parts: 8 },
      { kind: "accord", refId: fougereId, parts: 34 },
      { kind: "ingredient", refId: ref("Hedione"), parts: 14 },
      { kind: "ingredient", refId: ref("Clary Sage"), parts: 5 },
      { kind: "accord", refId: ambreId, parts: 10 },
      { kind: "ingredient", refId: ref("Vetiver Haiti"), parts: 5 },
    ],
  });

  await db
    .insert(settings)
    .values({ id: "settings", alcoholPricePerG: 0.012, macerationDays: 28 })
    .onConflictDoNothing();

  console.log(
    `Seeded ${rows.length} materials, 2 accords and 1 formula. Open /ingredients to review prices against your own suppliers.`,
  );
}

// Only run when executed directly; the palette is also imported by tooling.
if (process.argv[1] && /seed\.ts$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
