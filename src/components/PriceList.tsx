"use client";

import { useState } from "react";
import { saveSellingPrice } from "@/app/actions/orders";
import type { Lot, Perfume } from "@/lib/bottleLots";
import { money, shownCode } from "@/lib/currency";
import { priceId, sizesOf } from "@/lib/orders";
import { useCan } from "./bench-prefs";
import { NameCell, perfumeIcon, useListTable } from "./ListTable";
import { Modal } from "./Modal";
import { Field, PerfumeOptions, Refusal } from "./OrderFields";
import { PinBar } from "./PinBar";
import { Button, Empty, MoneyInput, NumberInput, SearchInput, TableWrap, Td, ToolField, Tr } from "./ui";
import { useAct } from "./useAct";

const SEARCH = "Perfume";

/** What each perfume sells for, by size. A new order starts from it; saved orders keep their own price. */
export function PriceList({ perfumes, lots, prices, adding, onAdded }: { perfumes: Perfume[]; lots: Lot[]; prices: Record<string, number>; adding: boolean; onAdded: () => void }) {
  const canEdit = useCan()("orders", "edit");
  const [query, setQuery] = useState("");
  const all = perfumes.flatMap((p) => sizesOf(p.kind, p.id, prices, lots).map((ml) => ({ p, ml, key: priceId(p.kind, p.id, ml) })));
  const needle = query.trim().toLowerCase();
  const shown = all.filter(({ p }) => `${p.title} ${p.name}`.toLowerCase().includes(needle));
  const { rows, th, pager, setPage } = useListTable("orders", shown, { name: (r) => r.p.title, size: (r) => r.ml, price: (r) => prices[r.key] }, "name");
  const search = (text: string) => { setQuery(text); setPage(1); };
  return (
    <section className="ov-card m-section min-w-0" aria-label="Prices">
      <p className="text-[12px] text-dim">New orders start from these. An order you already saved keeps the price it has.{canEdit && " Empty a box to take a price away."}</p>
      <div className="m-toolbar">
        <ToolField label="Search" className="min-w-[180px] flex-1"><SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder={SEARCH} /></ToolField>
      </div>
      <PinBar title="Prices" search={query} onSearch={search} placeholder={SEARCH}>
      {shown.length === 0 ? <Empty>{all.length ? "No matching perfumes." : canEdit ? "No sizes yet. Add a price for a perfume, or record a batch first." : "No prices yet."}</Empty> : (
        <TableWrap columns="prices" fit>
          <thead><tr>{th("name", "Perfume")}{th("size", "Size", { align: "right" })}{th("price", `Price (${shownCode()})`, { align: "right" })}</tr></thead>
          <tbody>{rows.map(({ p, ml, key }) => <PriceRow key={`${key}=${prices[key] ?? ""}`} perfume={p} ml={ml} price={prices[key]} canEdit={canEdit} />)}</tbody>
        </TableWrap>
      )}
      </PinBar>
      {pager}
      {adding && <PriceWindow perfumes={perfumes} onClose={onAdded} />}
    </section>
  );
}

function PriceRow({ perfume, ml, price, canEdit }: { perfume: Perfume; ml: number; price: number | undefined; canEdit: boolean }) {
  const { busy, error, act } = useAct();
  const [value, setValue] = useState<number | "">(price ?? "");
  const changed = value !== (price ?? "");
  return (
    <Tr>
      <Td className="max-w-[320px]"><NameCell icon={perfumeIcon(perfume.kind)} name={perfume.title} sub={perfume.kind === "oil" ? "Inspired oil" : "In-house formula"} />{error && <span role="alert" className="block whitespace-normal text-[12px] text-danger">{error}</span>}</Td>
      <Td align="right" mono className="text-[12.5px] text-bright">{ml} ml</Td>
      {!canEdit ? <Td align="right" mono className="text-[12.5px] text-bright">{price === undefined ? "Not set" : money(price)}</Td> : <Td align="right">
        <form className="flex flex-wrap items-center justify-end gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => saveSellingPrice({ kind: perfume.kind, id: perfume.id, volumeMl: ml, priceAed: value === "" ? null : value })); }}>
          {changed && <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>}
          <MoneyInput aria-label={`Price of ${perfume.title}, ${ml} ml`} min="0" placeholder="Not set" className="!w-28 text-right" value={value} onValue={setValue} />
        </form>
      </Td>}
    </Tr>
  );
}

function PriceWindow({ perfumes, onClose }: { perfumes: Perfume[]; onClose: () => void }) {
  const { busy, error, act } = useAct();
  const [perfume, setPerfume] = useState("");
  const [ml, setMl] = useState(50);
  const [price, setPrice] = useState<number | "">("");
  return (
    <Modal open width="card" title="Add price" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        const at = perfume.indexOf(":");
        if ((await act(() => saveSellingPrice({ kind: perfume.slice(0, at), id: perfume.slice(at + 1), volumeMl: ml, priceAed: price || 0 }))).ok) onClose();
      }}>
        <div className="grid grid-cols-2 gap-2.5 px-4 pb-4 sm:px-6">
          <Field label="Perfume" htmlFor="price-perfume" className="col-span-2"><select id="price-perfume" required value={perfume} onChange={(e) => setPerfume(e.target.value)}><PerfumeOptions perfumes={perfumes} /></select></Field>
          <Field label="Size ml" htmlFor="price-ml"><NumberInput id="price-ml" required min="0.1" step="any" value={ml} onChange={(e) => setMl(Number(e.target.value))} /></Field>
          <Field label={`Price (${shownCode()})`} htmlFor="price-aed"><MoneyInput id="price-aed" required min="0" value={price} onValue={setPrice} /></Field>
          {error && <div className="col-span-2"><Refusal>{error}</Refusal></div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-ink-700 px-4 py-3 sm:px-6">
          <Button type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>{busy ? "Saving…" : "Save price"}</Button>
        </div>
      </form>
    </Modal>
  );
}
