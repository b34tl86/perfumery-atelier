"use client";

import { costMoney, money, profitMoney } from "@/lib/currency";
import { salesBy, type OrderFull } from "@/lib/orders";
import { NameCell, perfumeIcon, useListTable } from "./ListTable";
import { Empty, TableWrap, Td, Tr } from "./ui";

/** What delivered orders brought in, by month and by perfume. */
export function SalesSummary({ orders }: { orders: OrderFull[] }) {
  return (
    <div className="space-y-[18px]">
      <SalesTable orders={orders} by="month" title="By month" first="Month" note="Delivered orders only, in the month they were delivered. Discounts are taken off and delivery charges are counted." />
      <SalesTable orders={orders} by="perfume" title="By perfume" first="Perfume" note="Each perfume carries its share of a discount. Delivery charges are left out, so this can come to less than the months." />
    </div>
  );
}

function SalesTable({ orders, by, title, first, note }: { orders: OrderFull[]; by: "month" | "perfume"; title: string; first: string; note: string }) {
  const sales = salesBy(orders, by);
  const months = by === "month";
  const { rows, th, pager } = useListTable("orders", sales, {
    name: (r) => (months ? r.key : r.label), bottles: (r) => r.bottles, sales: (r) => r.revenue, cost: (r) => r.cost, profit: (r) => r.profit,
  }, months ? "name" : "profit", true);
  const right = { align: "right" } as const;
  const wide = { align: "right", className: "max-sm:hidden" } as const;
  return (
    <section className="ov-card m-section min-w-0" aria-label={title}>
      <div>
        <h2 className="text-[18px] font-medium tracking-[-0.01em] text-bright">{title}</h2>
        <p className="mt-1 text-[12px] text-dim">{note}</p>
      </div>
      {sales.length === 0 ? <Empty>No delivered orders yet.</Empty> : (
        <TableWrap columns={`sales-${by}`}>
          <thead><tr>{th("name", first)}{th("bottles", "Bottles", wide)}{th("sales", "Sales", right)}{th("cost", "Bottle cost", wide)}{th("profit", "Profit", right)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <Tr key={r.key}>
                <Td className="max-w-[320px]"><NameCell icon={months ? undefined : perfumeIcon(r.key.startsWith("oil:") ? "oil" : "formula")} name={r.label} /></Td>
                <Td align="right" mono className="text-[12.5px] max-sm:hidden">{r.bottles}</Td>
                <Td align="right" mono className="text-[12.5px]">{money(r.revenue)}</Td>
                <Td align="right" mono className="text-[12.5px] max-sm:hidden">{costMoney(r.cost, r.unpriced)}</Td>
                <Td align="right" mono className="text-[12.5px] font-medium text-bright">{profitMoney(r.profit, r.unpriced)}</Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {pager}
    </section>
  );
}
