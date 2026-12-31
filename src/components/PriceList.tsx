"use client";

import { useState } from "react";
import { saveSellingPrice } from "@/app/actions/orders";
import type { Lot, Perfume } from "@/lib/bottleLots";
import { shownCode } from "@/lib/currency";
import { priceId, sizesOf } from "@/lib/orders";
import { Modal } from "./Modal";
import { Field, PerfumeOptions, Refusal } from "./OrderFields";
import { Button, Empty, MoneyInput, NumberInput, TableWrap, Td, Th, Tr } from "./ui";
import { useAct } from "./useAct";

/** What each perfume sells for, by size. A new order starts from it; saved orders keep their own price. */
export function PriceList({ perfumes, lots, prices, adding, onAdded }: { perfumes: Perfume[]; lots: Lot[]; prices: Record<string, number>; adding: boolean; onAdded: () => void }) {
  const rows = perfumes.flatMap((p) => sizesOf(p.kind, p.id, prices, lots).map((ml) => ({ p, ml, key: priceId(p.kind, p.id, ml) })));
  return (
    <section className="ov-card m-section min-w-0" aria-label="Prices">
      <p className="text-[12px] text-dim">New orders start from these. An order you already saved keeps the price it has. Empty a box to take a price away.</p>
      {rows.length === 0 ? <Empty>No sizes yet. Add a price for a perfume, or record a batch first.</Empty> : (
        <TableWrap fit>
          <thead><tr><Th>Perfume</Th><Th align="right">Size</Th><Th align="right">{`Price (${shownCode()})`}</Th></tr></thead>
          <tbody>{rows.map(({ p, ml, key }) => <PriceRow key={`${key}=${prices[key] ?? ""}`} perfume={p} ml={ml} price={prices[key]} />)}</tbody>
        </TableWrap>
      )}
      {adding && <PriceWindow perfumes={perfumes} onClose={onAdded} />}
    </section>
  );
}

function PriceRow({ perfume, ml, price }: { perfume: Perfume; ml: number; price: number | undefined }) {
  const { busy, error, act } = useAct();
  const [value, setValue] = useState<number | "">(price ?? "");
  const changed = value !== (price ?? "");
  return (
    <Tr>
      <Td className="!whitespace-normal font-medium text-bright">{perfume.title}{error && <span role="alert" className="block text-[12px] font-normal text-danger">{error}</span>}</Td>
      <Td align="right" mono>{ml} ml</Td>
      <Td align="right">
        <form className="flex flex-wrap items-center justify-end gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => saveSellingPrice({ kind: perfume.kind, id: perfume.id, volumeMl: ml, priceAed: value === "" ? null : value })); }}>
          {changed && <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>}
          <span data-money><MoneyInput aria-label={`Price of ${perfume.title}, ${ml} ml`} min="0" placeholder="Not set" className="!w-28 text-right" value={value} onValue={setValue} /></span>
        </form>
      </Td>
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
