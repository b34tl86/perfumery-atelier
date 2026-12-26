"use client";

import { useEffect, useRef, useState } from "react";
import type { SupplierOffer } from "@/db/schema";
import { getShopPrice, type ShopPriceResult } from "@/app/actions/enrich";
import { CURRENCIES, convertToAed } from "@/lib/currency";
import { photoPage } from "@/lib/shopPhoto";
import { type ShopPack, packsFor } from "@/lib/shopPrice";
import { Button } from "./ui";

/** "Get price" for one supplier row: reads its product page and offers the price of the pack size in the row. */
export function ShopPrice({ offer, rates, onPatch }: { offer: SupplierOffer; rates?: Record<string, number>; onPatch: (next: Partial<SupplierOffer>) => void }) {
  const [found, setFound] = useState<ShopPriceResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState("");
  // The row can be edited while the page is read, or be gone by the time it answers.
  const row = useRef<{ offer: SupplierOffer; onPatch: typeof onPatch } | null>(null);
  useEffect(() => {
    row.current = { offer, onPatch };
    return () => {
      row.current = null;
    };
  }, [offer, onPatch]);

  if (!offer.url || !photoPage(offer.url)) return null;

  const mine = offer.sourceAmount ?? offer.pricePerG ?? 0;
  const myCurrency = offer.sourceCurrency || "AED";
  const currency = found?.currency || picked;
  const aedPerG = (amount: number, code: string, grams?: number) => `${(convertToAed(amount, code, rates || {}).aed / (grams || 1)).toFixed(2)} AED/g`;
  const fill = (p: ShopPack, code: string, to = { offer, onPatch }) =>
    to.onPatch({ sourceAmount: p.price, sourceCurrency: code, packSizeG: p.grams, name: to.offer.name.trim() || found?.shop || photoPage(to.offer.url ?? "")?.shop || "" });

  async function get() {
    setBusy(true);
    setFound(null);
    const res = await getShopPrice(offer.url!).catch((): ShopPriceResult => ({ error: "The shop could not be reached. Try again.", packs: [], currency: "" }));
    const now = row.current;
    if (!now) return;
    setBusy(false);
    setFound(res);
    // An empty row is filled at once; a price already there only changes when asked.
    const match = packsFor(res.packs, now.offer.packSizeG);
    if (!((now.offer.sourceAmount ?? now.offer.pricePerG ?? 0) > 0) && match.length === 1 && res.currency) fill(match[0], res.currency, now);
  }

  const packs = found?.packs ?? [];
  const match = packsFor(packs, offer.packSizeG);
  const shown = match.length ? match : packs;
  const isMine = (p: ShopPack) => p.grams === offer.packSizeG && Math.abs(p.price - mine) < 0.005 && currency === myCurrency;

  return (
    <>
      <Button type="button" onClick={get} disabled={busy}>
        {busy ? "Reading…" : "Get price"}
      </Button>
      {found && (
        <div role="status" className="basis-full space-y-2 text-[12px] text-dim">
          {found.error ? (
            <p className="text-warn">{found.error}</p>
          ) : (
            <>
              {match.length === 0 && <p>{found.shop} has no {offer.packSizeG} g pack. Pick one it sells:</p>}
              {match.length > 1 && <p>Pick the pack you buy:</p>}
              {!found.currency && (
                <label className="mb-0 flex flex-wrap items-center gap-2 text-warn">
                  Check currency: the shop&apos;s page was not clear.
                  <select value={currency} onChange={(e) => setPicked(e.target.value)} aria-label="Currency of the shop's price" className="!w-28">
                    <option value="" disabled>Currency</option>
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                </label>
              )}
              <ul className="space-y-1.5">
                {shown.map((p, k) => (
                  <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="num">
                      {p.label}: <span className="text-bright">{p.price.toFixed(2)} {currency}</span> {currency && `· ${aedPerG(p.price, currency, p.grams)}`}{p.inStock ? "" : " · out of stock"}
                    </span>
                    {isMine(p) ? <span>✓ In this row</span> : <Button type="button" disabled={!currency} onClick={() => fill(p, currency)}>Use this price</Button>}
                  </li>
                ))}
              </ul>
              {mine > 0 && !shown.some(isMine) && (
                <p>This row has <span className="num">{mine} {myCurrency}</span> for {offer.packSizeG || 1} g · <span className="num">{aedPerG(mine, myCurrency, offer.packSizeG)}</span>. It stays unless you pick a new price.</p>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
