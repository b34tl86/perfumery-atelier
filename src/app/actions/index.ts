"use server";

import { planImport } from "@/lib/formulaImport";
import { formulaMetaPatch } from "@/lib/formulaMeta";
import { spellMaterial } from "@/lib/materialLists";
import { bottlesMoved, failedCheck, LOT_IN_USE, lotHolds, lotTooSmall, lotUnused } from "@/lib/bottleGuards";
import { isOwner, permissionsOf, requireAccess, requireAny, requireOwner } from "@/lib/auth";
import { openSecret, sealSecret } from "@/lib/totp";
import { allows, mayName, moduleOf, visibleUse } from "@/lib/permissions";
import { materialUse, type DeletedKind } from "@/lib/deletedItems";


import { attachments, inspiredOilRuns, inspiredOils } from "@/db/schema";
import { forgetDeleted, keepDeleted, NOT_DELETED, putBack, readDeleted } from "@/lib/deletedBottles";
import { editOilRun, recordOilRun, restoreOilRun, setOilLeft, undoOilRun, type OilRunEdit, type OilRunInput } from "@/lib/oilRuns";
import { randomUUID as uuid } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

/** What an update may write. Without Production an in-house oil's name and description are stand-ins, so the stored ones stay. */
const oilPatch = <T extends object>(user: Parameters<typeof permissionsOf>[0], id: string, set: T) =>
  isBatchOil(id) && !allows(permissionsOf(user), "production", "view")
    ? (Object.fromEntries(Object.entries(set).filter(([key]) => key !== "name" && key !== "description")) as Partial<T>)
    : set;

export async function saveInspiredOil(formData: FormData) {
  const user = await requireAccess("oils", "edit");
  const db = getDb();
  const id = str(formData.get("id")) || uuid();
  
  const targetMarginInput = formData.get("targetMargin");
  const targetMargin = targetMarginInput == null || str(targetMarginInput) === ""
    ? 70
    : num(targetMarginInput, Number.NaN);
  if (!isValidTargetGrossMargin(targetMargin)) {
    throw new Error("Profit on top of cost must be 0% or more.");
  }

  const row = {
    id,
    name: str(formData.get("name")) || "New Inspired Oil",
    // Only when the form sent it: a save from a form without the field must
    // not clear a label someone typed.
    ...(formData.has("internalName") ? { internalName: nullable(formData.get("internalName")) } : {}),
    ...(formData.has("formulaId") ? { formulaId: nullable(formData.get("formulaId")) } : {}),
    supplier: str(formData.get("supplier")),
    description: str(formData.get("description")),
    // Editing a batch moves its oil's amount and cost, so these too only when the form sent them.
    ...(formData.has("quantity") ? { quantity: num(formData.get("quantity")) || 0 } : {}),
    ...(formData.has("price") ? { price: num(formData.get("price")) || 0 } : {}),
    targetVolume: num(formData.get("targetVolume")) || 50,
    concentratePercent: num(formData.get("concentratePercent")) || 30,
    bottleCost: costOr(formData.get("bottleCost"), 2.5),
    boxCost: costOr(formData.get("boxCost"), 1.25),
    laborCost: costOr(formData.get("laborCost"), 0.85),
    overheadPercent: costOr(formData.get("overheadPercent"), 12),
    targetMargin,
    additives: jsonList(formData.get("additives"), ObjectList) as { ingredientId: string; percentage: number }[],
    updatedAt: new Date(),
  };

  await db
    .insert(inspiredOils)
    .values({ ...row, createdAt: new Date() })
    .onConflictDoUpdate({ target: inspiredOils.id, set: oilPatch(user, id, row) });

  revalidateAll();
  return { ok: true, id };
}

const ImportedOils = z
  .array(
    z.object({
      id: z.string().min(1).optional(),
      set: z.strictObject({
        name: z.string().min(1).optional(),
        internalName: z.string().max(120).optional(),
        supplier: z.string().optional(),
        description: z.string().optional(),
        formulaId: z.string().min(1).optional(),
        quantity: z.number().positive().optional(),
        price: z.number().nonnegative().optional(),
      }),
    }),
  )
  .min(1);

/** Adds and updates oils from an imported table, all of them or none. An update writes only what the table changes. */
export async function importOils(input: z.input<typeof ImportedOils>) {
  const user = await requireAccess("oils", "edit");
  const db = getDb();
  const now = new Date();
  const [first, ...rest] = ImportedOils.parse(input).map(({ id, set }) =>
    id
      ? db.update(inspiredOils).set({ ...oilPatch(user, id, set), updatedAt: now }).where(eq(inspiredOils.id, id))
      : db.insert(inspiredOils).values({ ...set, name: z.string().parse(set.name), id: uuid() }),
  );
  await db.batch([first, ...rest]);
  revalidateAll();
}

export async function deleteInspiredOil(id: string) {
  await requireAccess("oils", "full");
  await getDb().update(inspiredOils).set({ deletedAt: new Date() }).where(eq(inspiredOils.id, id));
  revalidateAll();
}

/** The batch code a production of that date gets when none is typed. */
export async function lookupNextOilCode(date: string) {
  await requireAccess("oils", "edit");
  return nextBatchCode("oil", /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10));
}

/** Records a production in one or more bottle sizes and takes its oil, additives and alcohol from stock. */
export async function recordOilBottlingRun(input: OilRunInput) {
  await requireAccess("oils", "edit");
  const res = await recordOilRun(input);
  revalidateAll();
  return res;
}

/** Corrects a bottling run's code, date, bottles or size, and stock by the difference. */
export async function editOilBottlingRun(runId: string, input: OilRunEdit) {
  await requireAccess("oils", "edit");
  const res = await editOilRun(runId, input);
  revalidateAll();
  return res;
}

/** Undoes a bottling run and gives back what it took. */
export async function deleteOilBottlingRun(runId: string) {
  await requireAccess("oils", "full");
  const res = await undoOilRun(runId);
  revalidateAll();
  return res;
}

/** Corrects how many ml of an oil are left, without touching what was bought. */
export async function saveOilLeft(oilId: string, leftMl: number) {
  await requireAccess("oils", "edit");
  const res = await setOilLeft(oilId, leftMl);
  revalidateAll();
  return res;
}

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNotNull, isNull, notInArray, sql, type SQL } from "drizzle-orm";
import { getDb, uid } from "@/db";
import {
  accords,
  batches,
  evaluations,
  accordEvaluations,
  dilutionBottles,
  formulas,
  ingredients,
  settings,
  expenses,
  stockTransactions,
  type Component,
  type SupplierOffer,
} from "@/db/schema";
import { accordColumns, formulaListColumns, getSettings, loadListNames, listMaterialUses, listStockTransactions, materialColumns, whereUsed as whereUsedQuery } from "@/db/queries";
import type { ImportRow } from "@/lib/importMaterials";
import {
  BAD_LINE,
  batchDraw,
  stockMoves,
  drawFor,
  type Movement,
  batchCompoundMass,
  computeBatchDraw,
  realAmounts,
} from "@/lib/stock";
import { codeFormat } from "@/lib/batchCode";
import { nextBatchCode } from "@/lib/nextBatchCode";
import { accordVersion, batchVersion, formulaVersion, materialVersion } from "@/lib/recordVersion";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import type { Dose } from "@/lib/dilutionBottles";
import { copyOf } from "@/lib/duplicate";
import { bottlesOf, makeDilution, setBottleLeft } from "@/lib/dilutions";
import { BASE, FALLBACK_RATES, convertToAed } from "@/lib/currency";
import { costOr, isValidTargetGrossMargin } from "@/lib/inspired-oil-costing";
import { materialView } from "@/lib/format";
import { labelFormat } from "@/lib/labels";
import { batchOilRecord, isBatchOil } from "@/lib/inspiredOils";
import { clearManualRate, getRates, savedRates, setManualRate } from "@/lib/fx";
import { batchIfra } from "@/lib/batchIfra";
import { DeliveryInput, lotAfter, priceAfter } from "@/lib/delivery";
import { isWeighed, resizeDraw, sizeChanged, splitWeighed, type BatchSize } from "@/lib/batchEdit";
import { BatchRecordShape, batchRecord, weighedComponents, type Reading } from "@/lib/batchRecord";

const num = (v: FormDataEntryValue | null, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: FormDataEntryValue | null) => (v == null ? "" : String(v).trim());
const nullable = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return s === "" ? null : s;
};

/*
 * Arguments to a server action arrive from the network, whatever their
 * TypeScript type says. These check the shape before anything is stored: a
 * components column holding something other than a list of lines breaks every
 * page that reads the formula.
 */
const ComponentList = z.array(z.looseObject({ refId: z.string() }));
const ObjectList = z.array(z.looseObject({}));

const jsonList = <T,>(v: FormDataEntryValue | null, schema: z.ZodType<T>): T =>
  schema.parse(JSON.parse(str(v) || "[]"));

const IdList = z.array(z.string().min(1));

const evaluationFields = {
  id: z.string().min(1),
  date: z.string(),
  timepoint: z.number(),
  substrate: z.string(),
  rating: z.number(),
  impression: z.string(),
  action: z.string().nullable().optional(),
  createdAt: z.coerce.date().optional(),
};
const RestoredEvaluation = z.object({ ...evaluationFields, formulaId: z.string().min(1) });
const RestoredAccordEvaluation = z.object({ ...evaluationFields, accordId: z.string().min(1) });

const RestoredBatch = z.object({
  id: z.string().min(1),
  formulaId: z.string().min(1),
  code: z.string(),
  date: z.string(),
  volumeMl: z.number(),
  concentration: z.number(),
  density: z.number().nullish(),
  packagingCost: z.number().nullish(),
  units: z.number().nullish(),
  deductions: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        grams: z.number().nonnegative(),
        cost: z.number().nullish().transform((c) => c ?? undefined),
        dilution: z.number().positive().max(100).optional(),
      }),
    )
    .nullish(),
  made: BatchRecordShape.nullish(),
  doneOn: z.string().nullish(),
  notes: z.string().nullish(),
});

