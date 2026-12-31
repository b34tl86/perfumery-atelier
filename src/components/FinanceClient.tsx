"use client";

import { useState, type ReactNode } from "react";
import { deleteExpense } from "@/app/actions/finance";
import type { Expense } from "@/db/schema";
import type { Lot } from "@/lib/bottleLots";
import { amount, costMoney, exportAmount, exportPlaces, money, profitMoney, shownCode } from "@/lib/currency";
import { exportRows, type Column } from "@/lib/export";
import { byCategory, CATEGORIES, moneyBack, monthlyProfit, returnByPerfume, type Category, type MonthRow, type shelfValue } from "@/lib/finance";
import { CHANNELS, dayName, isSale, monthName, orderedOf, orderNumber, orderTotals, salesBy, type OrderFull } from "@/lib/orders";
import { useCan } from "./bench-prefs";
import { ExpenseWindow } from "./ExpenseWindow";
import { Return } from "./LotBack";
import { NameCell, perfumeIcon, useListTable } from "./ListTable";
import { localToday, Refusal } from "./OrderFields";
import { PinBar } from "./PinBar";
import { Button, DeleteConfirmModal, Empty, IdTag, menuItem, MoreMenu, PageHeader, SearchInput, Stat, TableWrap, Td, Th, ToolField, Tr } from "./ui";
import { useAct } from "./useAct";

const percent = (v: number | null) => (v === null ? "—" : <span data-money>{`${amount(v, 1)}%`}</span>);
const typed = (e: Expense) => `${e.currency} ${amount(e.amount, exportPlaces(e.currency))}`;
const bottles = (n: number) => `${n} ${n === 1 ? "bottle" : "bottles"}`;

export const EXPENSE_COLUMNS: Column<Expense>[] = [
  { key: "date", header: "Date", value: (e) => e.date },
  { key: "category", header: "Category", value: (e) => CATEGORIES[e.category] },
  { key: "vendor", header: "Vendor", value: (e) => e.vendor },
  { key: "amount", header: "Amount", value: (e) => e.amount, align: "right" },
  { key: "currency", header: "Currency", value: (e) => e.currency },
  { key: "aed", header: "Amount (AED)", value: (e) => Number(e.amountAed.toFixed(4)), align: "right" },
  { key: "notes", header: "Notes", value: (e) => e.notes },
];
/** A column of money in the currency on screen. */
const cash = <T,>(key: string, name: string, of: (row: T) => number): Column<T> => ({ key, get header() { return `${name} (${shownCode()})`; }, value: (r) => exportAmount(of(r)), align: "right" });
const MONTH_COLUMNS: Column<MonthRow>[] = [
  { key: "month", header: "Month", value: (m) => m.month },
  cash("sales", "Sales", (m) => m.revenue),
  cash("cost", "Bottle cost", (m) => m.cogs),
  { key: "unpriced", header: "Materials without a price", value: (m) => m.unpriced, align: "right" },
  cash("gross", "Before expenses", (m) => m.gross),
  { key: "margin", header: "Margin %", value: (m) => (m.marginPct === null ? "" : amount(m.marginPct, 1)), align: "right" },
  cash("running", "Expenses", (m) => m.running),
  cash("net", "Profit", (m) => m.net),
];
const SALE_COLUMNS: Column<OrderFull>[] = [
  { key: "delivered", header: "Delivered", value: (o) => o.deliveredOn },
  { key: "order", header: "Order", value: (o) => orderNumber(o.number) },
  { key: "channel", header: "Channel", value: (o) => CHANNELS[o.channel] },
  { key: "perfumes", header: "Perfumes", value: orderedOf },
  { key: "bottles", header: "Bottles", value: (o) => orderTotals(o).bottles, align: "right" },
  cash("discount", "Discount", (o) => o.discountAed),
  cash("delivery", "Delivery charged", (o) => o.shippingAed),
  cash("sales", "Sales", (o) => orderTotals(o).total),
  cash("cost", "Bottle cost", (o) => orderTotals(o).cost ?? 0),
  { key: "unpriced", header: "Materials without a price", value: (o) => orderTotals(o).unpriced, align: "right" },
  cash("profit", "Profit", (o) => orderTotals(o).profit ?? 0),
  { key: "paid", header: "Paid", value: (o) => o.paidOn },
];

