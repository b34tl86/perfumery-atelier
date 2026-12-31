"use client";

import { useRef, useState, type ReactNode } from "react";
import { cancelOrder, connectBottles, saveCustomer, saveOrder, setDelivered, setPaid, undoBottles } from "@/app/actions/orders";
import type { Customer } from "@/db/schema";
import { lotsFor, type Lot, type Perfume } from "@/lib/bottleLots";
import { printBrand } from "@/lib/brandAssets";
import { costMoney, money, profitMoney, shownCode } from "@/lib/currency";
import { openPrintWindow } from "@/lib/export";
import { CHANNELS, connectedOf, dayName, orderNumber, orderTotals, PAYMENT_METHODS, perfumeSize, priceId, sizesOf, STATUSES, subtotalOf, type OrderInput, type OrderLine } from "@/lib/orders";
import type { OrderRow } from "@/lib/orderStore";
import { receiptHtml } from "@/lib/receipt";
import { useBenchPrefs, useCan } from "./bench-prefs";
import { Modal } from "./Modal";
import { Field, localToday, PerfumeOptions, Refusal } from "./OrderFields";
import { Button, Chip, MoneyInput, NumberInput } from "./ui";
import { useAct } from "./useAct";

const bottles = (n: number) => `${n} ${n === 1 ? "bottle" : "bottles"}`;