/**
 * Every page reads the same bench, so a write anywhere invalidates everything
 * below the root layout. Per-path calls did not reach the client render.
 */
function revalidateAll() {
  revalidatePath("/", "layout");
}

/** What an update writes: the boxes this form has. The others keep what they hold. */
const sentOnly = <T extends object>(row: T, formData: FormData) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => key === "updatedAt" || formData.has(key))) as Partial<T>;

/** The answer to a save made on an older copy of a record. Nothing was written, and the screen keeps what was typed. */
const changedMeanwhile = (what: string) => ({
  ok: false as const,
  error: `Somebody changed this ${what} while you had it open. Copy what you need, then reload to see their version.`,
});

/* ---------------------------------------------------------------- materials */

/**
 * Changes stock from the material editor, and writes it in the stock history.
 * What was typed is a change to the figure the person saw: when a batch took
 * some meanwhile, that is still taken off. A wishlist material holds none.
 */
const correctStockSql = (unchanged: SQL | undefined, owned: boolean, was: number, typed: number) => sql`
  WITH moved AS (
    UPDATE ${ingredients}
       SET owned = ${owned},
           stock_g = CASE WHEN NOT ${owned} THEN 0
                          WHEN b.stock_g = ${was}::double precision THEN ${typed}::double precision
                          ELSE GREATEST(0, b.stock_g + ${typed}::double precision - ${was}::double precision) END
      FROM (SELECT ${ingredients.id} AS id, ${ingredients.stockG} AS stock_g FROM ${ingredients} WHERE ${unchanged} FOR UPDATE) AS b
     WHERE ${ingredients.id} = b.id
    RETURNING ${ingredients.id} AS id, ${ingredients.stockG} AS stock_g, ${ingredients.stockG} - b.stock_g AS moved
  )
  INSERT INTO ${stockTransactions} (id, ingredient_id, type, delta_g, balance_after_g, ref_type, note)
  SELECT gen_random_uuid()::text, id, 'correction', moved, stock_g, 'manual', 'Stock changed on the material' FROM moved WHERE moved <> 0
`;

export async function saveIngredient(formData: FormData) {
  await requireAccess("materials", "edit");
  const existingId = str(formData.get("id"));
  const id = existingId || uid();
  const list = (k: string) =>
    str(formData.get(k))
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
  // Money is normalised once, here, so nothing downstream converts anything.
  const rates = await getRates();
  const priceCurrency = (str(formData.get("priceCurrency")) || "AED").toUpperCase();
  const priceEntered = num(formData.get("pricePerG"));
  const converted = convertToAed(priceEntered, priceCurrency, rates);

  const suppliers = (jsonList(formData.get("suppliers"), ObjectList) as SupplierOffer[]).map(
    (o) => {
      const cur = (o.sourceCurrency ?? "AED").toUpperCase();
      const raw = o.sourceAmount ?? o.pricePerG;
      const c = convertToAed(raw, cur, rates);
      // Calculate per-gram price using packSizeG if available
      const pricePerG = (o.packSizeG && o.packSizeG > 0) ? (c.aed / o.packSizeG) : c.aed;
      return { ...o, pricePerG, sourceCurrency: cur, sourceAmount: raw };
    },
  );
  const preferred = suppliers.find((o) => o.preferred) ?? suppliers[0];

  // A material you have never bought cannot have stock; keeping a figure here
  // would put it in the reorder maths and disagree with the wishlist count.
  const owned = str(formData.get("owned")) !== "0";

  
  const db = getDb();
  const text = spellMaterial({
    name: str(formData.get("name")),
    synonym: nullable(formData.get("synonym")),
    cas: nullable(formData.get("cas")),
    type: str(formData.get("type")) || "aroma-chemical",
    family: str(formData.get("family")) || "woody",
    classification: str(formData.get("classification")) || "Original",
    note: str(formData.get("note")) || "heart",
    impact: num(formData.get("impact"), 5),
    tenacity: num(formData.get("tenacity"), 24),
    dilution: num(formData.get("dilution"), 100),
    solvent: nullable(formData.get("solvent")),
    description: nullable(formData.get("description")),
    supplier: preferred?.name ?? nullable(formData.get("supplier")),
    suppliers,
    pricePerG: preferred ? preferred.pricePerG : converted.aed,
    priceCurrency: preferred?.sourceCurrency ?? priceCurrency,
    priceOriginal: preferred?.sourceAmount ?? priceEntered,
    reorderG: num(formData.get("reorderG")),
    descriptors: list("descriptors"),
    tags: list("tags"),
    ifraLimit: num(formData.get("ifraLimit")),
    origin: nullable(formData.get("origin")),
    organLocation: nullable(formData.get("organLocation")),
    expiryDate: nullable(formData.get("expiryDate")),
    maker: nullable(formData.get("maker")),
    colour: nullable(formData.get("colour")),
    solubility: nullable(formData.get("solubility")),
    usageNotes: nullable(formData.get("usageNotes")),
    safetyNotes: nullable(formData.get("safetyNotes")),
    pyramidIcon: nullable(formData.get("pyramidIcon")),
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  }, await loadListNames());
  const dilutions = list("dilutions")
    .map(Number)
    .filter((d) => Number.isFinite(d) && d > 0 && d <= 100)
    .sort((a, b) => b - a);

  // A blank lot number gets the next one from Settings, and uses it up only when this save wrote it.
  const typedLot = nullable(formData.get("lotNumber"));
  const nextLot = sql`${settings.lotPrefix} || ${settings.lotNextNumber}`;
  const row = { ...text, lotNumber: typedLot ?? sql<string>`(SELECT ${nextLot} FROM ${settings} LIMIT 1)` };
  const useLot = typedLot
    ? []
    : [
        db.execute(sql`
          UPDATE ${settings} SET lot_next_number = lot_next_number + 1
           WHERE EXISTS (SELECT 1 FROM ${ingredients}
                          WHERE ${ingredients.id} = ${id} AND ${ingredients.lotNumber} = ${nextLot} AND ${ingredients}.xmin = pg_current_xact_id()::xid)
        `),
      ];

  if (!existingId) {
    const stockG = owned ? num(formData.get("stockG")) : 0;
    const [[saved]] = await db.batch([db.insert(ingredients).values({ ...row, id, dilutions, owned, stockG }).returning(materialColumns), ...useLot]);
    revalidateAll();
    return { ok: true as const, saved };
  }

  // The form says what stock and strengths were when they were touched. Otherwise they are left alone:
  // a batch, a delivery or a dilution may have changed them since the page was opened.
  const touchedDilutions = formData.has("dilutionsWas");
  const unchanged = and(
    eq(ingredients.id, id),
    eq(materialVersion, str(formData.get("rev"))),
    touchedDilutions ? eq(ingredients.dilutions, jsonList(formData.get("dilutionsWas"), z.array(z.number()))) : undefined,
  );
  const update = db.update(ingredients).set(touchedDilutions ? { ...row, dilutions } : row).where(unchanged).returning(materialColumns);
  const [rows] = formData.has("stockWas")
    ? // Stock first: it is not part of the version, so the update after it still finds the row.
      (await db.batch([db.execute(correctStockSql(unchanged, owned, num(formData.get("stockWas")), num(formData.get("stockG")))), update, ...useLot])).slice(1) as [Awaited<typeof update>]
    : await db.batch([update, ...useLot]);
  if (!rows[0]) return changedMeanwhile("material");
  revalidateAll();
  return { ok: true as const, saved: rows[0] };
}

/**
 * Deletes a material, refusing while anything still doses it.
 *
 * A formula that loses a material does not fail loudly: the line becomes an
 * unresolved reference and every figure derived from it — cost, pyramid, IFRA
 * — quietly changes. The caller has to acknowledge that by passing confirm,
 * which the editor only sends once it has shown what will break.
 */
export async function deleteIngredient(formData: FormData) {
  const user = await requireAccess("materials", "full");
  const id = str(formData.get("id"));
  if (!id) return { ok: false as const, blockedBy: null };

  const used = await whereUsedQuery(id);
  const isUsed = used.formulas.length > 0 || used.accords.length > 0;

  // Always ask for confirmation first, regardless of whether the material is in use.
  if (str(formData.get("confirm")) !== "1") {
    if (isUsed) {
      // Used in formulas/accords — surface the list so the user understands the impact.
      const seen = visibleUse(permissionsOf(user), used);
      return {
        ok: false as const,
        blockedBy: {
          formulas: seen.formulas.map((f) => `${f.name} v${f.version}`),
          accords: seen.accords.map((a) => a.name),
          hidden: seen.hidden,
        },
      };
    }
    // Not used anywhere — still ask for confirmation (handled by the first remove() call without confirm).
    // Fall through to wishlist conversion below.
  }

  // Soft delete it so it hides from all UI views, but remains in the database to prevent formulas from breaking.
  await getDb()
    .update(ingredients)
    .set({ deletedAt: new Date() })
    .where(eq(ingredients.id, id));

  revalidateAll();
  return { ok: true as const, blockedBy: null };
}

/** Adjusts stock by a signed amount in grams — a delivery or a decant. */
export async function adjustStock(formData: FormData) {
  await requireAny(["materials", "edit"], ["shopping", "edit"]);
  const id = str(formData.get("id"));
  const delta = num(formData.get("delta"));
  const note = nullable(formData.get("note")) ?? (delta >= 0 ? "Manual stock addition" : "Manual stock reduction");
  const type = str(formData.get("type")) || (delta < 0 ? "correction" : "manual_adjust");
  const db = getDb();
  const rows = await db.select().from(ingredients).where(eq(ingredients.id, id));
  if (!rows[0]) return;
  const newStock = Math.max(0, rows[0].stockG + delta);
  // Stock stops at zero, so what moved can be less than what was asked. The
  // ledger and an undo both need the grams that really moved.
  const movedG = newStock - rows[0].stockG;
  // Undoing the first grams of a wishlist material puts it back on the wishlist.
  const unown = str(formData.get("unown")) === "1";
  await db
    .update(ingredients)
    .set({
      stockG: newStock,
      owned: newStock > 0 ? true : unown ? false : rows[0].owned,
      updatedAt: new Date(),
    })
    .where(eq(ingredients.id, id));

  await db.insert(stockTransactions).values({
    id: uid(),
    ingredientId: id,
    type,
    deltaG: movedG,
    balanceAfterG: newStock,
    refType: "manual",
    refId: null,
    note,
  });

  revalidateAll();
  return { ok: true, stockG: newStock, movedG, wasOwned: rows[0].owned };
}

