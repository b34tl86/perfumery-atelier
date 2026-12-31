"use client";

import { useState } from "react";
import { saveExpense } from "@/app/actions/finance";
import type { Expense } from "@/db/schema";
import { BASE, CURRENCIES, money, shownCode } from "@/lib/currency";
import { CATEGORIES, type Category } from "@/lib/finance";
import { Modal } from "./Modal";
import { Field, localToday, Refusal } from "./OrderFields";
import { Button, NumberInput } from "./ui";
import { useAct } from "./useAct";

/** One expense, new or to be corrected. `start` fills in a new one. */
export function ExpenseWindow({ expense, start = {}, vendors, onClose }: { expense: Expense | null; start?: { category?: Category; notes?: string }; vendors: string[]; onClose: () => void }) {
  const { busy, error, act } = useAct();
  // Made once, so the same expense sent again is one.
  const [id] = useState(() => expense?.id ?? (crypto.randomUUID() as string));
  const [f, setF] = useState(() => ({
    date: expense?.date ?? localToday(), category: expense?.category ?? start.category ?? "materials", vendor: expense?.vendor ?? "",
    amount: expense?.amount ?? ("" as number | ""), currency: expense?.currency ?? shownCode(), notes: expense?.notes ?? start.notes ?? "",
  }));
  const set = (c: Partial<typeof f>) => setF((was) => ({ ...was, ...c }));
  const kept = expense && expense.amount === f.amount && expense.currency === f.currency;
  return (
    <Modal open width="card" title={expense ? "Edit expense" : "Add expense"} onClose={onClose} requireExplicitClose>
      <form onSubmit={async (e) => { e.preventDefault(); if ((await act(() => saveExpense({ ...f, id, isNew: !expense, amount: Number(f.amount) }))).ok) onClose(); }}>
        <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:px-6">
          <Field label="Amount" htmlFor="expense-amount">
            <NumberInput id="expense-amount" data-autofocus required min="0.001" max="100000000" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value === "" ? "" : Number(e.target.value) })} />
          </Field>
          <Field label="Currency" htmlFor="expense-currency">
            <select id="expense-currency" value={f.currency} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.label}</option>)}</select>
          </Field>
          {f.currency !== BASE && <p className="col-span-2 text-[12px] text-dim">{kept ? `Counted as ${money(expense.amountAed)}, at the rate of the day it was saved.` : `Turned into ${BASE} at today’s rate when you save, and kept at that.`}</p>}
          <Field label="Category" htmlFor="expense-category">
            <select id="expense-category" value={f.category} onChange={(e) => set({ category: e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </Field>
          <Field label="Date" htmlFor="expense-date"><input id="expense-date" type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Vendor" htmlFor="expense-vendor" className="col-span-2">
            <input id="expense-vendor" list="expense-vendors" maxLength={200} autoComplete="off" value={f.vendor} onChange={(e) => set({ vendor: e.target.value })} />
            <datalist id="expense-vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist>
          </Field>
          <Field label="Note" htmlFor="expense-notes" className="col-span-2"><input id="expense-notes" maxLength={2000} autoComplete="off" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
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
