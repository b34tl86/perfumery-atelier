"use client";

import { useEffect, useRef, useState } from "react";
import type { SupplierOffer } from "@/db/schema";
import { findAtShops, getShopPrice, type ShopSearchResult } from "@/app/actions/enrich";
import { shopProduct } from "@/lib/shopPrice";
import { SEARCH_SHOPS, addFound, productKey, searchLink, searchTerms, type ShopHit } from "@/lib/shopSearch";
import { Button } from "./ui";

const KEY = "findAtShops";

/** The shops ticked last time in this browser; all of them the first time. */
function savedShops(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(saved)) return SEARCH_SHOPS.filter((s) => saved.includes(s));
  } catch {
    // Private windows and blocked site data both throw.
  }
  return SEARCH_SHOPS;
}

/** Looks a material up at the ticked shops and adds the ticked results to its supplier list. Opened by a click, so it never renders on the server. */
export function FindAtShops({ query, suppliers, saved, onChange }: {
  query: string;
  suppliers: SupplierOffer[];
  /** The material's own price, used while it has no supplier. */
  saved: { amount: number; currency: string };
  onChange: (next: SupplierOffer[]) => void;
}) {
  const [text, setText] = useState(query);
  const [shops, setShops] = useState(savedShops);
  const [results, setResults] = useState<ShopSearchResult[] | null>(null);
  const [searched, setSearched] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<null | "search" | "prices">(null);
  const [note, setNote] = useState("");
  // The list can be edited, or the window closed, while a shop is being read.
  const live = useRef<{ suppliers: SupplierOffer[]; onChange: typeof onChange } | null>(null);
  useEffect(() => {
    live.current = { suppliers, onChange };
    return () => {
      live.current = null;
    };
  }, [suppliers, onChange]);

  const terms = searchTerms(text);
  const inList = new Set(suppliers.flatMap((o) => (o.url ? [productKey(o.url)] : [])));
  const chosen: ShopHit[] = (results ?? []).flatMap((r) =>
    r.products.filter((p) => picked.has(p.page) && !inList.has(productKey(p.page))).map((p) => ({ ...p, shop: r.shop })),
  );

  function toggleShop(shop: string) {
    const next = SEARCH_SHOPS.filter((s) => (s === shop ? !shops.includes(s) : shops.includes(s)));
    setShops(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* the choice simply will not persist */
    }
  }

  function toggle(page: string) {
    const next = new Set(picked);
    if (!next.delete(page)) next.add(page);
    setPicked(next);
  }

  async function search() {
    if (busy || terms.length === 0 || shops.length === 0) return;
    setBusy("search");
    setNote("");
    setResults(null);
    setPicked(new Set());
    try {
      const found = await findAtShops(text, shops);
      setSearched(terms[0]);
      setResults(found);
    } catch {
      setNote("The search did not finish. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function add() {
    const hits = chosen;
    const keptPrice = suppliers.length === 0 && saved.amount > 0;
    onChange(addFound(suppliers, hits, saved));
    setPicked(new Set());
    setBusy("prices");
    const unread: string[] = [];
    for (const hit of hits) {
      if (!shopProduct(hit.page)) {
        unread.push(hit.shop);
        continue;
      }
      const res = await getShopPrice(hit.page).catch(() => null);
      const now = live.current;
      if (!now) return;
      const pack = res?.packs.find((p) => p.inStock) ?? res?.packs[0];
      const at = now.suppliers.findIndex((o) => o.url && productKey(o.url) === productKey(hit.page));
      // A price already in the row is the owner's record, and is never replaced here.
      if (at < 0 || (now.suppliers[at].sourceAmount ?? now.suppliers[at].pricePerG ?? 0) > 0) continue;
      if (!pack || !res?.currency) unread.push(hit.shop);
      else now.onChange(now.suppliers.map((o, k) => (k === at ? { ...o, sourceAmount: pack.price, sourceCurrency: res.currency, packSizeG: pack.grams } : o)));
    }
    if (!live.current) return;
    setBusy(null);
    setNote(
      [
        `Added ${hits.length} ${hits.length === 1 ? "link" : "links"}. Save the material to keep ${hits.length === 1 ? "it" : "them"}.`,
        keptPrice && `The price you had was kept for ${hits[0].shop}, so costs stay the same.`,
        unread.length > 0 && `Type the price for ${[...new Set(unread)].join(" and ")}: it could not be read.`,
      ].filter(Boolean).join(" "),
    );
  }

  return (
    <div className="mb-3 space-y-3 rounded border border-ink-700 bg-ink-950/40 p-3 text-[12px]">
      <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
        <legend className="mb-1 text-[11px] text-mute">Search in</legend>
        {SEARCH_SHOPS.map((shop) => (
          <label key={shop} className="mb-0 flex cursor-pointer items-center gap-1.5 text-[12px] text-dim">
            <input type="checkbox" className="w-auto" checked={shops.includes(shop)} onChange={() => toggleShop(shop)} />
            {shop}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter here searches; it must not save the material.
            if (e.key !== "Enter") return;
            e.preventDefault();
            void search();
          }}
          aria-label="Names to search for, separated by commas"
          placeholder="Name, other name"
          className="min-w-[160px] flex-1"
        />
        <Button type="button" onClick={() => void search()} disabled={busy !== null || terms.length === 0 || shops.length === 0}>
          {busy === "search" ? "Searching…" : "Search"}
        </Button>
      </div>
      {busy === "search" && <p role="status" className="text-[11px] text-mute">The first search of the day reads each shop&apos;s product list, so it can take a little longer.</p>}

      {results?.map((r) => (
        <div key={r.shop} className="border-t border-ink-800 pt-2">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold text-bright">{r.shop}</span>
            <a href={searchLink(r.shop, searched)} target="_blank" rel="noopener noreferrer" className="text-[11px] font-medium text-jade underline-offset-2 hover:underline">
              Open its search
            </a>
          </div>
          {r.error ? (
            <p className="text-[11px] text-warn">{r.error}</p>
          ) : r.products.length === 0 ? (
            <p className="text-[11px] text-mute">Nothing by that name.</p>
          ) : (
            <ul className="space-y-1.5">
              {r.products.map((p) => {
                const there = inList.has(productKey(p.page));
                return (
                  <li key={p.page} className="flex items-start justify-between gap-3">
                    <label className="mb-0 flex min-w-0 cursor-pointer items-start gap-2 text-[12px] text-bright">
                      <input type="checkbox" className="mt-0.5 w-auto shrink-0" checked={there || picked.has(p.page)} disabled={there || busy !== null} onChange={() => toggle(p.page)} />
                      <span className="min-w-0 break-words">{p.title}{there && <span className="text-mute"> · in the list</span>}</span>
                    </label>
                    <a href={p.page} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title} at ${r.shop}`} className="shrink-0 text-[11px] font-medium text-jade underline-offset-2 hover:underline">
                      View
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}

      {results && (
        <div className="flex justify-end">
          <Button type="button" onClick={() => void add()} disabled={busy !== null || chosen.length === 0}>
            {busy === "prices" ? "Reading prices…" : chosen.length === 0 ? "Tick what to add" : `Add ${chosen.length} ${chosen.length === 1 ? "supplier" : "suppliers"}`}
          </Button>
        </div>
      )}
      {note && <p role="status" className="text-[11px] text-dim">{note}</p>}
    </div>
  );
}
