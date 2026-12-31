"use client";

import { useState } from "react";
import { deleteBatchDirect, deleteOilBottlingRun, editOilBottlingRun } from "@/app/actions";
import { recordBottles, undoBottles } from "@/app/actions/orders";
import type { BottleMove } from "@/db/schema";
import type { Lot } from "@/lib/bottleLots";
import { costMoney } from "@/lib/currency";
import { dayName, REASONS, type OrderFull } from "@/lib/orders";
import { useCan } from "./bench-prefs";
import { NameCell, perfumeIcon, useListTable } from "./ListTable";
import { Modal } from "./Modal";
import { Field, localToday, Refusal } from "./OrderFields";
import { PinBar } from "./PinBar";
import { Button, Chip, DeleteConfirmModal, Empty, IdTag, LinkButton, menuItem, MoreMenu, NumberInput, SearchInput, Segmented, Stat, TableWrap, Td, Th, ToolField, Tr } from "./ui";
import { useAct } from "./useAct";

const keyOf = (l: { kind: Lot["kind"]; id: string }) => `${l.kind}:${l.id}`;
const SEARCH = "Perfume or batch code";
const heading = "text-[18px] font-medium tracking-[-0.01em] text-bright";

/** Bottles by the batch they are from, and the ones that left without an order. */
export function BottleStock({ lots, orders, otherMoves, today }: { lots: Lot[]; orders: OrderFull[]; otherMoves: BottleMove[]; today: string }) {
  const can = useCan();
  /** Correcting bottles is Production's or Inspired Oils' work, as it is there. */
  const may = (l: Lot, need: "edit" | "full") => can(l.kind === "batch" ? "production" : "oils", need);
  const [show, setShow] = useState<"stock" | "all">("stock");
  const { busy, error, act } = useAct();
  const removal = useAct();
  const [editing, setEditing] = useState<Lot | null>(null);
  const [deleting, setDeleting] = useState<Lot | null>(null);
  const count = { sold: new Map<string, number>(), waiting: new Map<string, number>(), other: new Map<string, number>() };
  const add = (to: Map<string, number>, m: BottleMove) => to.set(`${m.lotKind}:${m.lotId}`, (to.get(`${m.lotKind}:${m.lotId}`) ?? 0) + m.units);
  for (const o of orders) for (const i of o.items) for (const m of i.moves) add(o.status === "delivered" ? count.sold : count.waiting, m);
  for (const m of otherMoves) add(count.other, m);

  const stocked = lots.filter((l) => l.left > 0);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = (show === "stock" ? stocked : lots).filter((l) => `${l.name} ${l.code}`.toLowerCase().includes(needle));
  const waits = (l: Lot) => l.readyOn !== null && l.readyOn > today;
  const sum = (all: Lot[], of: (l: Lot) => number) => all.reduce((s, l) => s + of(l), 0);
  const resting = stocked.filter(waits);
  const ready = stocked.filter((l) => !waits(l));
  // The sizes of one production share its code.
  const readyBatches = new Set(ready.map((l) => `${l.code} ${l.perfumeId}`)).size;
  const next = resting.map((l) => l.readyOn!).sort()[0];
  const byKey = new Map(lots.map((l) => [keyOf(l), l]));
  const right = { align: "right" } as const;
  const bottles = useListTable("orders", shown, {
    name: (l) => l.name, made: (l) => l.made, sold: (l) => count.sold.get(keyOf(l)) ?? 0, waiting: (l) => count.waiting.get(keyOf(l)) ?? 0, other: (l) => count.other.get(keyOf(l)) ?? 0,
    left: (l) => l.left, ready: (l) => (waits(l) ? l.readyOn : ""), value: (l) => l.left * l.unitCostAed,
  }, "name");
  const lotOf = (m: BottleMove) => byKey.get(`${m.lotKind}:${m.lotId}`);
  const others = useListTable("orders", otherMoves, { name: (m) => lotOf(m)?.name, date: (m) => m.date, reason: (m) => REASONS[m.reason], note: (m) => m.note, units: (m) => m.units }, "date", true);
  const search = (text: string) => { setQuery(text); bottles.setPage(1); };
  return (
    <div className="space-y-[18px]">
      <div className="m-kpis">
        <Stat label="Bottles left" value={String(sum(stocked, (l) => l.left))} sub={`from ${sum(lots, (l) => l.made)} made`} />
        <Stat label="Ready to sell" value={String(sum(ready, (l) => l.left))} sub={`in ${readyBatches} ${readyBatches === 1 ? "batch" : "batches"}`} />
        <Stat label="Still macerating" value={String(sum(resting, (l) => l.left))} sub={next ? `first ready ${dayName(next, today)}` : "none waiting"} />
        <Stat label="Value at cost" value={costMoney(sum(stocked, (l) => l.left * l.unitCostAed), Math.max(0, ...stocked.map((l) => l.unpriced)))} sub="what they cost to make" />
      </div>
      <section className="ov-card m-section min-w-0" aria-label="Bottles by batch">
        <h2 className={heading}>Bottles by batch</h2>
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder={SEARCH} /></ToolField>
          <div className="m-view"><Segmented label="Which batches" options={{ stock: "In stock", all: "All" }} value={show} onChange={(s) => { setShow(s); bottles.setPage(1); }} /></div>
        </div>
        <Refusal>{removal.error}</Refusal>
        <PinBar title="Bottles by batch" search={query} onSearch={search} placeholder={SEARCH}>
        {shown.length === 0 ? <Empty>{needle ? "No matching bottles." : lots.length ? "No bottles left." : "No bottles yet. Record a batch in Production first."}</Empty> : (
          <TableWrap columns="bottles">
            <thead><tr>{bottles.th("name", "Perfume")}{bottles.th("made", "Made", right)}{bottles.th("sold", "Sold", right)}{bottles.th("waiting", "On orders", right)}{bottles.th("other", "Other", right)}{bottles.th("left", "Left", right)}{bottles.th("ready", "Ready", { className: "!pl-6" })}{bottles.th("value", "Value", right)}<Th align="right"><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {bottles.rows.map((l) => (
                <Tr key={keyOf(l)}>
                  <Td className="max-w-[300px]"><NameCell icon={perfumeIcon(l.perfumeKind)} name={l.name} sub={`${l.code} · ${l.volumeMl} ml`} /></Td>
                  <Td align="right" mono className="text-[12.5px]">{l.made}</Td>
                  <Td align="right" mono className="text-[12.5px]">{count.sold.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono className="text-[12.5px]">{count.waiting.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono className="text-[12.5px]">{count.other.get(keyOf(l)) ?? 0}</Td>
                  <Td align="right" mono className="text-[12.5px] font-medium text-bright">{l.left}</Td>
                  <Td className="!pl-6">{waits(l) ? <Chip dot="bg-warn">{dayName(l.readyOn!, today)}</Chip> : <Chip>Ready</Chip>}</Td>
                  <Td align="right" mono className="text-[12.5px] text-bright">{costMoney(l.left * l.unitCostAed, l.unpriced)}</Td>
                  <Td align="right">
                    <span className="flex justify-end gap-2">
                      {may(l, "edit") && (l.kind === "batch"
                        ? <LinkButton href={`/production?edit=${l.id}`} aria-label={`Edit ${l.name}, ${l.code}, ${l.volumeMl} ml`}>Edit</LinkButton>
                        : <Button type="button" aria-label={`Edit ${l.name}, ${l.code}, ${l.volumeMl} ml`} onClick={() => setEditing(l)}>Edit</Button>)}
                      {may(l, "full") && <MoreMenu about={`More for ${l.name}, ${l.code}, ${l.volumeMl} ml`}><button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleting(l)}>Delete bottles</button></MoreMenu>}
                    </span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        </PinBar>
        {bottles.pager}
      </section>
      <section className="ov-card m-section min-w-0" aria-label="Gifts, testers and other">
        <h2 className={heading}>Gifts, testers and other</h2>
        <Refusal>{error}</Refusal>
        {otherMoves.length === 0 ? <Empty>Bottles that were given away, used as testers, damaged, or sold before you kept orders here are listed in this place.</Empty> : (
          <TableWrap columns="gifts">
            <thead><tr>{others.th("name", "Perfume")}{others.th("date", "Date")}{others.th("reason", "Reason")}{others.th("note", "Note")}{others.th("units", "Bottles", right)}<Th align="right"><span className="sr-only">Undo</span></Th></tr></thead>
            <tbody>
              {others.rows.map((m) => {
                const l = lotOf(m);
                return (
                  <Tr key={m.id}>
                    <Td className="max-w-[300px]"><NameCell icon={perfumeIcon(l?.perfumeKind ?? "formula")} name={l?.name ?? "—"} sub={l && `${l.code} · ${l.volumeMl} ml`} /></Td>
                    <Td className="num text-[12px] text-mute">{dayName(m.date, today)}</Td>
                    <Td><IdTag>{REASONS[m.reason]}</IdTag></Td>
                    <Td className="max-w-[240px] truncate text-[13px] text-dim">{m.note}</Td>
                    <Td align="right" mono className="text-[12.5px] text-bright">{m.units}</Td>
                    <Td align="right">{can("orders", "edit") && <Button type="button" disabled={busy} aria-label={`Undo ${REASONS[m.reason]} of ${dayName(m.date, today)}`} onClick={() => act(() => undoBottles(m.id))}>Undo</Button>}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        {others.pager}
      </section>
      {editing && <EditRun lot={editing} onClose={() => setEditing(null)} />}
      <DeleteConfirmModal
        open={!!deleting}
        title={deleting ? `Delete ${deleting.name}, ${deleting.code}, ${deleting.volumeMl} ml?` : undefined}
        subtitle={`For bottles recorded by mistake. The ${deleting?.kind === "batch" ? "batch also goes from Production, and the materials" : "oil, alcohol and additives"} it took go back to your stock. You can restore them from Deleted items. For bottles you sold, gave away or broke, use Record bottles instead.`}
        count={1}
        confirmLabel="Delete bottles"
        loading={removal.busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await removal.act(() => (deleting.kind === "batch" ? deleteBatchDirect(deleting.id) : deleteOilBottlingRun(deleting.id)));
          setDeleting(null);
        }}
      />
    </div>
  );
}

function EditRun({ lot, onClose }: { lot: Lot; onClose: () => void }) {
  const { busy, error, act } = useAct();
  const [f, setF] = useState({ code: lot.code, date: lot.date, units: lot.made, volumeMl: lot.volumeMl });
  return (
    <Modal open width="card" title="Edit bottles" subtitle={lot.name} onClose={onClose} requireExplicitClose>
      <form onSubmit={async (e) => { e.preventDefault(); if ((await act(() => editOilBottlingRun(lot.id, f))).ok) onClose(); }}>
        <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:px-6">
          <Field label="Batch code" htmlFor="run-code"><input id="run-code" required maxLength={60} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label="Date" htmlFor="run-date"><input id="run-date" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Bottles made" htmlFor="run-units"><NumberInput id="run-units" required min={Math.max(1, lot.made - lot.left)} max="10000" step="1" value={f.units} onChange={(e) => setF({ ...f, units: Number(e.target.value) })} /></Field>
          <Field label="Size (ml)" htmlFor="run-size"><NumberInput id="run-size" required min="0" step="any" value={f.volumeMl} onChange={(e) => setF({ ...f, volumeMl: Number(e.target.value) })} /></Field>
          <p className="col-span-2 text-[12px] text-dim">Another number or size also corrects the oil, alcohol and additives in your stock. If there is too little left, that stock goes to zero.</p>
          {error && <div className="col-span-2"><Refusal>{error}</Refusal></div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-ink-700 px-4 py-3 sm:px-6">
          <Button type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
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
