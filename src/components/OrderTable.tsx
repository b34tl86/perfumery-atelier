"use client";

import Link from "next/link";
import { money } from "@/lib/currency";
import { dayName, isUnpaid, orderedOf, orderNumber, orderTotals, STATUSES, type OrderFull } from "@/lib/orders";
import { NameCell, useListTable } from "./ListTable";
import { Chip, IdTag, TableWrap, Td, Tr } from "./ui";

const connected = (o: OrderFull) => {
  const t = orderTotals(o);
  return o.status === "cancelled" ? "—" : <Chip dot={t.connected < t.bottles ? "bg-warn" : "m-glow-pip"}>{`${t.connected} of ${t.bottles} connected`}</Chip>;
};
const payment = (o: OrderFull) => <Chip dot={isUnpaid(o) ? "bg-warn" : o.paidOn && !o.refundedOn ? "m-glow-pip" : undefined}>{o.refundedOn ? "Refunded" : o.paidOn ? "Paid" : "Unpaid"}</Chip>;

/** Orders sorted and in pages, newest first. */
export const useOrderTable = (orders: OrderFull[]) => useListTable("orders", orders, {
  customer: (o) => o.customer?.name,
  number: (o) => o.number,
  date: (o) => `${o.date} ${orderNumber(o.number)}`,
  perfume: orderedOf,
  total: (o) => orderTotals(o).total,
  bottles: (o) => orderTotals(o).bottles,
  payment: (o) => (o.refundedOn ? "Refunded" : o.paidOn ? "Paid" : "Unpaid"),
  status: (o) => STATUSES[o.status],
}, "date", true);

/** Orders as a table, and as cards on a phone. With `onOpen` a click opens one here; without, its number leads to Orders. */
export function OrderTable({ table: { rows: orders, th, pager }, onOpen }: { table: ReturnType<typeof useOrderTable>; onOpen?: (id: string) => void }) {
  const number = (o: OrderFull) => onOpen
    ? <button type="button" className="num font-medium text-dim hover:text-jade" aria-label={`Open order ${orderNumber(o.number)}`} onClick={(e) => { e.stopPropagation(); onOpen(o.id); }}>{orderNumber(o.number)}</button>
    : <Link href={`/orders?open=${o.id}`} className="num font-medium text-bright hover:text-jade">{orderNumber(o.number)}</Link>;
  return (
    <>
      <div className="max-sm:hidden">
        <TableWrap columns="orders">
          <thead><tr>{onOpen ? th("customer", "Customer") : th("number", "Order")}{th("date", "Date")}{th("perfume", "Perfume")}{th("total", "Total", { align: "right" })}{th("bottles", "Bottles", { className: "!pl-6" })}{th("payment", "Payment")}{th("status", "Status")}</tr></thead>
          <tbody>
            {orders.map((o) => (
              <Tr key={o.id} onClick={onOpen && (() => onOpen(o.id))}>
                <Td className="max-w-[220px]"><NameCell icon="orders" name={onOpen ? (o.customer?.name ?? "No name") : number(o)} sub={onOpen && number(o)} /></Td>
                <Td className="num text-[12px] text-mute">{dayName(o.date)}</Td>
                <Td className="max-w-[240px] truncate text-[13px] text-dim">{orderedOf(o)}</Td>
                <Td align="right" mono className="text-[12.5px] text-bright">{money(orderTotals(o).total)}</Td>
                <Td className="!pl-6">{connected(o)}</Td>
                <Td>{payment(o)}</Td>
                <Td><IdTag>{STATUSES[o.status]}</IdTag></Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      </div>
      <ul className="flex flex-col gap-3 sm:hidden">
        {orders.map((o) => (
          <li key={o.id} className={`m-lot m-bevel-raised ${onOpen ? "cursor-pointer" : ""}`} onClick={onOpen && (() => onOpen(o.id))}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-medium text-bright [overflow-wrap:anywhere]">{o.customer?.name ?? "No name"} {number(o)}</span>
              <span className="num shrink-0 text-bright">{money(orderTotals(o).total)}</span>
            </div>
            <div className="text-[13px] text-dim">{orderedOf(o)} · {dayName(o.date)}</div>
            <div className="flex flex-wrap gap-2">{o.status !== "cancelled" && connected(o)}{payment(o)}{o.status !== "open" && <Chip>{STATUSES[o.status]}</Chip>}</div>
          </li>
        ))}
      </ul>
      {pager}
    </>
  );
}
