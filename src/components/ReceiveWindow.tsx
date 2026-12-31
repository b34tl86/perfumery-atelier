"use client";

import { useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { receiveOrder } from "@/app/actions";
import { logDelivery } from "@/app/actions/finance";
import type { Ingredient } from "@/db/schema";
import { money, shownCode } from "@/lib/currency";
import { lotAfter } from "@/lib/delivery";
import { grams } from "@/lib/format";
import { useCan } from "./bench-prefs";
import { Modal } from "./Modal";
import { Blend, Button, MoneyInput, NumberInput } from "./ui";

export type Arriving = { material: Ingredient; expectedG: number; supplier: string | null; /** It is on an order list, which can keep what is missing. */ keepsRest: boolean };
export type Received = { material: Ingredient; transactionId: string; grams: number; keepRest: boolean; supplier: string | null; newStock: number };

type Row = Arriving & {
  /** Made once, so the same delivery sent again is counted once. */
  transactionId: string;
  gramsIn: number;
  paid: number | "";
  from: string;
  lot: string;
  expiry: string;
  updatePrice: boolean;
  keepRest: boolean;
  /** Put what it cost in Finance too. */
  log: boolean;
  shipping: number | "";
  error: string;
  /** Sent without an answer: it may be in, so it can only be sent again as it was. */
  unsure: boolean;
};

/** What really arrived: the grams, and when known the price, supplier, lot and expiry. */
export function ReceiveWindow({ items, onReceived, onClose }: { items: Arriving[]; onReceived: (done: Received[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() =>
    items.map((i) => ({ ...i, transactionId: crypto.randomUUID(), gramsIn: i.expectedG, paid: "", from: i.supplier ?? "", lot: "", expiry: "", updatePrice: false, keepRest: true, log: true, shipping: "", error: "", unsure: false })),
  );
  const [saving, setSaving] = useState(false);
  /** Received, but not in Finance. */
  const [unlogged, setUnlogged] = useState<string[]>([]);
  const logs = useCan()("finance", "edit");
  const change = (id: string, c: Partial<Row>) => setRows((all) => all.map((r) => (r.transactionId === id ? { ...r, ...c } : r)));

  async function confirm(form: HTMLFormElement) {
    if (saving) return;
    // The browser cannot point at a box inside closed details, and would refuse without a word.
    form.querySelector("input:invalid")?.closest("details")?.setAttribute("open", "");
    if (!form.reportValidity()) return;
    setSaving(true);
    const done: Received[] = [];
    const left: Row[] = [];
    const missed: string[] = [];
    try {
      for (const r of rows) {
        const { material, transactionId, gramsIn, lot, expiry } = r;
        const supplier = r.from.trim() || null;
        try {
          const res = await receiveOrder({ transactionId, ingredientId: material.id, grams: gramsIn, paid: r.paid === "" ? null : r.paid, supplier, lot, expiry, updatePrice: r.updatePrice && !!r.paid });
          if (res.ok) {
            done.push({ material, transactionId, grams: gramsIn, keepRest: r.keepsRest && r.keepRest, supplier, newStock: res.newStock });
            // It is in stock whatever becomes of this.
            if (logs && r.log && r.paid && !(await logDelivery({ transactionId, shippingAed: r.shipping || null }).catch(() => ({ ok: false }))).ok) missed.push(material.name);
          } else left.push({ ...r, error: res.error, unsure: false });
        } catch (err) {
          unstable_rethrow(err);
          left.push({ ...r, error: "No answer from the app. Press Confirm again: it will not be counted twice. If you close this instead, check the stock first: it may already be in.", unsure: true });
        }
      }
    } finally {
      setSaving(false);
      if (done.length) onReceived(done);
    }
    setRows(left);
    setUnlogged((was) => [...was, ...missed]);
    if (!left.length && !missed.length && !unlogged.length) onClose();
  }

  const one = items.length === 1;
  const lost = unlogged.length > 0 && <p role="alert" className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">Received, but the expense may not be saved. Check Finance for {unlogged.join(", ")}, and add it if it is missing.</p>;
  if (!rows.length)
    return (
      <Modal open onClose={onClose} width="card" title="Received">
        <div className="space-y-4 px-4 pb-4 sm:px-6">{lost}<Button type="button" onClick={onClose}>Close</Button></div>
      </Modal>
    );
  return (
    <Modal open onClose={() => !saving && onClose()} width="card" title={rows.length === 1 ? `Receive ${rows[0].material.name}` : `Receive ${rows.length} materials`}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void confirm(e.currentTarget);
        }}
      >
        {lost && <div className="px-4 pt-1 sm:px-6">{lost}</div>}
        <ul className="divide-y divide-ink-700 px-4 sm:px-6">
          {rows.map((r, n) => (
            <li key={r.transactionId} className="py-3">
              <fieldset disabled={saving || r.unsure} className="min-w-0 space-y-3">
                {one ? (
                  <div className="grid grid-cols-2 gap-3">
                    <GramsBox r={r} first onChange={change} />
                    <PaidBox r={r} onChange={change} />
                    <Rest r={r} onChange={change} />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-[minmax(0,1fr)_8rem] items-end gap-3">
                      <h3 className="self-center text-[13.5px] font-medium text-bright [overflow-wrap:anywhere]">{r.material.name}</h3>
                      <GramsBox r={r} first={n === 0} onChange={change} />
                    </div>
                    <details>
                      <summary className="w-fit cursor-pointer py-1 text-[12px] text-dim hover:text-bright">Details<span className="sr-only"> for {r.material.name}</span></summary>
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <PaidBox r={r} onChange={change} />
                        <Rest r={r} onChange={change} />
                      </div>
                    </details>
                  </>
                )}
                <Choices r={r} onChange={change} />
                <ExpenseChoice id={idOf(r, "shipping")} paid={r.paid} log={r.log} shipping={r.shipping} onChange={(c) => change(r.transactionId, c)} />
              </fieldset>
              {r.error && <p role="alert" className="mt-3 rounded border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">{r.error}</p>}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-ink-700 px-4 py-3.5 sm:px-6">
          <Button type="submit" variant="primary" disabled={saving}><Blend>{saving ? "Saving…" : "Confirm received"}</Blend></Button>
          <Button type="button" disabled={saving} onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}

type BoxProps = { r: Row; onChange: (id: string, c: Partial<Row>) => void };
const idOf = (r: Row, box: string) => `receive-${box}-${r.transactionId}`;

function GramsBox({ r, first, onChange }: BoxProps & { first: boolean }) {
  return (
    <div>
      <label htmlFor={idOf(r, "grams")}>Grams received</label>
      <NumberInput
        id={idOf(r, "grams")}
        data-autofocus={first || undefined}
        required
        min={0.001}
        max={1_000_000}
        step="any"
        inputMode="decimal"
        value={r.gramsIn}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(r.transactionId, { gramsIn: Number(e.target.value) })}
      />
    </div>
  );
}

function PaidBox({ r, onChange }: BoxProps) {
  return (
    <div>
      <label htmlFor={idOf(r, "paid")}>Price paid ({shownCode()})</label>
      <MoneyInput id={idOf(r, "paid")} min={0} inputMode="decimal" placeholder="For all of it" value={r.paid} onValue={(paid) => onChange(r.transactionId, { paid })} />
      {!!r.paid && r.gramsIn > 0 && <p className="num mt-1 text-[11.5px] text-mute">{money(r.paid / r.gramsIn)} per gram</p>}
    </div>
  );
}

function Rest({ r, onChange }: BoxProps) {
  const set = (c: Partial<Row>) => onChange(r.transactionId, c);
  return (
    <>
      <div className="col-span-2">
        <label htmlFor={idOf(r, "from")}>Supplier</label>
        <input id={idOf(r, "from")} list={idOf(r, "names")} maxLength={120} autoComplete="off" value={r.from} onChange={(e) => set({ from: e.target.value })} />
        <datalist id={idOf(r, "names")}>{r.material.suppliers.map((o, k) => <option key={k} value={o.name} />)}</datalist>
      </div>
      <div>
        <label htmlFor={idOf(r, "lot")}>Lot number</label>
        <input id={idOf(r, "lot")} maxLength={80} autoComplete="off" value={r.lot} onChange={(e) => set({ lot: e.target.value })} />
      </div>
      <div>
        <label htmlFor={idOf(r, "expiry")}>Expiry date</label>
        <input id={idOf(r, "expiry")} type="date" value={r.expiry} onChange={(e) => set({ expiry: e.target.value })} />
      </div>
    </>
  );
}

/** For who may add expenses, once there is a price: the delivery is put in Finance as well. */
export function ExpenseChoice({ id, paid, log, shipping, onChange }: { id: string; paid: number | ""; log: boolean; shipping: number | ""; onChange: (c: { log?: boolean; shipping?: number | "" }) => void }) {
  if (!useCan()("finance", "edit") || !paid) return null;
  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-bright">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={log} onChange={(e) => onChange({ log: e.target.checked })} />
        <span>Also log as expense</span>
      </label>
      {log && (
        <div className="max-w-[220px]">
          <label htmlFor={id}>Shipping and customs ({shownCode()})</label>
          <MoneyInput id={id} min={0} inputMode="decimal" placeholder="If there was any" value={shipping} onValue={(v) => onChange({ shipping: v })} />
        </div>
      )}
    </div>
  );
}

/** What else the delivery changes, said before it is confirmed. */
function Choices({ r, onChange }: BoxProps) {
  const can = useCan();
  const { material: m, gramsIn, paid } = r;
  const missing = Number((r.expectedG - gramsIn).toFixed(3));
  const lot = r.lot.trim();
  const after = lotAfter(m, { lot: lot || null, expiry: r.expiry || null });
  const keepsOwn = (lot && after.lotNumber !== lot) || (r.expiry && after.expiryDate !== r.expiry);
  const tick = (label: string, checked: boolean, c: (on: boolean) => Partial<Row>) => (
    <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-bright">
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={checked} onChange={(e) => onChange(r.transactionId, c(e.target.checked))} />
      <span>{label}</span>
    </label>
  );
  return (
    <>
      {can("materials", "edit") && !!paid && gramsIn > 0 &&
        tick(`Use ${money(paid / gramsIn)} per gram as the material's price (now ${m.pricePerG > 0 ? money(m.pricePerG) : "none"})`, r.updatePrice, (updatePrice) => ({ updatePrice }))}
      {r.keepsRest && gramsIn > 0 && missing >= 0.005 && tick(`Keep the other ${grams(missing)} on order`, r.keepRest, (keepRest) => ({ keepRest }))}
      {keepsOwn && (
        <p className="text-[12px] text-dim">
          You still have {grams(m.stockG)} of the earlier lot, so the material keeps its lot and expiry. This delivery&apos;s are kept in its stock history.
        </p>
      )}
    </>
  );
}