export function OrderWindow({ order, customers, perfumes, lots, prices, today, onSaved, onClose }: {
  /** Null for a new one. */
  order: OrderRow | null;
  customers: Customer[];
  perfumes: Perfume[];
  lots: Lot[];
  prices: Record<string, number>;
  today: string;
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const form = !order || editing;
  return (
    <Modal
      open
      width="md"
      requireExplicitClose={form}
      title={order ? `${editing ? "Edit order" : "Order"} ${orderNumber(order.number)}` : "New order"}
      subtitle={order && !editing ? `${dayName(order.date, today)} · ${CHANNELS[order.channel]}` : undefined}
      onClose={onClose}
    >
      {form ? (
        <OrderForm order={order} customers={customers} perfumes={perfumes} lots={lots} prices={prices} onDone={(id) => { setEditing(false); onSaved(id); }} onCancel={() => (order ? setEditing(false) : onClose())} />
      ) : (
        <OrderView order={order} lots={lots} today={today} onEdit={() => setEditing(true)} onClose={onClose} />
      )}
    </Modal>
  );
}

/** What stays at the bottom of the window while the rest of it scrolls. */
const Foot = ({ children }: { children: ReactNode }) => <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-ink-700 bg-ink-900 px-4 py-3">{children}</div>;

function Sum({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return <div className={`flex justify-between gap-4 py-1 ${strong ? "font-medium text-bright" : "text-dim"}`}><dt>{label}</dt><dd className="num text-right">{children}</dd></div>;
}

type Step = "deliver" | "pay" | "cancel" | "refund";

export function OrderView({ order, lots, today, onEdit, onClose }: { order: OrderRow; lots: Lot[]; today: string; onEdit: () => void; onClose: () => void }) {
  const prefs = useBenchPrefs();
  const can = useCan();
  const canEdit = can("orders", "edit");
  const canCancel = can("orders", "full");
  const { busy, error, act, setError } = useAct();
  const [step, setStep] = useState<Step | null>(null);
  const t = orderTotals(order);
  const open = order.status === "open";
  const paid = !!order.paidOn;
  const goBack = t.connected;
  const print = () => {
    const res = openPrintWindow(receiptHtml(order, { name: prefs.houseName, ...printBrand(prefs, location.origin) }));
    setError(res.ok ? "" : (res.message ?? "The receipt could not be opened."));
  };
  const done = async (run: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    if ((await act(run)).ok) setStep(null);
  };
  return (
    <>
      <div className="space-y-4 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[15px] text-bright">{order.customer?.name ?? "No name"}</span>
          <Chip>{order.status === "delivered" && order.deliveredOn ? `Delivered ${dayName(order.deliveredOn, today)}` : STATUSES[order.status]}</Chip>
          <Chip dot={paid ? "m-glow-pip" : "bg-warn"}>{order.paidOn ? `Paid ${dayName(order.paidOn, today)}${order.paymentMethod ? `, ${order.paymentMethod}` : ""}` : "Unpaid"}</Chip>
          {order.refundedOn && <Chip>Refunded {dayName(order.refundedOn, today)}</Chip>}
        </div>
        {(order.customer?.phone || order.customer?.address) && <p className="text-[12px] text-dim">{[order.customer.phone, order.customer.address].filter(Boolean).join(" · ")}</p>}
        {order.notes && <p className="whitespace-pre-wrap text-[13px] text-dim">{order.notes}</p>}
        {order.items.map((i) => <Line key={i.id} item={i} lots={lots} today={today} open={open} closed={order.status === "cancelled"} />)}
        <dl className="ml-auto w-full max-w-[320px] text-[13.5px]">
          <Sum label="Perfumes">{money(t.subtotal)}</Sum>
          {t.discount > 0 && <Sum label="Discount">−{money(t.discount)}</Sum>}
          {t.shipping > 0 && <Sum label="Delivery charge">{money(t.shipping)}</Sum>}
          <Sum label="Total" strong>{money(t.total)}</Sum>
          {order.status !== "cancelled" && <Sum label="Profit">{t.profit === null ? <span className="font-sans">Connect all bottles first</span> : profitMoney(t.profit, t.unpriced)}</Sum>}
        </dl>
        <Refusal>{error}</Refusal>
      </div>
      <Foot>
        {step === null ? (
          <>
            {canEdit && open && <Button type="button" disabled={busy || t.connected < t.bottles} title={t.connected < t.bottles ? "Connect all bottles first" : undefined} onClick={() => setStep("deliver")}>Mark delivered</Button>}
            {canEdit && order.status === "delivered" && <Button type="button" disabled={busy} onClick={() => done(() => setDelivered(order.id, null))}>Not delivered yet</Button>}
            {canEdit && order.status !== "cancelled" && (paid
              ? <Button type="button" disabled={busy} onClick={() => done(() => setPaid(order.id, null))}>Mark unpaid</Button>
              : <Button type="button" disabled={busy} onClick={() => setStep("pay")}>Mark paid</Button>)}
            {canCancel && order.status === "cancelled" && paid && !order.refundedOn && <Button type="button" disabled={busy} onClick={() => setStep("refund")}>Record refund</Button>}
            <Button type="button" onClick={print}>Print receipt</Button>
            {canEdit && open && <Button type="button" disabled={busy} onClick={onEdit}>Edit</Button>}
            {canCancel && order.status !== "cancelled"
              ? <Button type="button" variant="danger" className="ml-auto" disabled={busy} onClick={() => setStep("cancel")}>Cancel order</Button>
              : <Button type="button" className="ml-auto" onClick={onClose}>Close</Button>}
          </>
        ) : (
          <StepForm key={step} step={step} paid={paid} back={goBack} busy={busy} onBack={() => { setError(""); setStep(null); }} onDone={(date, method) => done(() =>
            step === "deliver" ? setDelivered(order.id, date) : step === "pay" ? setPaid(order.id, { date, method }) : cancelOrder(order.id, date || null))} />
        )}
      </Foot>
    </>
  );
}

/** The one question a step still needs answered, in the place of the buttons. */
function StepForm({ step, paid, back, busy, onBack, onDone }: { step: Step; paid: boolean; back: number; busy: boolean; onBack: () => void; onDone: (date: string, method: string) => void }) {
  const cancelling = step === "cancel";
  const [date, setDate] = useState(() => (cancelling ? "" : localToday()));
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]);
  const asks = !cancelling || paid;
  const label = { deliver: "Delivered on", pay: "Paid on", cancel: "Money returned on (leave empty if not yet)", refund: "Money returned on" }[step];
  return (
    <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); onDone(date, method); }}>
      {cancelling && <p className="w-full text-[13px] text-bright">Cancel this order? {back > 0 ? `${bottles(back)} ${back === 1 ? "goes" : "go"} back into stock. ` : ""}The order stays in the list as cancelled, and this cannot be undone.</p>}
      {asks && <label className="!mb-0 min-w-0">{label}<input type="date" data-autofocus required={!cancelling} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" /></label>}
      {step === "pay" && <label className="!mb-0 min-w-0">How<select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1">{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>}
      <span className="ml-auto flex gap-2">
        <Button type="button" disabled={busy} onClick={onBack}>Back</Button>
        <Button type="submit" size="md" variant={cancelling ? "danger" : "primary"} disabled={busy}>{busy ? "Saving…" : { deliver: "Mark delivered", pay: "Mark paid", cancel: "Cancel order", refund: "Save refund" }[step]}</Button>
      </span>
    </form>
  );
}