const DATES = { all: "All", month: "This month", last: "Last month", year: "This year", own: "Choose…" } as const;
type Dates = keyof typeof DATES;
/** The first and last day of a choice; blank where there is no end. */
export function datesOf(choice: Exclude<Dates, "own">, today: string): [string, string] {
  if (choice === "all") return ["", ""];
  const [y, m] = today.split("-").map(Number);
  if (choice === "year") return [`${y}-01-01`, `${y}-12-31`];
  const at = m - (choice === "last" ? 2 : 1);
  const day = (month: number, d: number) => new Date(Date.UTC(y, month, d)).toISOString().slice(0, 10);
  return [day(at, 1), day(at + 1, 0)];
}

/** "October to December 2026". */
function span(dates: string[]) {
  const months = dates.map((d) => d.slice(0, 7)).sort();
  if (!months.length) return "Nothing yet";
  const [from, to] = [monthName(months[0]), monthName(months.at(-1)!)];
  if (from === to) return to;
  return `${from.slice(-4) === to.slice(-4) ? from.slice(0, -5) : from} to ${to}`;
}

type Shelf = ReturnType<typeof shelfValue>;
/** What opens the expense window: one to correct, or how a new one starts. */
type Opened = { expense: Expense } | { expense: null; start?: { category: Category; notes: string } };

