"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteCustomer, saveCustomer } from "@/app/actions/orders";
import type { Customer } from "@/db/schema";
import { dayName, groupBy, type OrderFull } from "@/lib/orders";
import { Modal } from "./Modal";
import { Field, Refusal } from "./OrderFields";
import { Button, DeleteConfirmModal, Empty, menuItem, MoreMenu, SearchInput, TableWrap, Td, Th, ToolField, Tr } from "./ui";
import { useAct } from "./useAct";

export function CustomersPanel({ customers, orders, adding, onAdded }: { customers: Customer[]; orders: OrderFull[]; /** The page's own button was pressed. */ adding: boolean; onAdded: () => void }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const { busy, error, act } = useAct();
  const needle = query.trim().toLowerCase();
  const shown = customers.filter((c) => [c.name, c.phone, c.email].join(" ").toLowerCase().includes(needle));
  const of = groupBy(orders.filter((o) => o.status !== "cancelled"), (o) => o.customerId);
  return (
    <section className="ov-card m-section min-w-0" aria-label="Customers">
      <div className="m-toolbar">
        <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} placeholder="Name, phone or email" /></ToolField>
      </div>
      <Refusal>{error}</Refusal>
      {shown.length === 0 ? <Empty>{customers.length ? "No matching customers." : "No customers yet. Add one here, or while you write an order."}</Empty> : (
        <TableWrap>
          <thead><tr><Th>Name</Th><Th className="max-sm:hidden">Contact</Th><Th align="right">Orders</Th><Th className="!pl-6 max-sm:hidden">Last order</Th><Th align="right"><span className="sr-only">Actions</span></Th></tr></thead>
          <tbody>
            {shown.map((c) => {
              const theirs = of.get(c.id) ?? [];
              const last = theirs.map((o) => o.date).sort().at(-1);
              return (
                <Tr key={c.id}>
                  <Td className="max-w-[240px] truncate"><Link href={`/orders/customers/${c.id}`} className="font-medium text-bright hover:text-jade">{c.name}</Link></Td>
                  <Td className="max-w-[240px] truncate max-sm:hidden">{c.phone ?? c.email ?? "—"}</Td>
                  <Td align="right" mono>{theirs.length}</Td>
                  <Td className="!pl-6 max-sm:hidden">{last ? dayName(last) : "—"}</Td>
                  <Td align="right">
                    <span className="flex justify-end gap-2">
                      <Button type="button" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>Edit</Button>
                      <MoreMenu about={`More for ${c.name}`}><button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleting(c)}>Delete customer</button></MoreMenu>
                    </span>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}
      {(adding || editing) && <CustomerWindow key={editing?.id ?? "new"} customer={editing} onClose={() => { setEditing(null); onAdded(); }} />}
      <DeleteConfirmModal
        open={!!deleting}
        title={deleting ? `Delete ${deleting.name}?` : undefined}
        subtitle="Their name, contact details and notes are erased and cannot be brought back in the app. Their orders stay, without a name."
        count={1}
        confirmLabel="Delete customer"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => { if (deleting) await act(() => deleteCustomer(deleting.id)); setDeleting(null); }}
      />
    </section>
  );
}

function CustomerWindow({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const { busy, error, act } = useAct();
  const [id] = useState(() => customer?.id ?? (crypto.randomUUID() as string));
  const [f, setF] = useState({ name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "", address: customer?.address ?? "", notes: customer?.notes ?? "" });
  const box = (key: keyof typeof f, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} htmlFor={`customer-${key}`} className={key === "name" || key === "address" || key === "notes" ? "col-span-2" : ""}>
      <input id={`customer-${key}`} autoComplete="off" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...more} />
    </Field>
  );
  return (
    <Modal open width="card" title={customer ? "Edit customer" : "New customer"} onClose={onClose} requireExplicitClose>
      <form onSubmit={async (e) => { e.preventDefault(); if ((await act(() => saveCustomer({ id, ...f }))).ok) onClose(); }}>
        <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:px-6">
          {box("name", "Name", { required: true, maxLength: 200 })}
          {box("phone", "Phone", { type: "tel", maxLength: 60 })}
          {box("email", "Email", { type: "email", maxLength: 200 })}
          {box("address", "Address", { maxLength: 500 })}
          {box("notes", "Notes", { maxLength: 2000 })}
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