/** What only makes sense together: a supplier's name beside another's price would be wrong, and so would a lot beside another's expiry. */
const TOGETHER = [["suppliers", "supplier", "pricePerG", "priceCurrency", "priceOriginal"], ["lotNumber", "expiryDate"]];

/** Adds what arrived to stock, and keeps its price, supplier, lot and expiry with it. Sent again, it counts once. */
export async function receiveOrder(input: unknown): Promise<{ ok: true; newStock: number } | { ok: false; error: string }> {
  const user = await requireAny(["materials", "edit"], ["shopping", "edit"]);
  const parsed = DeliveryInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter the grams that arrived, and check the price and date." };
  const { transactionId, ingredientId, grams, paid, supplier, lot, expiry, updatePrice } = parsed.data;
  const db = getDb();
  const read = () =>
    Promise.all([
      db.select().from(ingredients).where(and(eq(ingredients.id, ingredientId), isNull(ingredients.deletedAt))),
      db.select().from(stockTransactions).where(eq(stockTransactions.id, transactionId)),
    ]);
  const [[material], [there]] = await read();
  if (!material) return { ok: false, error: "This material no longer exists." };
  if (there) return { ok: true, newStock: material.stockG };
  if (updatePrice && !allows(permissionsOf(user), "materials", "edit")) return { ok: false, error: "You can receive this, but not change its price." };
  if (updatePrice && !paid) return { ok: false, error: "Enter the price paid to use it as the material's price." };

  const next: Partial<typeof material> = { owned: true, ...lotAfter(material, { lot, expiry }), ...(updatePrice ? priceAfter(material, { supplier, pricePerG: paid! / grams }) : {}) };
  const changed = Object.fromEntries(
    Object.entries(next).flatMap(([k, now]) => {
      const was = material[k as keyof typeof material];
      return isDeepStrictEqual(was, now) ? [] : [[k, { was, now }]];
    }),
  );
  try {
    const [[saved]] = await db.batch([
      db
        .update(ingredients)
        .set({ ...Object.fromEntries(Object.keys(changed).map((k) => [k, changed[k].now])), stockG: sql`${ingredients.stockG} + ${grams}::double precision`, updatedAt: new Date() })
        .where(eq(ingredients.id, ingredientId))
        .returning({ stockG: ingredients.stockG }),
      db.insert(stockTransactions).values({
        id: transactionId,
        ingredientId,
        type: "delivery",
        deltaG: grams,
        balanceAfterG: sql`(SELECT ${ingredients.stockG} FROM ${ingredients} WHERE ${ingredients.id} = ${ingredientId})`,
        refType: "order",
        note: "Supplier order received",
        delivery: { paid, supplier, lot, expiry, changed },
      }),
    ]);
    revalidateAll();
    return { ok: true, newStock: saved.stockG };
  } catch (err) {
    // The same delivery, sent twice at once: the line's key let only one through.
    const [[now], [line]] = await read();
    if (now && line) return { ok: true, newStock: now.stockG };
    throw err;
  }
}

/** Takes one delivery back: its grams, and what it changed on the material where nobody changed it since. */
export async function undoDelivery(transactionId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAny(["materials", "edit"], ["shopping", "edit"]);
  const already = { ok: false as const, error: "This delivery was already undone." };
  const db = getDb();
  const [line] = await db.select().from(stockTransactions).where(eq(stockTransactions.id, String(transactionId)));
  if (line?.type !== "delivery" || !line.delivery || line.delivery.undone) return already;
  const { ingredientId, deltaG, delivery } = line;
  const changed = delivery.changed ?? {};
  const column = (k: string) => ingredients[k as "supplier"];
  const still = (keys: string[]) => sql.join(keys.map((k) => sql`to_jsonb(${column(k)}) = ${JSON.stringify(changed[k].now)}::jsonb`), sql` AND `);
  const back = Object.fromEntries(
    Object.keys(changed).map((k) => {
      const untouched = still((TOGETHER.find((g) => g.includes(k)) ?? [k]).filter((g) => g in changed));
      // Back on the wishlist only when nothing else is in the bottle.
      const when = k === "owned" ? sql`${untouched} AND ${ingredients.stockG} <= ${deltaG}::double precision` : untouched;
      return [k, sql`CASE WHEN ${when} THEN ${sql.param(changed[k].was, column(k))} ELSE ${column(k)} END`];
    }),
  );
  const left = sql`GREATEST(0, ${ingredients.stockG} - ${deltaG}::double precision)`;
  const ofStock = (what: SQL) => sql<number>`(SELECT ${what} FROM ${ingredients} WHERE ${ingredients.id} = ${ingredientId})`;
  try {
    await db.batch([
      db.select({ id: stockTransactions.id }).from(stockTransactions).innerJoin(ingredients, eq(ingredients.id, stockTransactions.ingredientId)).where(eq(stockTransactions.id, line.id)).for("update"),
      // Undone meanwhile divides by zero, which undoes the whole request.
      db.execute(sql`SELECT 1 / count(*)::int FROM ${stockTransactions} WHERE ${stockTransactions.id} = ${line.id} AND ${stockTransactions.delivery}->>'undone' IS NULL`),
      db.insert(stockTransactions).values({
        id: uid(),
        ingredientId,
        type: "correction",
        deltaG: ofStock(sql`${left} - ${ingredients.stockG}`),
        balanceAfterG: ofStock(left),
        refType: "order",
        refId: line.id,
        note: "Delivery undone",
      }),
      db.update(ingredients).set({ ...back, stockG: left, updatedAt: new Date() }).where(eq(ingredients.id, ingredientId)),
      db.update(stockTransactions).set({ delivery: { ...delivery, undone: true } }).where(eq(stockTransactions.id, line.id)),
      db.delete(expenses).where(and(eq(expenses.refType, "delivery"), eq(expenses.refId, line.id))),
    ]);
  } catch (err) {
    if (/division by zero/.test(`${err} ${(err as Error).cause ?? ""}`)) return already;
    throw err;
  }
  revalidateAll();
  return { ok: true };
}

/**
 * Writes an imported table into the library.
 *
 * An imported row either updates the material it matched or creates a new one.
 * Only the fields a file actually carried are written to an existing material,
 * so importing a price list cannot blank out the notes and stock figures that
 * file knew nothing about.
 */
export async function importIngredients(rows: ImportRow[], fields: string[]) {
  await requireAccess("materials", "edit");
  if (rows.length === 0) return { created: 0, updated: 0 };
  const db = getDb();
  let created = 0;
  let updated = 0;
  const names = await loadListNames();

  for (const r of rows.map((row) => spellMaterial(row, names))) {
    const base = {
      name: r.name,
      synonym: r.synonym,
      cas: r.cas,
      maker: r.maker,
      origin: r.origin,
      type: r.type,
      family: r.family,
      note: r.note,
      impact: r.impact,
      tenacity: r.tenacity,
      dilution: r.dilution,
      ifraLimit: r.ifraLimit,
      pricePerG: r.pricePerG,
      priceOriginal: r.priceOriginal,
      priceCurrency: r.priceCurrency,
      stockG: r.stockG,
      reorderG: r.reorderG,
      owned: r.owned,
      supplier: r.supplier,
      descriptors: r.descriptors,
      tags: r.tags,
      description: r.description,
      notes: r.notes,
      updatedAt: new Date(),
    };

    if (r.id) {
      // Only the columns the file carried, so an import adds knowledge rather
      // than replacing a material with the defaults of a narrow spreadsheet.
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      for (const f of fields) {
        if (f === "name") continue; // it is the key that matched, not an edit
        patch[f] = (base as Record<string, unknown>)[f];
      }
      // Marking something a wishlist item means it has no stock, whether or
      // not the file said so.
      if (fields.includes("owned") && !r.owned) patch.stockG = 0;
      await db.update(ingredients).set(patch).where(eq(ingredients.id, r.id));
      updated++;
    } else {
      await db.insert(ingredients).values({ id: uid(), ...base });
      created++;
    }
  }

  revalidateAll();
  return { created, updated };
}

/** Makes up a working dilution: the neat material and the solvent leave the shelf, and its bottle is filled. */
export async function compoundDilution(input: { ingredientId: string; percent: number; totalG: number; solventId: string }) {
  await requireAccess("materials", "edit");
  const res = await makeDilution(input);
  if (res.ok) revalidateAll();
  return res;
}

export async function lookupBottles(ingredientId: string) {
  await requireAny(["materials", "view"], ["production", "view"]);
  return bottlesOf(ingredientId);
}

export async function saveBottleLeft(ingredientId: string, percent: number, leftG: number) {
  await requireAccess("materials", "edit");
  const res = await setBottleLeft(ingredientId, percent, leftG);
  if (res.ok) revalidateAll();
  return res;
}

/**
 * Records a strength against the material it belongs to.
 *
 * A dilution made up at the bench is a fact about the bottle on the shelf, not
 * about the formula that prompted it, so it is kept with the material and is
 * there the next time anything doses it.
 */
export async function addMaterialDilution(ingredientId: string, percent: number) {
  await requireAccess("materials", "edit");
  if (!ingredientId || !Number.isFinite(percent) || percent <= 0 || percent > 100) return;
  const db = getDb();
  const rows = await db.select().from(ingredients).where(eq(ingredients.id, ingredientId));
  const material = rows[0];
  if (!material) return;
  const rounded = Number(percent.toFixed(2));
  if (material.dilutions.includes(rounded)) return;
  await db
    .update(ingredients)
    .set({
      dilutions: [...material.dilutions, rounded].sort((a, b) => b - a),
      updatedAt: new Date(),
    })
    .where(eq(ingredients.id, ingredientId));
  revalidateAll();
}

