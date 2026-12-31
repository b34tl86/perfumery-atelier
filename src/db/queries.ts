import { parseSuppliers, setAddedSuppliers } from "@/lib/suppliers";
import { namesIn, parseLists, type Lists } from "@/lib/materialLists";
import "server-only";
import { cache } from "react";
import { asc, desc, eq, gte, sql, isNull, isNotNull, and, like, getTableColumns } from "drizzle-orm";
import type { AnyPgTable } from "drizzle-orm/pg-core";
import { getDb } from "./index";
import { lastUsedSql } from "@/lib/lastUsed";
import { needsBuying } from "@/lib/benchCounts";
import { accordVersion, batchVersion, formulaVersion, materialVersion } from "@/lib/recordVersion";
import type { ShoppingList } from "@/lib/shoppingList";
import { parseLayout, parsePaper, type LabelTemplate } from "@/lib/labelTemplate";
import {
  accords,
  attachments,
  batches,
  feedItems,
  feeds,
  evaluations,
  accordEvaluations,
  formulas,
  ingredients,
  inspiredOils,
  deletedBottles,
  inspiredOilRuns,
  brandAssets,
  dilutionBottles,
  expenses,
  labelTemplates,
  settings,
  shoppingLines,
  stockTransactions,
  type Settings,
} from "./schema";

export const DEFAULT_SETTINGS: Settings = {
  id: "settings",
  alcoholPricePerG: 0.012,
  macerationDays: 28,
  maturationDays: 14,
  lotPrefix: "LOT-",
  lotNextNumber: 1000,
  productionCode: "PRO-YYYYMMDD-####",
  oilCode: "OIL-YYYYMMDD-####",
  labelFormat: "a4-21",
  printFontId: null,
  printLogoId: null,
  tableRowsPerPage: 25,
  benchRowsPerPage: 25,
  benchMaterialRows: 25,
  benchCompositionRows: 25,
  materialsDefaultView: "all",
  houseName: "Maison Rivera Perfumery",
  balancePrecision: "0.001",
  defaultTrialBatchSize: 20,
  defaultCarrierSolvent: "Ethanol 96° (SDA 40-B)",
  ifraAmendment: "51",
  ifraDefaultCategory: "Category 4 (Fine Fragrance Hydroalcoholic)",
  allergenThreshold: 0.001,
  retestAlertIntervalDays: 180,
  lowStockThresholdGrams: 15,
  benchDisplayMode: "standard",
  odorPaletteScheme: "classic",
  defaultTargetVolume: 100,
  defaultConcentratePercent: 20,
  defaultBottleCost: 5,
  defaultBoxCost: 2,
  defaultLaborCost: 1,
  defaultOverheadPercent: 5,
  defaultTargetMargin: 50,
  defaultAdditives: "[]",
  aiModel: "gemini-3.8-flash",
  googleApiKey: "",
  openaiApiKey: "",
  anthropicApiKey: "",
  supplierShops: "[]",
  materialLists: "{}",
  lookupOrder: "{}",
  customFixatives: "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505",
  profileName: "",
  profileEmail: "",
  profilePhone: "",
  profileAvatar: "",
  profileLanguage: "en",
  profileTimezone: "Asia/Dubai",
};

/** Read once per request: the layout, the page and the palette all ask for it. */
export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await getDb().select().from(settings).where(eq(settings.id, "settings"));
  return rows[0] ?? DEFAULT_SETTINGS;
});

/** Tells the shop readers which suppliers were added in Settings. Every server action that reads a shop calls this first. */
export async function loadSuppliers() {
  setAddedSuppliers(parseSuppliers((await getSettings()).supplierShops));
}

/** Every maker, origin, type, family and sub-family in use or kept in Settings. */
export async function loadListNames(withAccords = true): Promise<Lists> {
  const [saved, materials, blends] = await Promise.all([getSettings(), listIngredients(), withAccords ? listAccords() : []]);
  return namesIn(materials, blends, parseLists(saved.materialLists));
}

