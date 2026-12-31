"use client";

import { money } from "@/lib/currency";
import { isSale, orderTotals, type OrderFull } from "@/lib/orders";
import { OrderTable, useOrderTable } from "./OrderTable";
import { Empty } from "./ui";

/** Everything one customer bought. */
export function CustomerOrders({ orders }: { orders: OrderFull[] }) {
  const table = useOrderTable(orders);
  const spent = orders.filter(isSale).reduce((sum, o) => sum + orderTotals(o).total, 0);
  return (
    <section className="ov-card m-section min-w-0" aria-label="Orders">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[18px] font-medium tracking-[-0.01em] text-bright">Orders</h2>
        <p className="text-[13px] text-dim">{`${money(spent)} spent on delivered orders`}</p>
      </div>
      {orders.length ? <OrderTable table={table} /> : <Empty>No orders yet.</Empty>}
    </section>
  );
}
