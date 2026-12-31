import { FinanceClient } from "@/components/FinanceClient";
import { listExpenses } from "@/db/queries";
import { requireAccess } from "@/lib/auth";
import { listOrders, readLots, readShelf } from "@/lib/orderStore";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance — Atelier" };

export default async function FinancePage() {
  await requireAccess("finance", "view");
  const [expenses, orders, lots] = await Promise.all([listExpenses(), listOrders(), readLots()]);
  return <FinanceClient expenses={expenses} orders={orders} lots={lots} shelf={await readShelf(lots)} />;
}
