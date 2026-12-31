import { requireAccess } from "@/lib/auth";
import { OrdersClient } from "@/components/OrdersClient";
import { listCustomers, listOrders, listOtherMoves, listPrices, readLots, readPerfumes } from "@/lib/orderStore";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders — Atelier" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  await requireAccess("orders", "view");
  const [orders, lots, perfumes, customers, otherMoves, prices, params] = await Promise.all([listOrders(), readLots(), readPerfumes(), listCustomers(), listOtherMoves(), listPrices(), searchParams]);
  return <OrdersClient orders={orders} lots={lots} perfumes={perfumes} customers={customers} otherMoves={otherMoves} prices={prices} startOpen={params.open} />;
}
