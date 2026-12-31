"use server";

import { revalidatePath } from "next/cache";
import { requireAccess } from "@/lib/auth";
import { houseToday } from "@/lib/orders";
import { cancel, deliver, eraseCustomer, moveBottles, pay, undoMove, writeCustomer, writeOrder, writePrice, type Done } from "@/lib/orderStore";

/* Orders, customers and prices. What each one does is in lib/orderStore. Cancelling and deleting cannot be undone, so they need full access. */

/** Bottles left show on Orders, Production and Inspired Oils. */
const shown = <T extends { ok: boolean }>(res: T): T => {
  if (res.ok) revalidatePath("/", "layout");
  return res;
};

export async function connectBottles(input: { id: string; orderItemId: string; lotKind: "batch" | "oil_run"; lotId: string; units: number }): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await moveBottles({ ...input, reason: "order", date: houseToday(), note: null }));
}

export async function recordBottles(input: { id: string; lotKind: "batch" | "oil_run"; lotId: string; reason: "gift" | "tester" | "damaged" | "sold_before"; units: number; date: string; note: string | null }): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await moveBottles({ ...input, orderItemId: null }));
}

export async function undoBottles(id: string): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await undoMove(id));
}

export async function saveOrder(input: unknown): Promise<{ ok: true; number: number } | { ok: false; error: string }> {
  await requireAccess("orders", "edit");
  return shown(await writeOrder(input));
}

export async function setDelivered(orderId: string, date: string | null): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await deliver(String(orderId), date));
}

export async function setPaid(orderId: string, paid: { date: string; method: string } | null): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await pay(String(orderId), paid));
}

export async function cancelOrder(orderId: string, refundedOn: string | null): Promise<Done> {
  await requireAccess("orders", "full");
  return shown(await cancel(String(orderId), refundedOn));
}

export async function saveCustomer(input: unknown): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await requireAccess("orders", "edit");
  return shown(await writeCustomer(input));
}

export async function deleteCustomer(id: string): Promise<Done> {
  await requireAccess("orders", "full");
  return shown(await eraseCustomer(id));
}

export async function saveSellingPrice(input: unknown): Promise<Done> {
  await requireAccess("orders", "edit");
  return shown(await writePrice(input));
}
