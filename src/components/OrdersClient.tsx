"use client";

import { useState } from "react";
import type { BottleMove, Customer } from "@/db/schema";
import type { Lot, Perfume } from "@/lib/bottleLots";
import { money } from "@/lib/currency";
import { CHANNELS, houseToday, isSale, isUnpaid, monthName, orderedOf, orderNumber, orderTotals } from "@/lib/orders";
import type { OrderRow } from "@/lib/orderStore";
import { useCan } from "./bench-prefs";
import { BottleStock, RecordBottles } from "./BottleStock";
import { CustomersPanel } from "./CustomersPanel";
import { OrderTable, useOrderTable } from "./OrderTable";
import { OrderWindow } from "./OrderWindow";
import { PinBar } from "./PinBar";
import { PriceList } from "./PriceList";
import { SalesSummary } from "./SalesSummary";
import { Button, Empty, PageHeader, SearchInput, Segmented, Stat, ToolField } from "./ui";

const TABS = { orders: "Orders", bottles: "Bottles", customers: "Customers", prices: "Prices", sales: "Sales" } as const;
type Tab = keyof typeof TABS;
const SEARCH = "Customer, perfume or order number";
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function OrdersClient({ orders, lots, perfumes, customers, otherMoves, prices, startOpen }: {
  orders: OrderRow[];
  lots: Lot[];
  perfumes: Perfume[];
  customers: Customer[];
  /** Bottles that left without an order. */
  otherMoves: BottleMove[];
  prices: Record<string, number>;
  /** Deep link: /orders?open=<id>. */
  startOpen?: string;
}) {
  const canEdit = useCan()("orders", "edit");
  const [tab, setTab] = useState<Tab>("orders");
  /** The order in the window, or "new". */
  const [openId, setOpenId] = useState<string | null>(startOpen ?? null);
  /** The open tab's own button was pressed. */
  const [adding, setAdding] = useState(false);
  const today = houseToday();
  const open = orders.filter((o) => o.status === "open");
  const order = orders.find((o) => o.id === openId) ?? null;
  const left = lots.reduce((sum, l) => sum + l.left, 0);
  const meta = {
    orders: many(open.length, "open order"),
    bottles: `${many(left, "bottle")} left`,
    customers: many(customers.length, "customer"),
    prices: many(Object.keys(prices).length, "price"),
    sales: many(orders.filter(isSale).length, "delivered order"),
  }[tab];
  const action = { orders: "New order", bottles: "Record bottles", customers: "New customer", prices: "Add price", sales: null }[tab];
  return (
    <div className="space-y-[18px]">
      <PageHeader title="Orders" meta={meta} actions={canEdit && action && <Button variant="primary" size="md" onClick={() => (tab === "orders" ? setOpenId("new") : setAdding(true))}>{action}</Button>} />
      <Segmented slides label="Part of Orders" options={TABS} value={tab} onChange={(t) => { setTab(t); setAdding(false); }} />
      {tab === "orders" && <OrderList orders={orders} open={open} today={today} onOpen={setOpenId} />}
      {tab === "bottles" && <BottleStock lots={lots} orders={orders} otherMoves={otherMoves} today={today} />}
      {tab === "customers" && <CustomersPanel customers={customers} orders={orders} adding={adding} onAdded={() => setAdding(false)} />}
      {tab === "prices" && <PriceList perfumes={perfumes} lots={lots} prices={prices} adding={adding} onAdded={() => setAdding(false)} />}
      {tab === "sales" && <SalesSummary orders={orders} />}
      {tab === "bottles" && adding && <RecordBottles lots={lots} onClose={() => setAdding(false)} />}
      {/* Kept in one place, so a new order that was just saved goes on in the same window. */}
      {(order || (canEdit && openId === "new")) && (
        <OrderWindow order={order} customers={customers} perfumes={perfumes} lots={lots} prices={prices} today={today} onSaved={setOpenId} onClose={() => setOpenId(null)} />
      )}
    </div>
  );
}

type Status = "open" | "delivered" | "cancelled" | "all";

function OrderList({ orders, open, today, onOpen }: { orders: OrderRow[]; open: OrderRow[]; today: string; onOpen: (id: string) => void }) {
  const canEdit = useCan()("orders", "edit");
  const [status, setStatus] = useState<Status>("open");
  const [payment, setPayment] = useState<"all" | "paid" | "unpaid">("all");
  const [channel, setChannel] = useState<"all" | keyof typeof CHANNELS>("all");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = orders.filter((o) =>
    (status === "all" || o.status === status) &&
    (payment === "all" || (payment === "unpaid" ? isUnpaid(o) : !!o.paidOn)) &&
    (channel === "all" || o.channel === channel) &&
    `${o.customer?.name ?? "no name"} ${orderedOf(o)} ${orderNumber(o.number)}`.toLowerCase().includes(needle));
  const table = useOrderTable(shown);
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); table.setPage(1); };
  const search = pick(setQuery);
  const tab = (label: string, n: number) => <>{label} <span className="num ml-1 text-[11px] text-mute">{n}</span></>;
  const count = (s: OrderRow["status"]) => orders.filter((o) => o.status === s).length;

  const missing = open.map((o) => orderTotals(o)).map((t) => t.bottles - t.connected).filter((n) => n > 0);
  const unpaid = orders.filter(isUnpaid);
  const month = today.slice(0, 7);
  const delivered = orders.filter((o) => isSale(o) && o.deliveredOn!.startsWith(month));
  const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="max-sm:hidden"><div className="m-kpis">
        <Stat label="Open orders" value={String(open.length)} sub={`${many(sum(open.map((o) => orderTotals(o).bottles)), "bottle")} in all`} />
        <Stat label="Bottles to connect" value={String(sum(missing))} sub={missing.length ? `for ${many(missing.length, "order")}` : "nothing missing"} />
        <Stat label="Unpaid" value={money(sum(unpaid.map((o) => orderTotals(o).total)))} sub={many(unpaid.length, "order")} />
        <Stat label={`Delivered in ${monthName(month).split(" ")[0]}`} value={money(sum(delivered.map((o) => orderTotals(o).total)))} sub={many(sum(delivered.map((o) => orderTotals(o).bottles)), "bottle")} />
      </div></div>
      <section className="ov-card m-section min-w-0" aria-label="Orders">
        <Segmented slides label="Status" value={status} onChange={pick(setStatus)} options={{ open: tab("Open", open.length), delivered: tab("Delivered", count("delivered")), cancelled: tab("Cancelled", count("cancelled")), all: tab("All", orders.length) }} />
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder={SEARCH} /></ToolField>
          <ToolField label="Payment">
            <select value={payment} onChange={(e) => pick(setPayment)(e.target.value as typeof payment)}><option value="all">All</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select>
          </ToolField>
          <ToolField label="Channel">
            <select value={channel} onChange={(e) => pick(setChannel)(e.target.value as typeof channel)}><option value="all">All</option>{Object.entries(CHANNELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </ToolField>
        </div>
        <PinBar title="Orders" search={query} onSearch={search} placeholder={SEARCH}>
          {shown.length === 0 ? <Empty>{orders.length === 0 ? `No orders yet.${canEdit ? " Press New order to write the first one." : ""}` : "No matching orders."}</Empty> : <OrderTable table={table} onOpen={onOpen} />}
        </PinBar>
      </section>
    </>
  );
}
