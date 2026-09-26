import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./index";
import {
  accords,
  batches,
  evaluations,
  formulas,
  ingredients,
  settings,
  type Settings,
} from "./schema";

export const DEFAULT_SETTINGS: Settings = {
  id: "settings",
  currency: "£",
  alcoholPricePerKg: 12,
  macerationDays: 28,
};

export async function getSettings(): Promise<Settings> {
  const rows = await getDb().select().from(settings).where(eq(settings.id, "settings"));
  return rows[0] ?? DEFAULT_SETTINGS;
}

export async function listIngredients() {
  return getDb().select().from(ingredients).orderBy(asc(ingredients.name));
}

export async function listAccords() {
  return getDb().select().from(accords).orderBy(asc(accords.name));
}

export async function listFormulas() {
  return getDb().select().from(formulas).orderBy(desc(formulas.updatedAt));
}

export async function getFormula(id: string) {
  const rows = await getDb().select().from(formulas).where(eq(formulas.id, id));
  return rows[0] ?? null;
}

export async function listEvaluations(formulaId?: string) {
  const q = getDb().select().from(evaluations);
  const rows = formulaId
    ? await q.where(eq(evaluations.formulaId, formulaId))
    : await q;
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export async function listBatches() {
  return getDb().select().from(batches).orderBy(desc(batches.date));
}

/**
 * Formulas and accords that dose a given material, via a jsonb containment
 * match on the components array.
 */
export async function whereUsed(ingredientId: string) {
  const db = getDb();
  const match = JSON.stringify([{ refId: ingredientId }]);
  const [inFormulas, inAccords] = await Promise.all([
    db
      .select({ id: formulas.id, name: formulas.name, version: formulas.version })
      .from(formulas)
      .where(sql`${formulas.components} @> ${match}::jsonb`),
    db
      .select({ id: accords.id, name: accords.name })
      .from(accords)
      .where(sql`${accords.components} @> ${match}::jsonb`),
  ]);
  return { formulas: inFormulas, accords: inAccords };
}

/** Everything the dashboard and the formula bench need, in one round trip. */
export async function getBenchData() {
  const [ing, acc, forms, settingsRow] = await Promise.all([
    listIngredients(),
    listAccords(),
    listFormulas(),
    getSettings(),
  ]);
  return { ingredients: ing, accords: acc, formulas: forms, settings: settingsRow };
}