/* ------------------------------------------------------------------ accords */

export async function saveAccord(formData: FormData) {
  await requireAccess("accords", "edit");
  const id = str(formData.get("id"));
  const rawVersion = formData.get("version");
  const row = {
    name: str(formData.get("name")),
    family: str(formData.get("family")) || "woody",
    classification: str(formData.get("classification")) || "Original",
    status: str(formData.get("status")) || "concept",
    version: rawVersion ? parseInt(str(rawVersion), 10) : 1,
    parentId: nullable(formData.get("parentId")),
    components: jsonList(formData.get("components"), ComponentList) as Component[],
    sourceName: nullable(formData.get("sourceName")),
    sourceUrl: nullable(formData.get("sourceUrl")),
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  };
  const [saved] = id
    ? await getDb().update(accords).set(sentOnly(row, formData)).where(and(eq(accords.id, id), eq(accordVersion, str(formData.get("rev"))))).returning(accordColumns)
    : await getDb().insert(accords).values({ ...row, id: uid() }).returning(accordColumns);
  if (!saved) return changedMeanwhile("accord");
  revalidateAll();
  return { ok: true as const, saved };
}

export async function branchAccord(formData: FormData) {
  await requireAccess("accords", "edit");
  const db = getDb();
  const parentId = str(formData.get("id"));
  const a = await db.query.accords.findFirst({ where: eq(accords.id, parentId) });
  if (!a) throw new Error("Accord not found");

  const id = uid();
  const row = {
    ...a,
    id,
    version: a.version + 1,
    parentId,
    status: "trial",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await db.insert(accords).values(row);
  revalidateAll();
  redirect(`/accords/${id}`);
}

export async function deleteAccord(formData: FormData) {
  await requireAccess("accords", "full");
  await getDb().update(accords).set({ deletedAt: new Date() }).where(eq(accords.id, str(formData.get("id"))));
  revalidateAll();
}

/* ----------------------------------------------------------------- formulas */

export async function saveFormula(formData: FormData) {
  await requireAccess("formulas", "edit");
  const existingId = str(formData.get("id"));
  const row = {
    name: str(formData.get("name")),
    code: nullable(formData.get("code")),
    version: num(formData.get("version"), 1),
    parentId: nullable(formData.get("parentId")),
    status: str(formData.get("status")) || "concept",
    classification: str(formData.get("classification")) || "Original",
    concentration: num(formData.get("concentration"), 20),
    components: jsonList(formData.get("components"), ComponentList) as Component[],
    brief: nullable(formData.get("brief")),
    sourceName: nullable(formData.get("sourceName")),
    sourceUrl: nullable(formData.get("sourceUrl")),
    notes: nullable(formData.get("notes")),
    updatedAt: new Date(),
  };
  if (existingId) return updateFormula(existingId, formData, sentOnly(row, formData));
  const id = uid();
  await getDb().insert(formulas).values({ ...row, id });
  revalidateAll();
  // A brand new formula goes straight to its bench.
  redirect(`/formulas/${id}`);
}

/** Writes to a formula only while it is still the version the page was opened with. */
async function updateFormula(id: string, formData: FormData, set: Partial<typeof formulas.$inferInsert>) {
  const [saved] = await getDb()
    .update(formulas)
    .set(set)
    .where(and(eq(formulas.id, id), eq(formulaVersion, str(formData.get("rev")))))
    .returning(formulaListColumns);
  if (!saved) return changedMeanwhile("formula");
  revalidateAll();
  revalidatePath(`/formulas/${id}`);
  return { ok: true as const, saved };
}

/**
 * Saves only the written part of a formula — its name, code, brief and notes.
 *
 * The brief panel sits beside a bench the user may have been editing. Posting
 * the whole formula from that panel would carry the components and
 * concentration of the page as it was first rendered, silently undoing every
 * unsaved change made at the bench. This writes the four fields it owns.
 */
export async function saveFormulaMeta(formData: FormData) {
  await requireAccess("formulas", "edit");
  return updateFormula(str(formData.get("id")), formData, { ...formulaMetaPatch(formData), updatedAt: new Date() });
}

/** Branches a formula into the next version, preserving lineage. */
export async function branchFormula(formData: FormData) {
  await requireAccess("formulas", "edit");
  const sourceId = str(formData.get("id"));
  const db = getDb();
  const rows = await db.select().from(formulas).where(eq(formulas.id, sourceId));
  const src = rows[0];
  if (!src) return;
  const id = uid();
  await db.insert(formulas).values({
    ...src,
    id,
    version: src.version + 1,
    parentId: src.id,
    status: "trial",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  revalidateAll();
  redirect(`/formulas/${id}`);
}

export async function deleteFormula(formData: FormData) {
  await requireAccess("formulas", "full");
  const id = str(formData.get("id"));
  // Stock stays as it is: the batches keep their records and really used their
  // materials. Only deleting a batch gives its materials back.
  await getDb().update(formulas).set({ deletedAt: new Date() }).where(eq(formulas.id, id));
  revalidateAll();
  redirect("/formulas");
}

/**
 * Moves one formula to the accords, or one accord to the formulas, and returns
 * its new id. The original goes to Deleted with its evaluations, batches and
 * attachments, and anything made with it keeps working. Taking the original
 * first means a second click finds nothing to move, so it never makes two.
 */
async function moveItem(from: "formulas" | "accords", id: string): Promise<string | null> {
  const db = getDb();
  const now = new Date();
  const newId = uid();
  const table = from === "formulas" ? formulas : accords;
  const shared = (r: typeof formulas.$inferSelect | typeof accords.$inferSelect) => ({
    id: newId, name: r.name, classification: r.classification || "Original", status: r.status, version: r.version,
    sourceName: r.sourceName, sourceUrl: r.sourceUrl, components: r.components, notes: r.notes, createdAt: r.createdAt, updatedAt: now,
  });
  try {
    if (from === "formulas") {
      const [f] = await db.update(formulas).set({ deletedAt: now }).where(and(eq(formulas.id, id), isNull(formulas.deletedAt))).returning();
      if (!f) return null;
      await db.insert(accords).values({ ...shared(f), family: "woody", description: f.description || f.brief });
    } else {
      const [a] = await db.update(accords).set({ deletedAt: now }).where(and(eq(accords.id, id), isNull(accords.deletedAt))).returning();
      if (!a) return null;
      await db.insert(formulas).values({ ...shared(a), description: a.description });
    }
  } catch (err) {
    // The new one was not made, so the original must not stay deleted.
    await db.update(table).set({ deletedAt: null }).where(and(eq(table.id, id), eq(table.deletedAt, now)));
    throw err;
  }
  return newId;
}

export async function convertFormulaToAccord(formData: FormData) {
  await requireAccess("formulas", "full");
  await requireAccess("accords", "edit");
  const newId = await moveItem("formulas", str(formData.get("id")));
  revalidateAll();
  redirect(newId ? `/accords/${newId}` : "/accords");
}

export async function convertAccordToFormula(formData: FormData) {
  await requireAccess("accords", "full");
  await requireAccess("formulas", "edit");
  const newId = await moveItem("accords", str(formData.get("id")));
  revalidateAll();
  redirect(newId ? `/formulas/${newId}` : "/formulas");
}

/** Makes a separate copy of a formula or accord and opens it. Its evaluations, batches and attachments stay with the original. */
export async function duplicateItem(formData: FormData) {
  await requireAccess(moduleOf(formData.get("type")), "edit");
  const id = str(formData.get("id"));
  const type = str(formData.get("type"));
  const isAccord = type === "accord";
  // The guard was for this type's module, so any other type must not end up copying a formula.
  if (!isAccord && type !== "formula") throw new Error("Record not found");
  const table = isAccord ? accords : formulas;
  const db = getDb();
  const [[src], names] = await Promise.all([
    db.select().from(table).where(and(eq(table.id, id), isNull(table.deletedAt))),
    db.select({ name: table.name }).from(table).where(isNull(table.deletedAt)),
  ]);
  if (!src) throw new Error(`${isAccord ? "Accord" : "Formula"} not found`);

  const copy = copyOf(src, uid(), names.map((n) => n.name), new Date());
  await db.insert(table).values(copy);
  revalidateAll();
  redirect(`/${isAccord ? "accords" : "formulas"}/${copy.id}`);
}

/* -------------------------------------------------------------- evaluations */

export async function saveEvaluation(formData: FormData) {
  await requireAccess("evaluations", "edit");
  const id = str(formData.get("id")) || uid();
  const row = {
    id,
    formulaId: str(formData.get("formulaId")),
    date: str(formData.get("date")) || new Date().toISOString().slice(0, 10),
    timepoint: num(formData.get("timepoint")),
    substrate: str(formData.get("substrate")) || "blotter",
    rating: num(formData.get("rating"), 5),
    impression: str(formData.get("impression")),
    action: nullable(formData.get("action")),
  };
  await getDb()
    .insert(evaluations)
    .values(row)
    .onConflictDoUpdate({ target: evaluations.id, set: row });
  revalidateAll();
  revalidatePath(`/formulas/${row.formulaId}`);
}

export async function saveAccordEvaluation(formData: FormData) {
  await requireAccess("evaluations", "edit");
  const id = str(formData.get("id")) || uid();
  const row = {
    id,
    accordId: str(formData.get("accordId")),
    date: str(formData.get("date")) || new Date().toISOString().slice(0, 10),
    timepoint: num(formData.get("timepoint")),
    substrate: str(formData.get("substrate")) || "blotter",
    rating: num(formData.get("rating"), 5),
    impression: str(formData.get("impression")),
    action: nullable(formData.get("action")),
  };
  await getDb()
    .insert(accordEvaluations)
    .values(row)
    .onConflictDoUpdate({ target: accordEvaluations.id, set: row });
  revalidateAll();
  revalidatePath(`/accords/${row.accordId}`);
}

export async function deleteEvaluation(formData: FormData) {
  await requireAccess("evaluations", "full");
  await getDb().delete(evaluations).where(eq(evaluations.id, str(formData.get("id"))));
  revalidateAll();
}

export async function deleteEvaluationDirect(id: string) {
  await requireAccess("evaluations", "full");
  await getDb().delete(evaluations).where(eq(evaluations.id, id));
  revalidateAll();
  return { ok: true };
}

export async function deleteAccordEvaluation(formData: FormData) {
  await requireAccess("evaluations", "full");
  await getDb().delete(accordEvaluations).where(eq(accordEvaluations.id, str(formData.get("id"))));
  revalidateAll();
}

export async function deleteAccordEvaluationDirect(id: string) {
  await requireAccess("evaluations", "full");
  await getDb().delete(accordEvaluations).where(eq(accordEvaluations.id, id));
  revalidateAll();
  return { ok: true };
}

export async function restoreEvaluation(input: unknown) {
  await requireAccess("evaluations", "full");
  const item = RestoredEvaluation.parse(input);
  const db = getDb();
  await db.insert(evaluations).values(item).onConflictDoUpdate({ target: evaluations.id, set: item });
  revalidateAll();
  return { ok: true };
}

export async function restoreAccordEvaluation(input: unknown) {
  await requireAccess("evaluations", "full");
  const item = RestoredAccordEvaluation.parse(input);
  const db = getDb();
  await db.insert(accordEvaluations).values(item).onConflictDoUpdate({ target: accordEvaluations.id, set: item });
  revalidateAll();
  return { ok: true };
}

/* ------------------------------------------------------------------ batches */

/** Refuses a batch over an IFRA limit that nobody confirmed. The screen asks first; this is for one that did not know. */
async function overLimit(components: Component[], concentration: number): Promise<{ ok: false; error: string; overLimit: true } | null> {
  const db = getDb();
  const [allIngredients, allAccords] = await Promise.all([db.select().from(ingredients), db.select().from(accords)]);
  const { over } = batchIfra(analyseFormula(components, allIngredients, allAccords, { concentration }));
  if (over.length === 0) return null;
  return { ok: false, overLimit: true, error: `Over the IFRA limit at ${concentration}%: ${over.map((f) => f.name).join(", ")}. Nothing was recorded. Tick the box to record it anyway.` };
}

/** The recipe and prices as they are now, to keep with a batch. */
async function recordNow(formula: { name: string; version: number; components: Component[] }, alcoholPricePerG: number, readings?: Reading[]) {
  const db = getDb();
  const [allIngredients, allAccords, rates] = await Promise.all([db.select().from(ingredients), db.select().from(accords), savedRates()]);
  return batchRecord({ formula, ingredients: allIngredients, accords: allAccords, alcoholPricePerG, rates, readings });
}

/** A refusal comes back as words for the form. Thrown, production would hide them and the form would be lost. */
export async function saveBatch(formData: FormData): Promise<{ ok: true } | { ok: false; error: string; overLimit?: boolean }> {
  await requireAccess("production", "edit");
  const db = getDb();
  const id = uid();

  const formulaId = str(formData.get("formulaId"));
  const volumeMl = num(formData.get("volumeMl"), 50);
  const concentration = num(formData.get("concentration"), 20);
  const density = num(formData.get("density"), 0.87);
  const units = num(formData.get("units"), 1);
  if (!realAmounts(volumeMl, concentration, density, units) || !Number.isInteger(units)) {
    return { ok: false, error: "Volume, concentration, density and units cannot be below 0, and units must be a whole number." };
  }
  const [formula] = await db.select().from(formulas).where(eq(formulas.id, formulaId));
  if (!formula) return { ok: false, error: "Formula not found. Choose another one." };
  const refused = str(formData.get("overLimitOk")) === "1" ? null : await overLimit(formula.components, concentration);
  if (refused) return refused;
  const compoundG = batchCompoundMass({ volumeMl, density, concentration, units });

  const appSettings = await getSettings();
  let deductions: Movement[];
  try {
    deductions =
      str(formData.get("skipStock")) === "1"
        ? []
        : await computeBatchDraw(formulaId, compoundG, appSettings.alcoholPricePerG, Math.max(0, volumeMl * density * units - compoundG));
  } catch (err) {
    if (err instanceof Error && err.message === BAD_LINE) return { ok: false, error: BAD_LINE };
    throw err;
  }

  const date = str(formData.get("date")) || new Date().toISOString().slice(0, 10);
  const row = {
    id,
    formulaId,
    code: str(formData.get("code")) || (await nextBatchCode("production", date)),
    date,
    volumeMl,
    concentration,
    density,
    packagingCost: num(formData.get("packagingCost")),
    units,
    deductions,
    made: await recordNow(formula, appSettings.alcoholPricePerG),
    notes: nullable(formData.get("notes")),
  };
  const price = deductions.reduce((sum, d) => sum + (d.cost ?? 0), 0);
  // The batch also appears under Inspired oils, with its own details, so it
  // can be costed and labelled like a bought oil.
  const oil = batchOilRecord({
    batch: { id, code: row.code, date: row.date, volumeMl, concentration, units },
    formula: { name: formula.name || "Formula", version: formula.version },
    compoundG,
    materialCost: price,
  });
  // A name typed with the batch is what its labels print.
  const internalName = str(formData.get("internalName")).slice(0, 120);
  const named = internalName ? { internalName } : {};
  // One transaction: the batch, its oil and the stock it takes are all written, or nothing is.
  await db.batch([
    db.insert(batches).values(row),
    db.insert(inspiredOils).values({ ...oil.insert, ...named }),
    ...batchDraw(id, deductions, `Production draw for batch ${row.code}`),
  ]);
  revalidateAll();
  return { ok: true };
}

/**
 * Corrects a recorded batch. Stock moves only when its size changes, and then
 * by its own stored draw at the new size: the formula may have changed since,
 * and what it was made from, and at which prices, stays as recorded.
 */
export async function updateBatch(formData: FormData): Promise<{ ok: true } | { ok: false; error: string; overLimit?: boolean }> {
  await requireAccess("production", "edit");
  const db = getDb();
  const id = str(formData.get("id"));
  const code = str(formData.get("code"));
  if (!code) return { ok: false, error: "Enter a batch code." };
  const figure = (name: string) => num(formData.get(name));
  let size: BatchSize = { volumeMl: figure("volumeMl"), concentration: figure("concentration"), density: figure("density"), units: figure("units") };
  if (!Object.values(size).every((n) => n > 0) || !Number.isInteger(size.units)) {
    return { ok: false, error: "Volume, concentration and density must be above 0, and units a whole number of 1 or more." };
  }
  if (size.concentration > 100) return { ok: false, error: "The strength cannot be above 100%." };
  const oilId = `batch-${id}`;
  const [[prior], [oilNow]] = await Promise.all([
    db.select().from(batches).where(eq(batches.id, id)),
    db.select({ concentrateOnly: inspiredOils.concentrateOnly }).from(inspiredOils).where(eq(inspiredOils.id, oilId)),
  ]);
  const [formula] = prior ? await db.select().from(formulas).where(eq(formulas.id, prior.formulaId)) : [];
  if (!prior || !formula) return { ok: false, error: "This batch no longer exists." };

  const moved = await bottlesMoved("batch", id);
  if (size.units < moved) return { ok: false, error: lotTooSmall(moved) };

  const weighed = isWeighed(prior, oilNow);
  if (weighed) size = splitWeighed(prior, size.units);
  if (size.concentration !== prior.concentration && str(formData.get("overLimitOk")) !== "1") {
    const refused = await overLimit(formula.components, size.concentration);
    if (refused) return refused;
  }

  const resized = !weighed && sizeChanged(prior, size);
  const compoundG = batchCompoundMass(size);
  let deductions: Movement[] = prior.deductions;
  if (resized && deductions.length > 0) {
    if (batchCompoundMass(prior) > 0) {
      const [library, bottles] = await Promise.all([db.select().from(ingredients), db.select().from(dilutionBottles)]);
      deductions = resizeDraw(prior, size, library, bottles);
    } else {
      // Recorded at no size at all, so there is nothing to make larger.
      try {
        deductions = await computeBatchDraw(formula.id, compoundG, (await getSettings()).alcoholPricePerG, Math.max(0, size.volumeMl * size.density * size.units - compoundG));
      } catch (err) {
        if (err instanceof Error && err.message === BAD_LINE) return { ok: false, error: BAD_LINE };
        throw err;
      }
    }
  }
  const moves = resized && prior.deductions.length > 0;

  const date = str(formData.get("date")) || prior.date;
  const row = { code, date, ...size, packagingCost: figure("packagingCost"), notes: nullable(formData.get("notes")), ...(moves ? { deductions } : {}) };
  const oil = batchOilRecord({
    batch: { id, code, date, ...size, volumeMl: Number(size.volumeMl.toFixed(1)) },
    formula: { name: formula.name || "Formula", version: prior.made?.version ?? formula.version },
    compoundG,
    materialCost: deductions.reduce((sum, d) => sum + (d.cost ?? 0), 0),
  });
  const { name, description, date: madeOn, quantity, price, concentratePercent } = oil.update;
  const words = { name, description, date: madeOn };
  // A weighed batch's oil is bottled on its own page, at its own strength.
  const oilRow = weighed
    ? { insert: { ...oil.insert, concentrateOnly: true, concentratePercent: formula.concentration }, set: { ...words, concentrateOnly: true } }
    : { insert: { ...oil.insert, targetVolume: size.volumeMl }, set: resized ? { ...words, quantity, targetVolume: size.volumeMl, concentratePercent, ...(moves ? { price } : {}) } : words };
  try {
    await db.batch([
      lockBatch(id),
      // An older copy divides by zero, which undoes the whole request: a second press never moves stock again.
      db.execute(sql`SELECT 1 / count(*)::int FROM ${batches} WHERE ${batches.id} = ${id} AND ${batchVersion} = ${str(formData.get("rev"))}`),
      ...(moves ? returnMoves(prior, `Reversal for updated batch ${prior.code}`) : []),
      db.update(batches).set(row).where(eq(batches.id, id)),
      lotHolds("batch", id),
      db.insert(inspiredOils).values(oilRow.insert).onConflictDoUpdate({ target: inspiredOils.id, set: oilRow.set }),
      ...(moves ? batchDraw(id, deductions, `Production draw for batch ${code}`) : []),
    ]);
  } catch (err) {
    if (failedCheck(err)) {
      const now = await bottlesMoved("batch", id);
      return size.units < now ? { ok: false, error: lotTooSmall(now) } : changedMeanwhile("batch");
    }
    throw err;
  }
  revalidateAll();
  return { ok: true };
}

/** An oil's internal name alone, from its label dialog. Blank clears it. */
export async function saveOilInternalName(oilId: string, internalName: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAccess("oils", "edit");
  const updated = await getDb()
    .update(inspiredOils)
    .set({ internalName: internalName.trim().slice(0, 120) || null, updatedAt: new Date() })
    .where(and(eq(inspiredOils.id, oilId), isNull(inspiredOils.deletedAt)))
    .returning({ id: inspiredOils.id });
  if (!updated.length) return { ok: false, error: "This oil is in Deleted or no longer exists." };
  revalidateAll();
  return { ok: true };
}

/**
 * Names a recorded batch's perfume: the internal name on the oil the batch
 * wrote, the first place its labels look. Blank clears it.
 */
export async function saveBatchInternalName(batchId: string, internalName: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAccess("production", "edit");
  const db = getDb();
  const name = internalName.trim().slice(0, 120) || null;
  const oilId = `batch-${batchId}`;
  const updated = await db
    .update(inspiredOils)
    .set({ internalName: name, updatedAt: new Date() })
    .where(and(eq(inspiredOils.id, oilId), isNull(inspiredOils.deletedAt)))
    .returning({ id: inspiredOils.id });
  if (!updated.length) {
    const [oil] = await db.select({ id: inspiredOils.id }).from(inspiredOils).where(eq(inspiredOils.id, oilId));
    if (oil) return { ok: false, error: "This batch's oil is in Deleted. Restore it there first." };
    // A batch recorded before batches wrote an oil: write it now.
    const [b] = await db.select().from(batches).where(eq(batches.id, batchId));
    if (!b) return { ok: false, error: "This batch no longer exists." };
    const [f] = await db.select().from(formulas).where(eq(formulas.id, b.formulaId));
    const rec = batchOilRecord({
      batch: { id: b.id, code: b.code, date: b.date, volumeMl: b.volumeMl, concentration: b.concentration, units: b.units },
      formula: { name: f?.name || "Formula", version: f?.version },
      compoundG: batchCompoundMass({ volumeMl: b.volumeMl, density: b.density, concentration: b.concentration, units: b.units }),
      materialCost: b.deductions.reduce((sum, d) => sum + (d.cost ?? 0), 0),
    });
    await db.insert(inspiredOils).values({ ...rec.insert, internalName: name });
  }
  revalidateAll();
  return { ok: true };
}

/** Marks a batch as bottled, so the dashboard stops reminding of it, or takes that back. Stock is not touched. */
export async function setBatchDone(id: string, done: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAccess("production", "edit");
  const updated = await getDb()
    .update(batches)
    .set({ doneOn: done === true ? new Date().toISOString().slice(0, 10) : null })
    .where(eq(batches.id, String(id)))
    .returning({ id: batches.id });
  if (!updated.length) return { ok: false, error: "This batch no longer exists." };
  revalidateAll();
  return { ok: true };
}

/**
 * Gives back what a stored batch took. It locks the batch first and needs it to
 * be there still, so sent with the write that follows it returns stock once.
 */
const returnBatch = (batch: { id: string; deductions: Movement[] }, note: string) => [lockBatch(batch.id), ...returnMoves(batch, note)] as const;
const lockBatch = (id: string) => getDb().select({ id: batches.id }).from(batches).where(eq(batches.id, id)).for("update");
const returnMoves = (batch: { id: string; deductions: Movement[] }, note: string) =>
  stockMoves(batch.deductions, 1, { type: "reversal", refType: "batch", refId: batch.id, note }, sql`EXISTS (SELECT 1 FROM ${batches} AS r WHERE r.id = ${batch.id})`);

/** Deleting a batch returns what it consumed and moves it to Deleted items. One whose bottles are on orders, or were given away, is kept. */
async function removeBatch(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const [batch] = await db.select().from(batches).where(eq(batches.id, id));
  try {
    if (batch) await db.batch([...returnBatch(batch, `Reversal on deleted batch ${batch.code}`), keepDeleted("batch", id), db.delete(batches).where(eq(batches.id, id)), lotUnused("batch", id)]);
  } catch (err) {
    if (failedCheck(err)) return { ok: false, error: LOT_IN_USE };
    throw err;
  }
  revalidateAll();
  return { ok: true };
}

export async function deleteBatch(formData: FormData) {
  await requireAccess("production", "full");
  const res = await removeBatch(str(formData.get("id")));
  if (!res.ok) throw new Error(res.error);
}

export async function deleteBatchDirect(id: string) {
  await requireAccess("production", "full");
  return removeBatch(id);
}

export async function restoreBatch(input: unknown) {
  await requireAccess("production", "full");
  const batchData = RestoredBatch.parse(input);
  const db = getDb();
  const insert = db.insert(batches).values({
    id: batchData.id,
    formulaId: batchData.formulaId,
    code: batchData.code,
    date: batchData.date,
    volumeMl: batchData.volumeMl,
    concentration: batchData.concentration,
    density: batchData.density ?? 0.87,
    packagingCost: batchData.packagingCost ?? 0,
    units: batchData.units ?? 1,
    deductions: batchData.deductions ?? [],
    made: batchData.made ?? null,
    doneOn: batchData.doneOn ?? null,
    notes: batchData.notes,
  });
  await db.batch([insert, forgetDeleted(batchData.id), ...batchDraw(batchData.id, batchData.deductions ?? [], `Production draw for restored batch ${batchData.code}`)]);
  revalidateAll();
  return { ok: true };
}

/**
 * Creates a bare material so an import can proceed. Everything but the name is
 * a placeholder the user is expected to correct — the alternative is losing the
 * line entirely, which is worse.
 */
export async function createQuickIngredient(
  input:
    | string
    | {
        name: string;
        cas?: string | null;
        dilution?: number | null;
        comment?: string | null;
      },
): Promise<string> {
  await requireAccess("materials", "edit");
  const data = typeof input === "string" ? { name: input } : input;
  const id = uid();
  await getDb().insert(ingredients).values({
    id,
    name: data.name.trim() || "Untitled material",
    cas: data.cas?.trim() || null,
    owned: false, // Wishlist: imported missing material is not owned yet
    stockG: 0,
    dilution:
      data.dilution && Number.isFinite(data.dilution) && data.dilution > 0 && data.dilution <= 100
        ? data.dilution
        : 100,
    notes:
      "Created by an import as wishlist — check note, family, dilution and price." +
      (data.comment ? ` (${data.comment})` : ""),
  });
  revalidateAll();
  return id;
}

const ImportedLine = z.object({
  key: z.string(),
  name: z.string().max(300),
  cas: z.string().max(40).optional(),
  parts: z.number().positive().finite(),
  dilution: z.number().positive().max(100),
  comment: z.string().max(1000).optional(),
  refId: z.string().min(1),
  confidence: z.enum(["exact", "close", "weak", "none"]),
});

/** Saves an imported formula or accord with the materials it adds to the wishlist. All of it is written, or none. */
export async function importComposition(input: { target: "formula" | "accord"; name: string; lines: unknown[] }): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  await requireAccess(moduleOf(input.target), "edit");
  if (input.target !== "accord" && input.target !== "formula") return { ok: false, error: "Choose a formula or an accord to import into." };
  const parsed = z.array(ImportedLine).min(1).max(500).safeParse(input.lines);
  if (!parsed.success) return { ok: false, error: "A line is missing its amount or material. Check the lines and try again." };
  const { materials, components } = planImport(parsed.data, uid);
  const id = uid();
  const name = str(input.name) || "Imported composition";
  const db = getDb();
  const composition =
    input.target === "accord"
      ? db.insert(accords).values({ id, name, family: "woody", components })
      : db.insert(formulas).values({ id, name, version: 1, status: "concept", concentration: 20, brief: "Imported composition.", components });
  try {
    if (materials.length > 0) {
      await db.batch([
        db.insert(ingredients).values(
          materials.map((m) => ({
            id: m.id,
            name: m.name,
            cas: m.cas,
            owned: false, // Wishlist: an imported missing material is not owned yet
            stockG: 0,
            dilution: m.dilution,
            notes: "Created by an import as wishlist — check note, family, dilution and price." + (m.comment ? ` (${m.comment})` : ""),
          })),
        ),
        composition,
      ]);
    } else await composition;
  } catch (err) {
    console.error("importComposition failed:", err);
    return { ok: false, error: "It could not be saved, and nothing was added. Try again." };
  }
  revalidateAll();
  return { ok: true, path: `/${input.target === "accord" ? "accords" : "formulas"}/${id}` };
}

/** Looked up on demand by the material editor. */
export async function lookupWhereUsed(ingredientId: string) {
  const user = await requireAccess("materials", "view");
  return visibleUse(permissionsOf(user), await whereUsedQuery(ingredientId));
}

export type WeighRecordInput = {
  formulaId: string;
  batchCode?: string;
  targetG: number;
  actualG: number;
  skipStock?: boolean;
  /** Somebody saw that it is over an IFRA limit and records it anyway. */
  overLimitOk?: boolean;
  notes?: string;
  readings?: {
    refId: string;
    kind: "ingredient" | "accord";
    dilution?: number | null;
    targetG: number;
    actualG: number;
  }[];
};

export async function recordWeighBatch(data: WeighRecordInput) {
  await requireAccess("production", "edit");
  if (!realAmounts(data.targetG, data.actualG) || !(data.readings ?? []).every((r) => realAmounts(r.actualG, r.dilution ?? 100))) {
    return { ok: false, error: "A weight or a strength is below 0 or is not a number. Correct it and record again." };
  }
  const db = getDb();
  const fRows = await db.select().from(formulas).where(eq(formulas.id, data.formulaId));
  const formula = fRows[0];
  if (!formula) return { ok: false, error: "Formula not found" };
  // Judged on what went on the scale, at the strength the formula is meant to be bottled at.
  const refused = data.overLimitOk ? null : await overLimit(data.readings?.length ? weighedComponents(data.readings) : formula.components, formula.concentration);
  if (refused) return refused;

  const id = uid();
  const todayStr = new Date().toISOString().slice(0, 10);
  const code = data.batchCode?.trim() || (await nextBatchCode("production", todayStr));

  let deductions: Movement[] = [];
  const appSettings = await getSettings();

  if (!data.skipStock) {
    const allIngredients = await db.select().from(ingredients);
    const allAccords = await db.select().from(accords);
    const ingMap = new Map(allIngredients.map((i) => [i.id, i]));
    const accordMap = new Map(allAccords.map((a) => [a.id, a]));

    if (data.readings && data.readings.length > 0) {
      const doses: Dose[] = [];
      for (const r of data.readings) {
        if (r.kind === "ingredient") {
          doses.push({ ingredientId: r.refId, dilution: r.dilution ?? ingMap.get(r.refId)?.dilution ?? 100, grams: r.actualG });
        } else if (r.kind === "accord") {
          const accord = accordMap.get(r.refId);
          if (accord) {
            const analysis = analyseFormula(accord.components, allIngredients, allAccords, {
              concentration: 100,
            });
            for (const { line, grams } of scaleToMass(analysis, r.actualG)) {
              doses.push({ ingredientId: line.ingredient.id, dilution: line.dilution, grams });
            }
          }
        }
      }
      deductions = await drawFor(doses, allIngredients);
    } else {
      deductions = await computeBatchDraw(data.formulaId, data.actualG, appSettings.alcoholPricePerG);
    }
  }

  const batchRow = {
    id,
    formulaId: data.formulaId,
    code,
    date: todayStr,
    // Only the concentrate goes on the scale: all of what was weighed is compound, and no alcohol is in it yet.
    volumeMl: Number((data.actualG / 0.87).toFixed(3)),
    concentration: 100,
    density: 0.87,
    packagingCost: 0,
    units: 1,
    deductions,
    made: await recordNow(formula, appSettings.alcoholPricePerG, data.readings),
    notes:
      data.notes ||
      `Weighed on bench scale. Target: ${data.targetG.toFixed(3)}g, Actual: ${data.actualG.toFixed(3)}g`,
  };

  const price = deductions.reduce((sum, d) => sum + (d.cost ?? 0), 0);
  const oil = batchOilRecord({
    batch: { id, code, date: todayStr, volumeMl: Number(batchRow.volumeMl.toFixed(1)), concentration: batchRow.concentration, units: batchRow.units },
    formula: { name: formula.name, version: formula.version },
    compoundG: data.actualG,
    materialCost: price,
  });
  // Its bottling, and the alcohol for it, is recorded on the oil, which starts from the strength the formula is meant for.
  const toBottle = { concentrateOnly: true, concentratePercent: formula.concentration };
  await db.batch([
    db.insert(batches).values(batchRow),
    db
      .insert(inspiredOils)
      .values({ ...oil.insert, ...toBottle })
      .onConflictDoUpdate({ target: inspiredOils.id, set: { ...oil.update, ...toBottle } }),
    ...batchDraw(id, deductions, `Weigh bench batch ${code}`),
  ]);

  revalidateAll();
  return { ok: true, batchId: id, batchCode: code, deductionsCount: deductions.length };
}

export async function lookupStockTransactions(ingredientId: string, limit = 50) {
  const user = await requireAccess("materials", "view");
  const p = permissionsOf(user);
  const rows = await listStockTransactions(ingredientId, limit);
  // The note on a movement names the batch or the oil it was for.
  const hidden = (refType: string | null) => (refType === "batch" && !allows(p, "production", "view")) || (refType === "oil_run" && !mayName(p, "oils"));
  // A bottling's note has the oil's name in it, and an in-house oil's name gives away its formula and batch.
  const runIds = allows(p, "production", "view") ? [] : rows.flatMap((t) => (t.refType === "oil_run" && t.refId && !hidden(t.refType) ? [t.refId] : []));
  const runs = runIds.length ? await getDb().select({ id: inspiredOilRuns.id, oilId: inspiredOilRuns.inspiredOilId }).from(inspiredOilRuns).where(inArray(inspiredOilRuns.id, runIds)) : [];
  const unnamed = (t: { refId: string | null; note: string | null }) => {
    if (!t.refId || !runIds.includes(t.refId) || runs.some((r) => r.id === t.refId && !isBatchOil(r.oilId))) return t.note;
    return /^Reversal on undone bottling run /.test(t.note ?? "") ? t.note : (/^Bottling \S+ × \S+ ml(?= of )/.exec(t.note ?? "")?.[0] ?? null);
  };
  return rows.map((t) => (hidden(t.refType) ? { ...t, refId: null, note: null } : { ...t, note: unnamed(t) }));
}

/* -------------------------------------------------------------------- rates */

/**
 * Pins a conversion rate by hand. A hand-set rate is never overwritten by the
 * feed, because a real invoice beats a mid-market figure: what a supplier
 * actually charged, card fee and all, is the true cost of the material.
 */
export async function saveManualRate(formData: FormData): Promise<boolean> {
  await requireAccess("settings", "edit");
  const code = str(formData.get("code")).toUpperCase();
  const rate = num(formData.get("aedPerUnit"));
  if (code === BASE || !(code in FALLBACK_RATES) || !(rate > 0) || !Number.isFinite(rate)) return false;
  await setManualRate(code, rate);
  revalidateAll();
  revalidatePath("/settings");
  return true;
}

/** Drops the override and lets the feed set this rate again. */
export async function clearRateOverride(formData: FormData) {
  await requireAccess("settings", "edit");
  const code = str(formData.get("code")).toUpperCase();
  if (!code) return;
  await clearManualRate(code);
  // The next read has no cached row for this code, so it refetches.
  await getRates();
  revalidateAll();
  revalidatePath("/settings");
}

/* ----------------------------------------------------------------- settings */

export async function saveSettings(formData: FormData) {
  const user = await requireAccess("settings", "edit");
  const db = getDb();
  const current = await db.select().from(settings).limit(1).then(r => r[0] || {});

  // The browser is never sent a saved provider key, so the field arrives blank
  // unless a new one was typed. Blank keeps what is stored; the checkbox clears.
  // Keys and the model are the superadmin's: anybody else's save keeps them.
  const providerKey = (field: "googleApiKey" | "openaiApiKey" | "anthropicApiKey", clearField: string) => {
    if (!isOwner(user)) return current[field];
    if (str(formData.get(clearField)) === "1") return "";
    const typed = str(formData.get(field));
    const value = typed === "" ? (current[field] ?? "") : typed;
    // Store sealed (AES-GCM). A value that is already sealed is kept as-is; a newly
    // typed one, or a kept legacy plaintext one, is sealed now.
    return value && openSecret(value, "atelier-apikey") === null ? sealSecret(value, "atelier-apikey") : value;
  };
  
  const row = {
    id: "settings",
    alcoholPricePerG: formData.has("alcoholPricePerG") ? num(formData.get("alcoholPricePerG"), 0.012) : current.alcoholPricePerG,
    macerationDays: formData.has("macerationDays") ? num(formData.get("macerationDays"), 28) : current.macerationDays,
    maturationDays: formData.has("maturationDays") ? num(formData.get("maturationDays"), 14) : current.maturationDays,
    lotPrefix: formData.has("lotPrefix") ? formData.get("lotPrefix")?.toString() : current.lotPrefix,
    lotNextNumber: formData.has("lotNextNumber") ? num(formData.get("lotNextNumber"), 1000) : current.lotNextNumber,
    productionCode: formData.has("productionCode") ? codeFormat("production", formData.get("productionCode")) : current.productionCode,
    oilCode: formData.has("oilCode") ? codeFormat("oil", formData.get("oilCode")) : current.oilCode,
    labelFormat: formData.has("labelFormat") ? labelFormat(formData.get("labelFormat")) : current.labelFormat,
    printFontId: formData.has("printFontId") ? formData.get("printFontId")?.toString() || null : current.printFontId,
    printLogoId: formData.has("printLogoId") ? formData.get("printLogoId")?.toString() || null : current.printLogoId,
    tableRowsPerPage: formData.has("tableRowsPerPage") ? num(formData.get("tableRowsPerPage"), 25) : current.tableRowsPerPage,
    benchRowsPerPage: formData.has("benchRowsPerPage") ? num(formData.get("benchRowsPerPage"), 25) : current.benchRowsPerPage,
    materialsDefaultView: formData.has("materialsDefaultView") ? materialView(formData.get("materialsDefaultView")) : current.materialsDefaultView,
    
    // Atelier & Bench Defaults
    houseName: formData.has("houseName") ? formData.get("houseName")?.toString() : current.houseName,
    balancePrecision: formData.has("balancePrecision") ? formData.get("balancePrecision")?.toString() : current.balancePrecision,
    defaultTrialBatchSize: formData.has("defaultTrialBatchSize") ? num(formData.get("defaultTrialBatchSize"), 20) : current.defaultTrialBatchSize,
    defaultCarrierSolvent: formData.has("defaultCarrierSolvent") ? formData.get("defaultCarrierSolvent")?.toString() : current.defaultCarrierSolvent,

    // Safety, IFRA & Inventory
    ifraAmendment: formData.has("ifraAmendment") ? formData.get("ifraAmendment")?.toString() : current.ifraAmendment,
    ifraDefaultCategory: formData.has("ifraDefaultCategory") ? formData.get("ifraDefaultCategory")?.toString() : current.ifraDefaultCategory,
    allergenThreshold: formData.has("allergenThreshold") ? num(formData.get("allergenThreshold"), 0.001) : current.allergenThreshold,
    retestAlertIntervalDays: formData.has("retestAlertIntervalDays") ? num(formData.get("retestAlertIntervalDays"), 180) : current.retestAlertIntervalDays,
    lowStockThresholdGrams: formData.has("lowStockThresholdGrams") ? num(formData.get("lowStockThresholdGrams"), 15) : current.lowStockThresholdGrams,

    // Display & Ergonomics
    benchDisplayMode: formData.has("benchDisplayMode") ? formData.get("benchDisplayMode")?.toString() : current.benchDisplayMode,
    odorPaletteScheme: formData.has("odorPaletteScheme") ? formData.get("odorPaletteScheme")?.toString() : current.odorPaletteScheme,

    // Costing Defaults
    defaultTargetVolume: formData.has("defaultTargetVolume") ? num(formData.get("defaultTargetVolume"), 100) : current.defaultTargetVolume,
    defaultConcentratePercent: formData.has("defaultConcentratePercent") ? num(formData.get("defaultConcentratePercent"), 20) : current.defaultConcentratePercent,
    defaultBottleCost: formData.has("defaultBottleCost") ? num(formData.get("defaultBottleCost"), 5) : current.defaultBottleCost,
    defaultBoxCost: formData.has("defaultBoxCost") ? num(formData.get("defaultBoxCost"), 2) : current.defaultBoxCost,
    defaultLaborCost: formData.has("defaultLaborCost") ? num(formData.get("defaultLaborCost"), 1) : current.defaultLaborCost,
    defaultOverheadPercent: formData.has("defaultOverheadPercent") ? num(formData.get("defaultOverheadPercent"), 5) : current.defaultOverheadPercent,
    defaultTargetMargin: formData.has("defaultTargetMargin") ? num(formData.get("defaultTargetMargin"), 50) : current.defaultTargetMargin,

    // Integrations & Account
    aiModel: isOwner(user) && formData.has("aiModel") ? formData.get("aiModel")?.toString() : current.aiModel,
    googleApiKey: providerKey("googleApiKey", "clearGoogleApiKey"),
    openaiApiKey: providerKey("openaiApiKey", "clearOpenaiApiKey"),
    anthropicApiKey: providerKey("anthropicApiKey", "clearAnthropicApiKey"),
    customFixatives: formData.has("customFixatives") ? formData.get("customFixatives")?.toString() : current.customFixatives,
    profileName: formData.has("profileName") ? formData.get("profileName")?.toString() : current.profileName,
    profileEmail: formData.has("profileEmail") ? formData.get("profileEmail")?.toString() : current.profileEmail,
    profilePhone: formData.has("profilePhone") ? formData.get("profilePhone")?.toString() : current.profilePhone,
    profileAvatar: formData.has("profileAvatar") ? formData.get("profileAvatar")?.toString() : current.profileAvatar,
    profileLanguage: formData.has("profileLanguage") ? formData.get("profileLanguage")?.toString() : current.profileLanguage,
    profileTimezone: formData.has("profileTimezone") ? formData.get("profileTimezone")?.toString() : current.profileTimezone,
  };
  await getDb().insert(settings).values(row).onConflictDoUpdate({ target: settings.id, set: row });
  revalidateAll();
  revalidatePath("/settings");
}


import { mergeFills, stillFitting, type Fill } from "@/lib/materialFill";

export async function bulkEditIngredients(ids: string[], updates: Partial<typeof ingredients.$inferInsert>) {
  await requireAccess("materials", "edit");
  IdList.parse(ids);
  const db = getDb();
  // Filter out undefined values to only update what was provided. A row's
  // identity and creation date are not something an edit may change, and
  // deleting or putting back needs more than edit.
  const given: Partial<typeof ingredients.$inferInsert> = Object.fromEntries(
    Object.entries(updates).filter(([k, v]) => v !== undefined && k !== "id" && k !== "createdAt" && k !== "deletedAt"),
  );
  const named = given.maker || given.origin || given.type || given.family;
  const cleanUpdates = named ? spellMaterial(given, await loadListNames()) : given;
  if (Object.keys(cleanUpdates).length === 0) return;
  
  for (const id of ids) {
    await db.update(ingredients).set(cleanUpdates).where(eq(ingredients.id, id));
  }
  revalidateAll();
}

/** Saves the ticked values of many materials at once. A box changed since the owner looked keeps what it holds now. */
export async function saveFills(items: { id: string; fills: Fill[] }[]): Promise<{ saved: number; kept: number }> {
  await requireAccess("materials", "edit");
  if (items.length === 0) return { saved: 0, kept: 0 };
  const db = getDb();
  const [rows, names] = await Promise.all([db.select().from(ingredients).where(inArray(ingredients.id, IdList.parse(items.map((i) => i.id)))), loadListNames()]);
  let saved = 0;
  const updates = rows.flatMap((ing) => {
    const fits = stillFitting(ing, items.find((i) => i.id === ing.id)!.fills);
    const allowed = fits.map((f) => ({ ...f, patch: f.key in f.patch ? { [f.key]: f.patch[f.key as keyof typeof f.patch] } : {} }));
    const patch = mergeFills(ing.tags, allowed);
    if (Object.keys(patch).length === 0) return [];
    saved += fits.length;
    return [db.update(ingredients).set(spellMaterial(patch as Partial<typeof ingredients.$inferInsert>, names)).where(eq(ingredients.id, ing.id))];
  });
  const [first, ...rest] = updates;
  if (first) await db.batch([first, ...rest]);
  revalidateAll();
  return { saved, kept: items.reduce((n, i) => n + i.fills.length, 0) - saved };
}

export async function bulkDelete(type: "ingredients" | "formulas" | "accords" | "inspiredOils", ids: string[]) {
  await requireAccess(moduleOf(type), "full");
  IdList.parse(ids);
  const db = getDb();
  if (type === "ingredients") {
    for (const id of ids) await db.update(ingredients).set({ deletedAt: new Date() }).where(eq(ingredients.id, id));
  } else if (type === "formulas") {
    // Note: We bypass stock reversion for bulk soft deletes to allow safe undo
    for (const id of ids) await db.update(formulas).set({ deletedAt: new Date() }).where(eq(formulas.id, id));
  } else if (type === "accords") {
    for (const id of ids) await db.update(accords).set({ deletedAt: new Date() }).where(eq(accords.id, id));
  } else if (type === "inspiredOils") {
    for (const id of ids) await db.update(inspiredOils).set({ deletedAt: new Date() }).where(eq(inspiredOils.id, id));
  }
  revalidateAll();
}

/**
 * Erases deleted materials for good, with their stock history, diluted bottles
 * and documents. One that anything still needs is left alone, and so is one
 * that has been restored since the page was opened.
 */
export async function eraseMaterials(ids: string[]): Promise<{ erased: number }> {
  await requireOwner();
  IdList.parse(ids);
  const use = materialUse(await listMaterialUses());
  const free = ids.filter((id) => !use.get(id)?.neededBy.size);
  if (free.length === 0) return { erased: 0 };
  const db = getDb();
  const [gone] = await db.batch([
    db.delete(ingredients).where(and(inArray(ingredients.id, free), isNotNull(ingredients.deletedAt))).returning({ id: ingredients.id }),
    // Documents have no link the database can follow, so those left without their material go too.
    db.delete(attachments).where(
      and(eq(attachments.parentType, "ingredient"), inArray(attachments.parentId, free), notInArray(attachments.parentId, db.select({ id: ingredients.id }).from(ingredients))),
    ),
  ]);
  revalidateAll();
  return { erased: gone.length };
}

/** Puts a deleted batch back and takes its materials from stock again, as one transaction. */
async function putBatchBack(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const kept = await readDeleted("batch", id);
  if (!kept) return { ok: false, error: NOT_DELETED };
  const { code, deductions } = kept.record as { code: string; deductions: Movement[] };
  try {
    await getDb().batch([...putBack(kept), ...batchDraw(id, deductions, `Production draw for restored batch ${code}`)]);
    return { ok: true };
  } catch (err) {
    if (failedCheck(err)) return { ok: false, error: NOT_DELETED };
    throw err;
  }
}

export async function restoreItems(type: DeletedKind, ids: string[]) {
  await requireAccess(moduleOf(type), "full");
  IdList.parse(ids);
  const db = getDb();
  if (type === "ingredients") {
    for (const id of ids) await db.update(ingredients).set({ deletedAt: null }).where(eq(ingredients.id, id));
  } else if (type === "formulas") {
    for (const id of ids) await db.update(formulas).set({ deletedAt: null }).where(eq(formulas.id, id));
  } else if (type === "accords") {
    for (const id of ids) await db.update(accords).set({ deletedAt: null }).where(eq(accords.id, id));
  } else if (type === "inspiredOils") {
    for (const id of ids) await db.update(inspiredOils).set({ deletedAt: null }).where(eq(inspiredOils.id, id));
  } else if (type === "batches" || type === "bottlings") {
    try {
      for (const id of ids) {
        const res = await (type === "batches" ? putBatchBack(id) : restoreOilRun(id));
        if (!res.ok) throw new Error(res.error);
      }
    } finally {
      revalidateAll();
    }
  }
  revalidateAll();
}

async function moveItems(from: "formulas" | "accords", ids: string[]) {
  IdList.parse(ids);
  const moved: { id: string; newId: string }[] = [];
  for (const id of ids) {
    const newId = await moveItem(from, id);
    if (newId) moved.push({ id, newId });
  }
  revalidateAll();
  return moved;
}

/** Both return each original with what it became, so the move can be undone. */
export async function bulkConvertFormulasToAccords(ids: string[]) {
  await requireAccess("formulas", "full");
  await requireAccess("accords", "edit");
  return moveItems("formulas", ids);
}

export async function bulkConvertAccordsToFormulas(ids: string[]) {
  await requireAccess("accords", "full");
  await requireAccess("formulas", "edit");
  return moveItems("accords", ids);
}
