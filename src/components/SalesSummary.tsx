import { costMoney, money, profitMoney } from "@/lib/currency";
import { salesBy, type OrderFull } from "@/lib/orders";
import { Empty, TableWrap, Td, Th, Tr } from "./ui";

/** What delivered orders brought in, by month and by perfume. */
export function SalesSummary({ orders }: { orders: OrderFull[] }) {
  const table = (title: string, note: string, first: string, by: "month" | "perfume") => {
    const rows = salesBy(orders, by);
    return (
      <section className="ov-card m-section min-w-0" aria-label={title}>
        <div>
          <h2 className="text-[18px] font-medium tracking-[-0.01em] text-bright">{title}</h2>
          <p className="mt-1 text-[12px] text-dim">{note}</p>
        </div>
        {rows.length === 0 ? <Empty>No delivered orders yet.</Empty> : (
          <TableWrap>
            <thead><tr><Th>{first}</Th><Th align="right" className="max-sm:hidden">Bottles</Th><Th align="right">Sales</Th><Th align="right" className="max-sm:hidden">Bottle cost</Th><Th align="right">Profit</Th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.key}>
                  <Td className="max-w-[260px] truncate font-medium max-sm:!whitespace-normal text-bright">{r.label}</Td>
                  <Td align="right" mono className="max-sm:hidden">{r.bottles}</Td>
                  <Td align="right" mono>{money(r.revenue)}</Td>
                  <Td align="right" mono className="max-sm:hidden">{costMoney(r.cost, r.unpriced)}</Td>
                  <Td align="right" mono className="font-medium text-bright">{profitMoney(r.profit, r.unpriced)}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </section>
    );
  };
  return (
    <div className="space-y-[18px]">
      {table("By month", "Delivered orders only, in the month they were delivered. Discounts are taken off and delivery charges are counted.", "Month", "month")}
      {table("By perfume", "Each perfume carries its share of a discount. Delivery charges are left out, so this can come to less than the months.", "Perfume", "perfume")}
    </div>
  );
}