/**
 * Settings as they may be sent to the browser. Provider keys stay on the
 * server: a prop passed to a Client Component is serialised into the page. So
 * do the old profile details, which no screen shows.
 */
export function toClientSettings(row: Settings): Settings {
  return { ...row, googleApiKey: "", openaiApiKey: "", anthropicApiKey: "", profileName: "", profileEmail: "", profilePhone: "" };
}

/** The brand library without the file contents, which are served by /api/brand/[id]. */
export async function listBrandAssets() {
  return getDb()
    .select({ id: brandAssets.id, kind: brandAssets.kind, name: brandAssets.name, mime: brandAssets.mime, size: brandAssets.size })
    .from(brandAssets)
    .orderBy(asc(brandAssets.name));
}

/** The columns a page gets, with the version its save sends back. */
export const materialColumns = { ...getTableColumns(ingredients), rev: materialVersion };
export const accordColumns = { ...getTableColumns(accords), rev: accordVersion };

/**
 * A short text per list that differs after any change to any of its rows.
 * The database marks every row it writes, so this also sees changes made by
 * another copy of the app, and those that leave updated_at alone.
 */
const libraryMarks = cache(async () => {
  const mark = (table: AnyPgTable) => sql`(select md5(string_agg(xmin::text || ctid::text, ',' order by ctid)) from ${table})`;
  const { rows } = await getDb().execute<{ ingredients: string | null; accords: string | null; formulas: string | null }>(
    sql`select ${mark(ingredients)} as ingredients, ${mark(accords)} as accords, ${mark(formulas)} as formulas`,
  );
  return rows[0];
});

/**
 * Every page needs the library, so this server keeps the last copy it read and
 * downloads a list again only when its mark has changed. The mark is read
 * first: rows newer than it are only read once more, never missed.
 */
function keptList<T extends { deletedAt: Date | null }>(name: "ingredients" | "accords" | "formulas", read: () => PromiseLike<T[]>) {
  let kept: { mark: string | null; rows: T[] } | null = null;
  const all = cache(async () => {
    const mark = (await libraryMarks())[name];
    if (kept && kept.mark === mark) return kept.rows;
    const rows = await read();
    kept = { mark, rows };
    return rows;
  });
  return async (includeDeleted = false) => (await all()).filter((r) => includeDeleted || !r.deletedAt);
}

export const listIngredients = keptList("ingredients", () => getDb().select(materialColumns).from(ingredients).orderBy(asc(ingredients.name)));

/** Which materials have a photo, and its version. The photos themselves are loaded one by one, as they come into view. */
export async function listPhotoVersions(): Promise<Record<string, number>> {
  const rows = await getDb()
    .select({ id: attachments.parentId, at: attachments.createdAt })
    .from(attachments)
    .where(and(like(attachments.id, "photo-%"), isNotNull(attachments.dataUrl)));
  return Object.fromEntries(rows.map((r) => [r.id, r.at.getTime()]));
}

export const listAccords = keptList("accords", () => getDb().select(accordColumns).from(accords).orderBy(asc(accords.name)));

/**
 * A formula's picture is stored in its row and can be hundreds of kilobytes.
 * Lists are for finding, counting and comparing, and none of them shows it, so
 * they leave it in the database. getFormula reads the whole row.
 */
const { imageUrl: formulaPicture, ...formulaRest } = getTableColumns(formulas);
export const formulaListColumns = { ...formulaRest, rev: formulaVersion };

export const listFormulas = keptList("formulas", () => getDb().select(formulaListColumns).from(formulas).orderBy(desc(formulas.updatedAt)));

export async function getFormula(id: string) {
  const rows = await getDb().select({ ...formulaListColumns, imageUrl: formulaPicture }).from(formulas).where(eq(formulas.id, id));
  return rows[0] ?? null;
}

