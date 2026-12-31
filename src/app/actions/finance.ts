"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { expenses } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { convertToAed } from "@/lib/currency";
import { ExpenseInput } from "@/lib/finance";
import { getRates } from "@/lib/fx";
import type { Done } from "@/lib/orderStore";

/* What the business spends is the owner's alone. */

/** Adds an expense, or saves one again. The amount becomes AED here, at today's rate, and stays that until the amount is changed. */
export async function saveExpense(input: unknown): Promise<Done> {
  await requireOwner();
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
  await requireOwner();
  await getDb().delete(expenses).where(eq(expenses.id, String(id)));
  revalidatePath("/finance");
  return { ok: true };
}
