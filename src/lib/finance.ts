import { z } from "zod";
import type { Expense } from "@/db/schema";
import { CURRENCIES } from "./currency";
import { words } from "./orders";

/* What was spent, what came back and what is still on the shelf. Free of database and framework imports, for the screen, the server and the tests. */

export type Category = Expense["category"];
export const CATEGORIES = {
  materials: "Materials", packaging: "Packaging", shipping_customs: "Shipping and customs", marketing: "Marketing",
  equipment: "Equipment", payment_fees: "Payment fees", other: "Other",
} as const satisfies Record<Category, string>;

export const ExpenseInput = z
  .strictObject({
    id: z.string().max(100),
    isNew: z.boolean(),
    date: z.iso.date(),
    category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]),
    vendor: words(200),
    amount: z.number().positive().max(100_000_000),
    currency: z.enum(CURRENCIES.map((c) => c.code)),
    notes: words(2000),
  })
  // Made when the window opens, so the same expense sent again is known. Others are only the app's own, from a delivery.
  .refine((e) => !e.isNew || z.uuid().safeParse(e.id).success);