export async function listEvaluations(formulaId?: string) {
  const q = getDb().select().from(evaluations);
  const rows = formulaId
    ? await q.where(eq(evaluations.formulaId, formulaId))
    : await q;
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export async function listAccordEvaluations(accordId?: string) {
  const q = getDb().select().from(accordEvaluations);
  const rows = accordId
    ? await q.where(eq(accordEvaluations.accordId, accordId))
    : await q;
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

/** What Shopping remembers, by material, formula or accord. */
export async function getShoppingList(): Promise<ShoppingList> {
  const rows = await getDb().select().from(shoppingLines);
  return Object.fromEntries(rows.map((line) => [line.id, line]));
}

export async function listBatches() {
  return getDb().select({ ...getTableColumns(batches), rev: batchVersion }).from(batches).orderBy(desc(batches.date));
}

export type WhereUsed = {
  accords: { id: string; name: string }[];
  formulas: { id: string; name: string; version: number; direct: boolean; via: string[] }[];
  /** Production batches whose recorded draw included this material. */
  batches: { id: string; code: string; date: string; grams: number }[];
  /** The latest batch, bottling or dilution it went into, or null: see lib/lastUsed. */
  lastUsed: string | null;
};

/**
 * Everywhere a material is dosed, via jsonb containment on the components
 * array. A material reaches a formula either directly or through an accord,
 * so accord hits are followed up with a second pass.
 */
export async function whereUsed(ingredientId: string): Promise<WhereUsed> {
  const db = getDb();
  const match = JSON.stringify([{ refId: ingredientId }]);

  const [directFormulas, inAccords, lastUse] = await Promise.all([
    db
      .select({ id: formulas.id, name: formulas.name, version: formulas.version })
      .from(formulas)
      .where(and(sql`${formulas.components} @> ${match}::jsonb`, isNull(formulas.deletedAt))),
    db
      .select({ id: accords.id, name: accords.name })
      .from(accords)
      .where(and(sql`${accords.components} @> ${match}::jsonb`, isNull(accords.deletedAt))),
    db.execute<{ day: string | null }>(lastUsedSql(ingredientId)),
  ]);

  // Formulas that reach the material through one of those accords.
  const viaAccord = await Promise.all(
    inAccords.map(async (a) => ({
      accord: a,
      rows: await db
        .select({ id: formulas.id, name: formulas.name, version: formulas.version })
        .from(formulas)
        .where(and(sql`${formulas.components} @> ${JSON.stringify([{ refId: a.id }])}::jsonb`, isNull(formulas.deletedAt))),
    })),
  );

  const merged = new Map<string, WhereUsed["formulas"][number]>();
  for (const f of directFormulas) merged.set(f.id, { ...f, direct: true, via: [] });
  for (const { accord, rows } of viaAccord) {
    for (const f of rows) {
      const hit = merged.get(f.id);
      if (hit) hit.via.push(accord.name);
      else merged.set(f.id, { ...f, direct: false, via: [accord.name] });
    }
  }

  // Batches record exactly what they drew, so usage history is exact rather
  // than inferred from the formula as it stands today.
  const allBatches = await db
    .select({ id: batches.id, code: batches.code, date: batches.date, deductions: batches.deductions })
    .from(batches);
  const used = allBatches
    .map((b) => ({
      id: b.id,
      code: b.code,
      date: b.date,
      grams: b.deductions.reduce((sum, d) => sum + (d.ingredientId === ingredientId ? d.grams : 0), 0),
    }))
    .filter((b) => b.grams > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    accords: inAccords,
    formulas: [...merged.values()].sort((a, b) => a.name.localeCompare(b.name)),
    batches: used,
    lastUsed: lastUse.rows[0]?.day ?? null,
  };
}

export async function listFeeds() {
  return getDb().select().from(feeds).orderBy(asc(feeds.title));
}

/**
 * Newest cached entries across every enabled feed, interleaved.
 *
 * A channel that posts six times a day would otherwise fill the panel and
 * bury a weekly journal entirely, so sources take turns.
 */
export async function listFeedItems(limit = 20) {
  const db = getDb();
  const rows = await db
    .select({
      id: feedItems.id,
      title: feedItems.title,
      link: feedItems.link,
      author: feedItems.author,
      summary: feedItems.summary,
      image: feedItems.image,
      publishedAt: feedItems.publishedAt,
      feedTitle: feeds.title,
      feedKind: feeds.kind,
      feedCategory: feeds.category,
    })
    .from(feedItems)
    .innerJoin(feeds, eq(feedItems.feedId, feeds.id))
    .where(eq(feeds.enabled, true))
    .orderBy(desc(feedItems.publishedAt))
    // Over-fetch so there is something to interleave from.
    .limit(Math.max(limit * 6, 60));

  const bySource = new Map<string, typeof rows>();
  for (const r of rows) {
    const list = bySource.get(r.feedTitle) ?? [];
    list.push(r);
    bySource.set(r.feedTitle, list);
  }

  const queues = [...bySource.values()];
  const out: typeof rows = [];
  for (let round = 0; out.length < limit; round++) {
    let placed = false;
    for (const q of queues) {
      if (q[round]) {
        out.push(q[round]);
        placed = true;
        if (out.length === limit) break;
      }
    }
    if (!placed) break;
  }
  return out;
}

export type FeedItemRow = Awaited<ReturnType<typeof listFeedItems>>[number];

/** Counts for the sidebar, from the same lists the page uses. */
export async function getNavCounts(lowStockFloorG = 0) {
  const [mats, accs, forms, oils] = await Promise.all([
    listIngredients(),
    listAccords(),
    listFormulas(),
    getDb().select({ id: inspiredOils.id }).from(inspiredOils).where(isNull(inspiredOils.deletedAt)),
  ]);
  return {
    materials: mats.filter((m) => m.owned).length,
    accords: accs.length,
    formulas: forms.length,
    inspiredOils: oils.length,
    toBuy: mats.filter((m) => needsBuying(m, lowStockFloorG)).length,
  };
}

/** Everything the dashboard and the formula bench need, in one round trip. */
/**
 * Remembered for the length of one request: the layout's command palette and
 * the page both ask for it, and they should not each read the whole library.
 */
export const getBenchData = cache(async () => {
  const [ing, acc, forms, settingsRow] = await Promise.all([
    listIngredients(true),
    listAccords(true),
    listFormulas(true),
    getSettings(),
  ]);
  // Pages hand this to Client Components; actions that need the provider keys
  // call getSettings() themselves.
  return { ingredients: ing, accords: acc, formulas: forms, settings: toClientSettings(settingsRow) };
});
export async function getAccord(id: string) {
  const [accord] = await getDb().select(accordColumns).from(accords).where(eq(accords.id, id)).limit(1);
  return accord || null;
}


/** Saved label designs, by name. A row that no longer parses is left out rather than breaking the page. */
export async function listLabelTemplates(): Promise<LabelTemplate[]> {
  const rows = await getDb().select().from(labelTemplates).where(isNull(labelTemplates.deletedAt)).orderBy(asc(labelTemplates.name));
  return rows.flatMap((r) => {
    try {
      return [{ id: r.id, name: r.name, paper: parsePaper(r.paper), layout: parseLayout(r.layout) }];
    } catch (err) {
      console.error(`Label template ${r.id} could not be read:`, err);
      return [];
    }
  });
}

export async function listInspiredOils(includeDeleted = false) {
  if (includeDeleted) return getDb().select().from(inspiredOils).orderBy(desc(inspiredOils.updatedAt));
  return getDb().select().from(inspiredOils).where(isNull(inspiredOils.deletedAt)).orderBy(desc(inspiredOils.updatedAt));
}

export async function listInspiredOilRuns(inspiredOilId?: string) {
  const db = getDb();
  if (inspiredOilId) {
    return db
      .select()
      .from(inspiredOilRuns)
      .where(eq(inspiredOilRuns.inspiredOilId, inspiredOilId))
      .orderBy(desc(inspiredOilRuns.createdAt));
  }
  return db.select().from(inspiredOilRuns).orderBy(desc(inspiredOilRuns.createdAt));
}

/** What was spent, newest first. For the owner only. */
export async function listExpenses() {
  return getDb().select().from(expenses).orderBy(desc(expenses.date), desc(expenses.createdAt));
}

/** Every diluted bottle, for the batch form's stock check. */
export async function listDilutionBottles() {
  return getDb().select().from(dilutionBottles);
}

export async function listStockTransactions(ingredientId: string, limit = 50) {
  return getDb()
    .select()
    .from(stockTransactions)
    .where(eq(stockTransactions.ingredientId, ingredientId))
    .orderBy(desc(stockTransactions.createdAt))
    .limit(limit);
}

/** When stock last moved, for the Bench's activity chart. */
export async function listStockMoveTimes(since: Date) {
  const rows = await getDb()
    .select({ at: stockTransactions.createdAt })
    .from(stockTransactions)
    .where(gte(stockTransactions.createdAt, since));
  return rows.map((r) => r.at);
}

/**
 * Everything that has been deleted and can be put back. Only what the Deleted
 * items page shows is read: a formula's lines are counted, not sent.
 */
export async function listDeleted() {
  const db = getDb();
  const [mats, forms, accs, oils, bottles] = await Promise.all([
    db
      .select({ id: ingredients.id, name: ingredients.name, deletedAt: ingredients.deletedAt, owned: ingredients.owned, stockG: ingredients.stockG })
      .from(ingredients)
      .where(isNotNull(ingredients.deletedAt)),
    db
      .select({ id: formulas.id, name: formulas.name, deletedAt: formulas.deletedAt, version: formulas.version, components: formulas.components })
      .from(formulas)
      .where(isNotNull(formulas.deletedAt)),
    db
      .select({ id: accords.id, name: accords.name, deletedAt: accords.deletedAt, components: accords.components })
      .from(accords)
      .where(isNotNull(accords.deletedAt)),
    db
      .select({ id: inspiredOils.id, name: inspiredOils.name, internalName: inspiredOils.internalName, date: inspiredOils.date, deletedAt: inspiredOils.deletedAt, supplier: inspiredOils.supplier })
      .from(inspiredOils)
      .where(isNotNull(inspiredOils.deletedAt)),
    // Not one that an older backup has put back.
    db
      .select()
      .from(deletedBottles)
      .where(sql`NOT EXISTS (SELECT 1 FROM ${batches} AS b WHERE b.id = ${deletedBottles.id}) AND NOT EXISTS (SELECT 1 FROM ${inspiredOilRuns} AS r WHERE r.id = ${deletedBottles.id})`),
  ]);
  return { materials: mats, formulas: forms, accords: accs, inspiredOils: oils, bottles };
}

/** Every place a material can be used, for deciding whether a deleted one may be erased. */
export async function listMaterialUses() {
  const db = getDb();
  const [forms, accs, oils, made, runs, deleted] = await Promise.all([
    db.select({ id: formulas.id, name: formulas.name, deletedAt: formulas.deletedAt, components: formulas.components }).from(formulas),
    db.select({ id: accords.id, name: accords.name, deletedAt: accords.deletedAt, components: accords.components }).from(accords),
    db.select({ id: inspiredOils.id, name: inspiredOils.name, internalName: inspiredOils.internalName, date: inspiredOils.date, deletedAt: inspiredOils.deletedAt, additives: inspiredOils.additives }).from(inspiredOils),
    db.select({ code: batches.code, deductions: batches.deductions }).from(batches),
    db.select({ code: inspiredOilRuns.code, deductions: inspiredOilRuns.deductions }).from(inspiredOilRuns),
    db.select({ record: deletedBottles.record }).from(deletedBottles),
  ]);
  const gone = deleted.map(({ record }) => ({ ...(record as { code: string; deductions: { ingredientId: string }[] }), deleted: true }));
  return { formulas: forms, accords: accs, oils, made: [...made, ...runs, ...gone] };
}
