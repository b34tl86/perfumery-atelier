"use client";

import { useState } from "react";
import { recordBottles, undoBottles } from "@/app/actions/orders";
import type { BottleMove } from "@/db/schema";
import type { Lot } from "@/lib/bottleLots";
import { costMoney } from "@/lib/currency";
import { dayName, REASONS, type OrderFull } from "@/lib/orders";
import { Modal } from "./Modal";
import { Field, localToday, Refusal } from "./OrderFields";
import { Button, Chip, Empty, NumberInput, Segmented, Stat, TableWrap, Td, Th, Tr } from "./ui";
import { useAct } from "./useAct";

const keyOf = (l: { kind: Lot["kind"]; id: string }) => `${l.kind}:${l.id}`;
const heading = "text-[18px] font-medium tracking-[-0.01em] text-bright";

/** Bottles by the batch they are from, and the ones that left without an order. */
export function BottleStock({ lots, orders, otherMoves, today }: { lots: Lot[]; orders: OrderFull[]; otherMoves: BottleMove[]; today: string }) {
  const [show, setShow] = useState<"stock" | "all">("stock");
  const { busy, error, act } = useAct();
  const count = { sold: new Map<string, number>(), waiting: new Map<string, number>(), other: new Map<string, number>() };
  const add = (to: Map<string, number>, m: BottleMove) => to.set(`${m.lotKind}:${m.lotId}`, (to.get(`${m.lotKind}:${m.lotId}`) ?? 0) + m.units);
  for (const o of orders) for (const i of o.items) for (const m of i.moves) add(o.status === "delivered" ? count.sold : count.waiting, m);
  for (const m of otherMoves) add(count.other, m);

  const stocked = lots.filter((l) => l.left > 0);
  const shown = show === "stock" ? stocked : lots;
  const waits = (l: Lot) => l.readyOn !== null && l.readyOn > today;
  const sum = (all: Lot[], of: (l: Lot) => number) => all.reduce((s, l) => s + of(l), 0);
  const resting = stocked.filter(waits);
  const ready = stocked.filter((l) => !waits(l));
  const next = resting.map((l) => l.readyOn!).sort()[0];
  const byKey = new Map(lots.map((l) => [keyOf(l), l]));
  return (
    <div className="space-y-[18px]">
      <div className="m-kpis">
        <Stat label="Bottles left" value={String(sum(stocked, (l) => l.left))} sub={`from ${sum(lots, (l) => l.made)} made`} />
        <Stat label="Ready to sell" value={String(sum(ready, (l) => l.left))} sub={`in ${ready.length} ${ready.length === 1 ? "batch" : "batches"}`} />
        <Stat label="Still macerating" value={String(sum(resting, (l) => l.left))} sub={next ? `first ready ${dayName(next, today)}` : "none waiting"} />
        <Stat label="Value at cost" value={costMoney(sum(stocked, (l) => l.left * l.unitCostAed), Math.max(0, ...stocked.map((l) => l.unpriced)))} sub="what they cost to make" />
      </div>
      <section className="ov-card m-section min-w-0" aria-label="Bottles by batch">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={heading}>Bottles by batch</h2>
          <Segmented label="Which batches" options={{ stock: "In stock", all: "All" }} value={show} onChange={setShow} />
        </div>
        {shown.length === 0 ? <Empty>{lots.length ? "No bottles left." : "No bottles yet. Record a batch in Production first."}</Empty> : (
          <TableWrap>
            <thead><tr><Th>Perfume</Th><Th>Batch</Th><Th align="right">Size</Th><Th align="right">Made</Th><Th align="right">Sold</Th><Th align="right">On orders</Th><Th align="right">Other</Th><Th align="right">Left</Th><Th className="!pl-6">Ready</Th><Th align="right">Value</Th></tr></thead>
            <tbody>
              {shown.map((l) => (
                <Tr key={keyOf(l)}>
                  <Td className="max-w-[220px] truncate font-medium text-bright">{l.name}</Td>
                  <Td>{l.code}</Td>
                  <Td align="right" mono>{l.volumeMl} ml</Td>
                  <Td align="right" mono>{l.made}</Td>
                  <Td align="right" mono>{count.sold.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono>{count.waiting.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono>{count.other.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono className="font-medium text-bright">{l.left}</Td>
                  <Td className="!pl-6">{waits(l) ? <Chip dot="bg-warn">{dayName(l.readyOn!, today)}</Chip> : <Chip>Ready</Chip>}</Td>
                  <Td align="right" mono className="text-bright">{costMoney(l.left * l.unitCostAed, l.unpriced)}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </section>
      <section className="ov-card m-section min-w-0" aria-label="Gifts, testers and other">
        <h2 className={heading}>Gifts, testers and other</h2>
        <Refusal>{error}</Refusal>
        {otherMoves.length === 0 ? <Empty>Bottles that were given away, used as testers, damaged, or sold before you kept orders here are listed in this place.</Empty> : (
          <TableWrap>
            <thead><tr><Th>Date</Th><Th>Perfume</Th><Th>Batch</Th><Th>Reason</Th><Th>Note</Th><Th align="right">Bottles</Th><Th align="right"><span className="sr-only">Undo</span></Th></tr></thead>
            <tbody>
              {otherMoves.map((m) => {
                const l = byKey.get(`${m.lotKind}:${m.lotId}`);
                return (
                  <Tr key={m.id}>
                    <Td className="text-bright">{dayName(m.date, today)}</Td>
                    <Td>{l ? `${l.name}, ${l.volumeMl} ml` : "—"}</Td>
                    <Td>{l?.code ?? "—"}</Td>
                    <Td>{REASONS[m.reason]}</Td>
                    <Td className="max-w-[240px] truncate">{m.note}</Td>
                    <Td align="right" mono>{m.units}</Td>
                    <Td align="right"><Button type="button" disabled={busy} aria-label={`Undo ${REASONS[m.reason]} of ${dayName(m.date, today)}`} onClick={() => act(() => undoBottles(m.id))}>Undo</Button></Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </section>
    </div>
  );
}

type Reason = Exclude<BottleMove["reason"], "order">;

export function RecordBottles({ lots, onClose }: { lots: Lot[]; onClose: () => void }) {
  const { busy, error, act } = useAct();
  const stocked = lots.filter((l) => l.left > 0);
  // One id for as long as the window is open, so the same record sent again counts once.
  const [id] = useState(() => crypto.randomUUID() as string);
  const [lot, setLot] = useState("");
  const [reason, setReason] = useState<Reason>("gift");
  const [units, setUnits] = useState(1);
  const [date, setDate] = useState(localToday);
  const [note, setNote] = useState("");
  const from = stocked.find((l) => keyOf(l) === lot);
  return (
    <Modal open width="card" title="Record bottles" subtitle="For bottles that left without an order." onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (from && (await act(() => recordBottles({ id, lotKind: from.kind, lotId: from.id, reason, units, date, note: note || null }))).ok) onClose();
      }}>
        <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:px-6">
          <Field label="Batch" htmlFor="move-lot" className="col-span-2">
            <select id="move-lot" required value={lot} onChange={(e) => setLot(e.target.value)}>
              <option value="">Choose…</option>
              {stocked.map((l) => <option key={keyOf(l)} value={keyOf(l)}>{`${l.name}, ${l.volumeMl} ml · ${l.code} · ${l.left} left`}</option>)}
            </select>
          </Field>
          <Field label="Reason" htmlFor="move-reason">
            <select id="move-reason" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
              {Object.entries(REASONS).filter(([k]) => k !== "order").map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </Field>
          <Field label="Bottles" htmlFor="move-units"><NumberInput id="move-units" required min="1" max={from?.left} step="1" value={units} onChange={(e) => setUnits(Number(e.target.value))} /></Field>
          <Field label="Date" htmlFor="move-date"><input id="move-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Note" htmlFor="move-note"><input id="move-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {error && <div className="col-span-2"><Refusal>{error}</Refusal></div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-ink-700 px-4 py-3 sm:px-6">
          <Button type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>{busy ? "Saving…" : "Record"}</Button>
        </div>
      </form>
    </Modal>
  );
}