function Line({ item, lots, today, open, closed }: { item: OrderLine; lots: Lot[]; today: string; open: boolean; closed: boolean }) {
  const { busy, error, act } = useAct();
  const canEdit = useCan()("orders", "edit");
  /** The lot that is still macerating and was chosen all the same: asked about once more. */
  const [asked, setAsked] = useState("");
  /** One id for each lot until the app has answered, so that pressing again after a lost answer connects nothing twice. */
  const ids = useRef(new Map<string, string>());
  const connected = connectedOf(item);
  const missing = item.qty - connected;
  const waiting = (l: Lot) => l.readyOn !== null && l.readyOn > today;
  // What is ready comes first.
  const { matching, others } = lotsFor(item, [...lots].sort((a, b) => Number(waiting(a)) - Number(waiting(b))));
  const same = others.filter((l) => l.perfumeKind === item.perfumeKind && l.perfumeId === item.perfumeId);
  const rest = others.filter((l) => !same.includes(l));
  const connect = async (lot: Lot) => {
    const key = `${lot.kind}:${lot.id}`;
    const id = ids.current.get(key) ?? crypto.randomUUID();
    ids.current.set(key, id);
    const res = await act(() => connectBottles({ id, orderItemId: item.id, lotKind: lot.kind, lotId: lot.id, units: Math.min(missing, lot.left) }));
    if (res.ok || !res.lost) ids.current.delete(key);
    if (res.ok) setAsked("");
  };
  const row = (lot: Lot, first: boolean, other = false) => {
    const key = `${lot.kind}:${lot.id}`;
    const waits = waiting(lot);
    const facts = [`${lot.left} left`, !other && lot.volumeMl !== item.volumeMl && "another size", waits ? `ready ${dayName(lot.readyOn!, today)}` : "ready"].filter(Boolean).join(", ");
    return (
      <li key={key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-(--m-line) py-2.5">
        <div className="min-w-0">
          <div className="text-[13.5px] text-bright">{other && `${lot.name}, `}{lot.code}, {lot.volumeMl} ml</div>
          <div className={`text-[12px] ${waits ? "text-warn" : "text-dim"}`}>{asked === key ? `Not ready until ${dayName(lot.readyOn!, today)}. Connect it all the same?` : facts}</div>
        </div>
        <Button type="button" variant={first && !waits ? "primary" : "default"} size="md" disabled={busy} aria-label={`Connect ${Math.min(missing, lot.left)} from ${lot.code}, ${lot.volumeMl} ml`} onClick={() => (waits && asked !== key ? setAsked(key) : connect(lot))}>
          {asked === key ? "Connect anyway" : `Connect ${Math.min(missing, lot.left)}`}
        </Button>
      </li>
    );
  };
  return (
    <section aria-label={perfumeSize(item)} className="m-lot m-bevel-raised">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-[14.5px] font-medium text-bright [overflow-wrap:anywhere]">{perfumeSize(item)}</h3>
        <span className="num text-bright">{item.qty} × {money(item.unitPriceAed)}</span>
      </div>
      {!closed && <div><Chip dot={missing > 0 ? "bg-warn" : "m-glow-pip"}>{`${connected} of ${item.qty} ${item.qty === 1 ? "bottle" : "bottles"} connected`}</Chip></div>}
      {item.moves.length > 0 && (
        <div>
          <h4 className="pb-1.5 text-[12px] text-mute">Connected</h4>
          <ul>
            {item.moves.map((m) => {
              const code = lots.find((l) => l.kind === m.lotKind && l.id === m.lotId)?.code ?? "Batch";
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 border-t border-(--m-line) py-2.5">
                  <div><div className="text-[13.5px] text-bright">{code}</div><div className="text-[12px] text-dim">{bottles(m.units)}, cost {costMoney(m.units * m.unitCostAed, m.unpriced)}</div></div>
                  {canEdit && open && <Button type="button" disabled={busy} aria-label={`Take back ${bottles(m.units)} of ${code}`} onClick={() => act(() => undoBottles(m.id))}>Take back</Button>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {canEdit && open && missing > 0 && (
        <div>
          <h4 className="pb-1.5 text-[12px] text-mute">Connect {missing} more from</h4>
          {matching.length + same.length > 0
            ? <ul>{[...matching, ...same].map((l, k) => row(l, k === 0 && matching.length > 0))}</ul>
            : <p className="border-t border-(--m-line) py-2.5 text-[13px] text-dim">No bottles of this perfume are left. Record a batch in Production, then connect them here.</p>}
          {rest.length > 0 && (
            <details className="border-t border-(--m-line) pt-2.5">
              <summary className="cursor-pointer text-[12px] text-dim hover:text-bright">Bottles of another perfume ({rest.length})</summary>
              <ul className="pt-2">{rest.map((l) => row(l, false, true))}</ul>
            </details>
          )}
        </div>
      )}
      <Refusal>{error}</Refusal>
    </section>
  );
}

type Draft = { id: string; perfume: string; volumeMl: number; qty: number; price: number | ""; /** Typed by hand: a price from the list does not replace it. */ own: boolean; connected: number; label: string };
const NEW = "new";

function OrderForm({ order, customers, perfumes, lots, prices, onDone, onCancel }: { order: OrderRow | null; customers: Customer[]; perfumes: Perfume[]; lots: Lot[]; prices: Record<string, number>; onDone: (id: string) => void; onCancel: () => void }) {
  const { busy, error, act, setError } = useAct();
  // Fixed when the window opens: the same order sent again is known by its id, an older copy by its rev.
  const [{ id, rev, newCustomerId }] = useState(() => ({ id: order?.id ?? crypto.randomUUID(), rev: order?.rev ?? null, newCustomerId: crypto.randomUUID() as string }));
  const blank = (): Draft => ({ id: crypto.randomUUID(), perfume: "", volumeMl: 50, qty: 1, price: "", own: false, connected: 0, label: "" });
  const [customer, setCustomer] = useState(order?.customerId ?? "");
  const [name, setName] = useState("");
  const [date, setDate] = useState(() => order?.date ?? localToday());
  const [channel, setChannel] = useState<OrderInput["channel"]>(order?.channel ?? "direct");
  const [lines, setLines] = useState<Draft[]>(() => order?.items.map((i) => ({ id: i.id, perfume: `${i.perfumeKind}:${i.perfumeId}`, volumeMl: i.volumeMl, qty: i.qty, price: i.unitPriceAed, own: true, connected: connectedOf(i), label: i.label })) ?? [blank()]);
  const [discount, setDiscount] = useState<number | "">(order?.discountAed || "");
  const [shipping, setShipping] = useState<number | "">(order?.shippingAed || "");
  const [notes, setNotes] = useState(order?.notes ?? "");

  const split = (value: string) => ({ kind: value.slice(0, value.indexOf(":")) as Perfume["kind"], id: value.slice(value.indexOf(":") + 1) });
  const change = (at: string, next: Partial<Draft>) => setLines((all) => all.map((l) => {
    if (l.id !== at) return l;
    const n = { ...l, ...next };
    if (!n.perfume) return n;
    const p = split(n.perfume);
    if (next.perfume) {
      const known = sizesOf(p.kind, p.id, prices, lots);
      if (known.length && !known.includes(n.volumeMl)) n.volumeMl = known[0];
    }
    if (!n.own && (next.perfume || next.volumeMl)) n.price = prices[priceId(p.kind, p.id, n.volumeMl)] ?? "";
    return n;
  }));
  const subtotal = subtotalOf(lines.map((l) => ({ qty: l.qty, unitPriceAed: l.price || 0 })));
  const total = subtotal - (discount || 0) + (shipping || 0);

  const save = async () => {
    const adding = customer === NEW;
    const res = await act(async () => {
      if (adding) {
        const made = await saveCustomer({ id: newCustomerId, name, phone: null, email: null, address: null, notes: null });
        if (!made.ok) return made;
      }
      return saveOrder({
        id, rev, date, channel, notes: notes || null, customerId: adding ? newCustomerId : customer || null, discountAed: discount || 0, shippingAed: shipping || 0,
        items: lines.map((l) => {
          const p = split(l.perfume);
          return { id: l.id, perfumeKind: p.kind, perfumeId: p.id, volumeMl: l.volumeMl, qty: l.qty, unitPriceAed: l.price || 0 };
        }),
      } satisfies OrderInput);
    });
    if (res.ok) onDone(id);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if ((discount || 0) > subtotal + 0.005) return setError("The discount is more than the perfumes cost."); void save(); }}>
      <div className="space-y-4 px-4 pb-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Field label="Customer" htmlFor="order-customer" className="col-span-2">
            <select id="order-customer" value={customer} onChange={(e) => setCustomer(e.target.value)}>
              <option value="">No name</option>
              <option value={NEW}>New customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.phone ? `${c.name} · ${c.phone}` : c.name}</option>)}
            </select>
          </Field>
          <Field label="Date" htmlFor="order-date"><input id="order-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Channel" htmlFor="order-channel">
            <select id="order-channel" value={channel} onChange={(e) => setChannel(e.target.value as OrderInput["channel"])}>
              {Object.entries(CHANNELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </Field>
          {customer === NEW && <Field label="New customer’s name" htmlFor="order-name" className="col-span-2 sm:col-span-4"><input id="order-name" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>}
        </div>
        {lines.map((l, k) => (
          <fieldset key={l.id} className="m-lot m-bevel-raised min-w-0">
            <legend className="sr-only">Perfume {k + 1}</legend>
            <div className="grid grid-cols-6 items-end gap-2.5">
              <Field label="Perfume" htmlFor={`perfume-${l.id}`} className="col-span-6">
                <select id={`perfume-${l.id}`} required disabled={l.connected > 0} value={l.perfume} onChange={(e) => change(l.id, { perfume: e.target.value })}>
                  <PerfumeOptions perfumes={perfumes} kept={order && l.label ? { value: l.perfume, label: l.label } : undefined} />
                </select>
              </Field>
              <Field label="Size ml" htmlFor={`size-${l.id}`} className="col-span-2"><NumberInput id={`size-${l.id}`} required min="0.1" step="any" disabled={l.connected > 0} value={l.volumeMl} onChange={(e) => change(l.id, { volumeMl: Number(e.target.value) })} /></Field>
              <Field label="Bottles" htmlFor={`qty-${l.id}`} className="col-span-2"><NumberInput id={`qty-${l.id}`} required min={Math.max(1, l.connected)} step="1" value={l.qty} onChange={(e) => change(l.id, { qty: Number(e.target.value) })} /></Field>
              <Field label={`Each (${shownCode()})`} htmlFor={`price-${l.id}`} className="col-span-2"><MoneyInput id={`price-${l.id}`} required min="0" value={l.price} onValue={(price) => change(l.id, { price, own: price !== "" })} /></Field>
            </div>
            {l.connected > 0 ? <p className="text-[12px] text-dim">{bottles(l.connected)} connected. Take {l.connected === 1 ? "it" : "them"} back to change the perfume or size.</p>
              : lines.length > 1 && <div><Button type="button" size="sm" onClick={() => setLines((all) => all.filter((x) => x.id !== l.id))} aria-label={`Remove perfume ${k + 1}`}>Remove</Button></div>}
          </fieldset>
        ))}
        <Button type="button" onClick={() => setLines((all) => [...all, blank()])}>+ Another perfume</Button>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label={`Discount (${shownCode()})`} htmlFor="order-discount"><MoneyInput id="order-discount" min="0" placeholder="0" value={discount} onValue={setDiscount} /></Field>
          <Field label={`Delivery charge (${shownCode()})`} htmlFor="order-shipping"><MoneyInput id="order-shipping" min="0" placeholder="0" value={shipping} onValue={setShipping} /></Field>
          <Field label="Notes, only for you" htmlFor="order-notes" className="col-span-2"><textarea id="order-notes" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        <Refusal>{error}</Refusal>
      </div>
      <Foot>
        <p aria-live="polite" className="mr-auto text-[14px] text-dim">Total <span className="num font-medium text-bright">{money(Math.max(0, total))}</span></p>
        <Button type="button" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" size="md" disabled={busy}>{busy ? "Saving…" : order ? "Save changes" : "Save order"}</Button>
      </Foot>
    </form>
  );
}