export function FinanceClient({ expenses, orders, lots, shelf }: { expenses: Expense[]; orders: OrderFull[]; lots: Lot[]; shelf: Shelf }) {
  const canEdit = useCan()("finance", "edit");
  const [opened, setOpened] = useState<Opened | null>(null);
  const back = moneyBack(expenses, orders);
  const months = monthlyProfit(expenses, orders);
  const perfumes = returnByPerfume(orders, lots);
  const channels = salesBy(orders, "channel");
  const right = { align: "right" } as const;
  const wide = { align: "right", className: "max-sm:hidden" } as const;
  const byMonth = useListTable("expenses", months, { month: (m) => m.month, sales: (m) => m.revenue, cost: (m) => m.cogs, gross: (m) => m.gross, margin: (m) => m.marginPct, running: (m) => m.running, net: (m) => m.net }, "month", true);
  const byPerfume = useListTable("expenses", perfumes, { name: (p) => p.label, made: (p) => p.made, sold: (p) => p.sold, profit: (p) => (p.bottles ? p.profit : null), roi: (p) => p.roi }, "profit", true);
  const byChannel = useListTable("expenses", channels, { name: (c) => c.label, bottles: (c) => c.bottles, sales: (c) => c.revenue, profit: (c) => c.profit }, "profit", true);
  const sales = orders.filter(isSale);
  const left = lots.reduce((n, l) => n + l.left, 0);
  const file = <T,>(name: string, rows: T[], columns: Column<T>[]) => (
    <button type="button" className={`${menuItem} disabled:opacity-40`} disabled={rows.length === 0} onClick={() => exportRows("csv", rows, columns, name)}>{`${name} to CSV`}</button>
  );
  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Finance"
        meta={span([...expenses.map((e) => e.date), ...orders.flatMap((o) => [o.paidOn, o.deliveredOn]).filter((d) => d !== null)])}
        actions={
          <>
            <MoreMenu label="Export">
              {file("Sales", sales, SALE_COLUMNS)}
              {file("Expenses", expenses, EXPENSE_COLUMNS)}
              {file("Monthly profit", months, MONTH_COLUMNS)}
            </MoreMenu>
            {canEdit && <Button variant="primary" size="md" onClick={() => setOpened({ expense: null })}>Add expense</Button>}
          </>
        }
      />

      <Part title="Money back" note="Everything you spent, compared with everything customers paid you.">
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <Figure name="Spent">{money(back.spent)}</Figure>
          <Figure name="Collected">{money(back.collected)}</Figure>
          {back.percent !== null && (back.percent > 100 ? <Figure name="Ahead by">{money(back.collected - back.spent)}</Figure> : <Figure name="Still to go">{money(back.toGo)}</Figure>)}
        </dl>
        {back.percent !== null && (
          <div className="flex items-center gap-4">
            <div aria-hidden className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink-950">
              <div className="h-full rounded-full bg-bright [.privacy-mode_&]:invisible" style={{ width: `${Math.min(100, back.percent)}%` }} />
            </div>
            <span className="num shrink-0 text-[14px] font-medium text-bright">{percent(back.percent)}</span>
          </div>
        )}
        {canEdit && expenses.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-[60ch] text-[13px] text-dim">Atelier does not know what you spent before today. Add it first, or this will look better than it is.</p>
            <Button type="button" onClick={() => setOpened({ expense: null, start: { category: "materials", notes: "Spent before Atelier" } })}>Add what you already spent</Button>
          </div>
        )}
      </Part>

      <div className="m-kpis">
        <Stat label="Materials on the shelf" value={costMoney(shelf.materials, shelf.unpriced.materials)} sub="at recorded prices" />
        <Stat label="Oils on the shelf" value={costMoney(shelf.oils, shelf.unpriced.oils)} sub="not bottled yet" />
        <Stat label="Finished bottles" value={costMoney(shelf.finished, shelf.unpriced.finished)} sub={`${bottles(left)} at cost`} />
        <Stat label="Total on the shelf" value={costMoney(shelf.total, shelf.unpriced.materials + shelf.unpriced.oils + shelf.unpriced.finished)} sub="money you still hold as stock" />
      </div>

      <Part title="Monthly profit" note="Delivered orders only. Materials, packaging and equipment you buy are not counted as a loss here.">
        {months.length === 0 ? <Empty>No delivered orders or running costs yet.</Empty> : (
          <TableWrap columns="finance-month">
            <thead><tr>{byMonth.th("month", "Month")}{byMonth.th("sales", "Sales", right)}{byMonth.th("cost", "Bottle cost", wide)}{byMonth.th("gross", "Before expenses", wide)}{byMonth.th("margin", "Margin", wide)}{byMonth.th("running", "Expenses", wide)}{byMonth.th("net", "Profit", right)}</tr></thead>
            <tbody>
              {byMonth.rows.map((m) => (
                <Tr key={m.month}>
                  <Td><NameCell name={monthName(m.month)} /></Td>
                  <Td align="right" mono>{money(m.revenue)}</Td>
                  <Td align="right" mono className="max-sm:hidden">{costMoney(m.cogs, m.unpriced)}</Td>
                  <Td align="right" mono className="max-sm:hidden">{profitMoney(m.gross, m.unpriced)}</Td>
                  <Td align="right" mono className="max-sm:hidden">{percent(m.marginPct)}</Td>
                  <Td align="right" mono className="max-sm:hidden">{money(m.running)}</Td>
                  <Td align="right" mono className={`font-medium ${m.net < 0 ? "text-danger" : "text-bright"}`}>{profitMoney(m.net, m.unpriced)}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {byMonth.pager}
      </Part>

      <Part title="By perfume" note="Return compares what the sold bottles brought in with what all the bottles made cost. A return of 1 means it has paid for itself. Bottles sold before Atelier are left out of it.">
        {perfumes.length === 0 ? <Empty>No bottles made or sold yet.</Empty> : (
          <TableWrap columns="finance-perfume">
            <thead><tr>{byPerfume.th("name", "Perfume")}{byPerfume.th("made", "Made", wide)}{byPerfume.th("sold", "Sold", wide)}{byPerfume.th("profit", "Profit", right)}{byPerfume.th("roi", "Return", right)}</tr></thead>
            <tbody>
              {byPerfume.rows.map((p) => (
                <Tr key={p.key}>
                  <Td className="max-w-[320px]"><NameCell icon={perfumeIcon(p.source)} name={p.label} sub={p.source === "oil" ? "Inspired oil" : "In-house formula"} /></Td>
                  <Td align="right" mono className="max-sm:hidden">{p.made}</Td>
                  <Td align="right" mono className="max-sm:hidden">{p.sold}</Td>
                  <Td align="right" mono>{p.bottles ? profitMoney(p.profit, p.unpriced) : "—"}</Td>
                  <Td align="right" mono><Return roi={p.roi} unpriced={p.unpriced} /></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {byPerfume.pager}
        {channels.length > 0 && (
          <>
            <h2 className="pt-3 text-[18px] font-medium tracking-[-0.01em] text-bright">By channel</h2>
            <TableWrap columns="finance-channel">
              <thead><tr>{byChannel.th("name", "Channel")}{byChannel.th("bottles", "Bottles", right)}{byChannel.th("sales", "Sales", wide)}{byChannel.th("profit", "Profit before fees", right)}</tr></thead>
              <tbody>
                {byChannel.rows.map((c) => (
                  <Tr key={c.key}>
                    <Td><NameCell name={c.label} /></Td>
                    <Td align="right" mono>{c.bottles}</Td>
                    <Td align="right" mono className="max-sm:hidden">{money(c.revenue)}</Td>
                    <Td align="right" mono>{profitMoney(c.profit, c.unpriced)}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </>
        )}
      </Part>

      <ExpenseList expenses={expenses} onEdit={(expense) => setOpened({ expense })} />
      {opened && <ExpenseWindow {...opened} vendors={[...new Set(expenses.flatMap((e) => e.vendor ?? []))].sort()} onClose={() => setOpened(null)} />}
    </div>
  );
}

const Part = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="ov-card m-section min-w-0" aria-label={title}>
    <div>
      <h2 className="text-[18px] font-medium tracking-[-0.01em] text-bright">{title}</h2>
      {note && <p className="mt-1 text-[12px] text-dim">{note}</p>}
    </div>
    {children}
  </section>
);
const Figure = ({ name, children }: { name: string; children: ReactNode }) => (
  <div><dt className="text-[12px] text-dim">{name}</dt><dd className="num mt-0.5 text-[15px] text-bright">{children}</dd></div>
);

const SEARCH = "Vendor or note";

function ExpenseList({ expenses, onEdit }: { expenses: Expense[]; onEdit: (e: Expense) => void }) {
  const can = useCan();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [dates, setDates] = useState<Dates>("all");
  const [[from, to], setRange] = useState<[string, string]>(["", ""]);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const { busy, error, act } = useAct();
  const needle = query.trim().toLowerCase();
  const shown = expenses.filter((e) => (category === "all" || e.category === category) && (!from || e.date >= from) && (!to || e.date <= to) && `${e.vendor ?? ""} ${e.notes ?? ""}`.toLowerCase().includes(needle));
  const { rows, th, pager, setPage } = useListTable("expenses", shown, { name: (e) => e.vendor ?? CATEGORIES[e.category], date: (e) => e.date, category: (e) => CATEGORIES[e.category], aed: (e) => e.amountAed }, "date", true);
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const search = pick(setQuery);
  const range = pick(setRange);
  const totals = byCategory(shown);
  const actions = (e: Expense) => (
    <span className="flex justify-end gap-2">
      {can("finance", "edit") && <Button type="button" aria-label={`Edit ${CATEGORIES[e.category]}, ${typed(e)}`} onClick={() => onEdit(e)}>Edit</Button>}
      {can("finance", "full") && <MoreMenu about={`More for ${CATEGORIES[e.category]}, ${dayName(e.date)}`}><button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleting(e)}>Delete expense</button></MoreMenu>}
    </span>
  );
  return (
    <Part title="Expenses">
      <div className="m-toolbar">
        <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder={SEARCH} /></ToolField>
        <ToolField label="Category">
          <select value={category} onChange={(e) => pick(setCategory)(e.target.value as typeof category)}><option value="all">All</option>{Object.entries(CATEGORIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </ToolField>
        <ToolField label="Dates">
          <select value={dates} onChange={(e) => { const d = e.target.value as Dates; setDates(d); if (d !== "own") range(datesOf(d, localToday())); }}>{Object.entries(DATES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </ToolField>
        {dates === "own" && (
          <>
            <ToolField label="From"><input type="date" value={from} max={to || undefined} onChange={(e) => range([e.target.value, to])} /></ToolField>
            <ToolField label="To"><input type="date" value={to} min={from || undefined} onChange={(e) => range([from, e.target.value])} /></ToolField>
          </>
        )}
      </div>
      <Refusal>{error}</Refusal>
      <PinBar title="Expenses" search={query} onSearch={search} placeholder={SEARCH}>
      {shown.length === 0 ? <Empty>{expenses.length === 0 ? `No expenses yet.${can("finance", "edit") ? " Press Add expense to write the first one." : ""}` : "No matching expenses."}</Empty> : (
        <>
          <p className="pb-3 text-[13px] text-dim">
            <span className="text-bright">{`${shown.length} ${shown.length === 1 ? "expense" : "expenses"}, ${money(totals.reduce((n, t) => n + t.total, 0))}`}</span>
            {totals.length > 1 && totals.map((t) => <span key={t.category}>{` · ${CATEGORIES[t.category]} ${money(t.total)}`}</span>)}
          </p>
          <div className="max-sm:hidden">
            <TableWrap columns="expenses">
              <thead><tr>{th("name", "Expense")}{th("date", "Date")}{th("category", "Category")}<Th align="right">Paid</Th>{th("aed", `In ${shownCode()}`, { align: "right" })}<Th align="right"><span className="sr-only">Actions</span></Th></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <Tr key={e.id}>
                    <Td className="max-w-[300px]"><NameCell icon="finance" name={e.vendor ?? CATEGORIES[e.category]} sub={e.notes} /></Td>
                    <Td className="num text-[12px] text-mute">{dayName(e.date)}</Td>
                    <Td><IdTag>{CATEGORIES[e.category]}</IdTag></Td>
                    <Td align="right" mono className="text-[12.5px]">{typed(e)}</Td>
                    <Td align="right" mono className="text-[12.5px] text-bright">{money(e.amountAed)}</Td>
                    <Td align="right">{actions(e)}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
          <ul className="flex flex-col gap-3 sm:hidden">
            {rows.map((e) => (
              <li key={e.id} className="m-lot m-bevel-raised">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-medium text-bright [overflow-wrap:anywhere]">{e.vendor ?? CATEGORIES[e.category]}</span>
                  <span className="num shrink-0 text-bright">{money(e.amountAed)}</span>
                </div>
                <div className="text-[13px] text-dim [overflow-wrap:anywhere]">{[dayName(e.date), CATEGORIES[e.category], e.currency !== shownCode() && typed(e), e.notes].filter(Boolean).join(" · ")}</div>
                {actions(e)}
              </li>
            ))}
          </ul>
          {pager}
        </>
      )}
      </PinBar>
      <DeleteConfirmModal
        open={!!deleting}
        title="Delete this expense?"
        subtitle={deleting ? `${[CATEGORIES[deleting.category], deleting.vendor, typed(deleting)].filter(Boolean).join(", ")}. It cannot be brought back in the app.` : undefined}
        count={1}
        confirmLabel="Delete expense"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => { if (deleting) await act(() => deleteExpense(deleting.id)); setDeleting(null); }}
      />
    </Part>
  );
}
