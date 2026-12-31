"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteCustomer, saveCustomer } from "@/app/actions/orders";
import type { Customer } from "@/db/schema";
import { dayName, groupBy, type OrderFull } from "@/lib/orders";
import { useCan } from "./bench-prefs";
import { NameCell, useListTable } from "./ListTable";
import { Modal } from "./Modal";
import { Field, Refusal } from "./OrderFields";
import { PinBar } from "./PinBar";
import { Button, DeleteConfirmModal, Empty, menuItem, MoreMenu, SearchInput, TableWrap, Td, Th, ToolField, Tr } from "./ui";
import { useAct } from "./useAct";

const SEARCH = "Name, phone or email";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");

export function CustomersPanel({ customers, orders, adding, onAdded }: { customers: Customer[]; orders: OrderFull[]; /** The page's own button was pressed. */ adding: boolean; onAdded: () => void }) {
  const can = useCan();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const { busy, error, act } = useAct();
  const needle = query.trim().toLowerCase();
  const shown = customers.filter((c) => [c.name, c.phone, c.email].join(" ").toLowerCase().includes(needle));
  const of = groupBy(orders.filter((o) => o.status !== "cancelled"), (o) => o.customerId);
  const last = (c: Customer) => (of.get(c.id) ?? []).map((o) => o.date).sort().at(-1);
  const { rows, th, pager, setPage } = useListTable("orders", shown, { name: (c) => c.name, orders: (c) => of.get(c.id)?.length ?? 0, last }, "name");
  const search = (text: string) => { setQuery(text); setPage(1); };
  return (
    <section className="ov-card m-section min-w-0" aria-label="Customers">
      <div className="m-toolbar">
        <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder={SEARCH} /></ToolField>
      </div>
      <Refusal>{error}</Refusal>
      <PinBar title="Customers" search={query} onSearch={search} placeholder={SEARCH}>
      {shown.length === 0 ? <Empty>{customers.length ? "No matching customers." : `No customers yet.${can("orders", "edit") ? " Add one here, or while you write an order." : ""}`}</Empty> : (
        <TableWrap columns="customers">
          <thead><tr>{th("name", "Customer")}{th("orders", "Orders", { align: "right" })}{th("last", "Last order", { align: "right", className: "max-sm:hidden" })}<Th align="right"><span className="sr-only">Actions</span></Th></tr></thead>
          <tbody>
            {rows.map((c) => {
              const on = last(c);
              return (
                <Tr key={c.id}>
                  <Td className="max-w-[320px]"><NameCell initials={initials(c.name)} name={<Link href={`/orders/customers/${c.id}`} className="transition-colors hover:text-jade">{c.name}</Link>} sub={[c.phone, c.email].filter(Boolean).join(" · ")} /></Td>
                  <Td align="right" mono className="text-[12.5px] text-bright">{of.get(c.id)?.length ?? 0}</Td>
                  <Td align="right" mono className="text-[12px] text-mute max-sm:hidden">{on ? dayName(on) : "—"}</Td>
                  <Td align="right">
                    <span className="flex justify-end gap-2">
                      {can("orders", "edit") && <Button type="button" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>Edit</Button>}
                      {can("orders", "full") && <MoreMenu about={`More for ${c.name}`}><button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleting(c)}>Delete customer</button></MoreMenu>}
                    </span>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}
      </PinBar>
      {pager}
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
