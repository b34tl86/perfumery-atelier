"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { expenses, ingredients, stockTransactions } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { failedCheck, must } from "@/lib/bottleGuards";
import { BASE, convertToAed } from "@/lib/currency";
import { ExpenseInput } from "@/lib/finance";
import { getRates } from "@/lib/fx";
import { houseToday } from "@/lib/orders";
import type { Done } from "@/lib/orderStore";

/* What the business spends. */

/** Adds an expense, or saves one again. The amount becomes AED here, at today's rate, and stays that until the amount is changed. */
export async function saveExpense(input: unknown): Promise<Done> {
  await requireAccess("finance", "edit");
  const read = ExpenseInput.safeParse(input);
  if (!read.success) return { ok: false, error: "Check the date, and enter an amount above 0." };
  const { id, isNew, ...e } = read.data;
  const db = getDb();
  const [was] = await db.select().from(expenses).where(eq(expenses.id, id));
  const same = was?.amount === e.amount && was.currency === e.currency;
  const row = { ...e, amountAed: same ? was.amountAed : convertToAed(e.amount, e.currency, await getRates()).aed, updatedAt: new Date() };
  if (isNew) await db.insert(expenses).values({ id, ...row }).onConflictDoUpdate({ target: expenses.id, set: row });
  else if (!(await db.update(expenses).set(row).where(eq(expenses.id, id)).returning({ id: expenses.id })).length) return { ok: false, error: "This expense no longer exists." };
  revalidatePath("/finance");
  return { ok: true };
}

export async function deleteExpense(id: string): Promise<Done> {
  await requireAccess("finance", "full");
  await getDb().delete(expenses).where(eq(expenses.id, String(id)));
  revalidatePath("/finance");
  return { ok: true };
}

/** Logs what a delivery cost, and its shipping when there was some. Undoing the delivery takes both out again. */
export async function logDelivery({ transactionId, shippingAed }: { transactionId: string; shippingAed: number | null }): Promise<Done> {
  await requireAccess("finance", "edit");
  if (shippingAed !== null && !(typeof shippingAed === "number" && shippingAed >= 0 && shippingAed <= 100_000_000)) return { ok: false, error: "Check the shipping amount." };
  const db = getDb();
  const [line] = await db.select().from(stockTransactions).where(eq(stockTransactions.id, String(transactionId)));
  const undone = { ok: false as const, error: "This delivery was undone." };
  if (line?.type !== "delivery" || !line.delivery) return { ok: false, error: "This delivery is no longer there." };
  if (line.delivery.undone) return undone;
  if (!line.delivery.paid) return { ok: false, error: "This delivery has no price." };
  const [material] = await db.select({ name: ingredients.name }).from(ingredients).where(eq(ingredients.id, line.ingredientId));
  const row = { date: houseToday(), vendor: line.delivery.supplier, currency: BASE, refType: "delivery", refId: line.id, notes: material?.name ?? null };
  const rows: (typeof expenses.$inferInsert)[] = [{ ...row, id: `delivery-${line.id}`, category: "materials", amount: line.delivery.paid, amountAed: line.delivery.paid }];
  if (shippingAed) rows.push({ ...row, id: `delivery-${line.id}-shipping`, category: "shipping_customs", amount: shippingAed, amountAed: shippingAed });
  try {
    await db.batch([
      // An undo at the same moment holds the same line, so it comes wholly before or after.
      db.select({ id: stockTransactions.id }).from(stockTransactions).where(eq(stockTransactions.id, line.id)).for("update"),
      must(sql`EXISTS (SELECT 1 FROM ${stockTransactions} AS t WHERE t.id = ${line.id} AND t.delivery->>'undone' IS NULL)`),
      db.insert(expenses).values(rows).onConflictDoNothing(),
    ]);
  } catch (err) {
    if (failedCheck(err)) return undone;
    throw err;
  }
  revalidatePath("/finance");
  return { ok: true };
}
