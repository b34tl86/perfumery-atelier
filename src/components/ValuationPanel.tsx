"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BASE, CURRENCIES, CURRENCY_COOKIE, LOOK_COOKIE, costMoney, lookText, money, type MoneyLook, type RateTable } from "@/lib/currency";
import { keep, type RateEntry } from "./SettingsClient";
import { Button, Panel } from "./ui";

/** A real figure in AED. A batch brings the rates of its own day. */
export type MoneyExample = { label: string; aed: number; unpriced?: number; rates?: RateTable };

const FIELD = "w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-xs text-bright focus:border-jade outline-none";

/** Chooses the currency amounts are shown in and how they are written, tried out on real figures before it is saved. */
export function ValuationPanel({ currency, look, entries, examples }: { currency: string; look: MoneyLook; entries: RateEntry[]; examples: MoneyExample[] }) {
  const router = useRouter();
  const [saving, start] = useTransition();
  const [done, setDone] = useState(false);
  const [code, setCode] = useState(currency);
  const [draft, setDraft] = useState(look);
  const entry = entries.find((e) => e.code === code);
  const as = { code, aedPerUnit: code === BASE ? 1 : (entry?.rate ?? 1), look: draft };
  const changed = code !== currency || lookText(draft) !== lookText(look);
  const sample = (symbol: boolean, after: boolean) => money(1234.5 * as.aedPerUnit, { as: { ...as, look: { ...draft, symbol, after } } });

  return (
    <Panel title="Valuation Currency">
      <form
        className="flex flex-col gap-4 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          keep(CURRENCY_COOKIE, code);
          keep(LOOK_COOKIE, lookText(draft));
          setDone(true);
          start(() => router.refresh());
        }}
      >
        <div>
          <label htmlFor="valuation-currency">Currency</label>
          <select id="valuation-currency" value={code} onChange={(e) => setCode(e.target.value)} className={FIELD}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.label}</option>)}
          </select>
          {code !== BASE && entry && (
            <p className="num mt-1.5 text-[11px] text-dim">
              1 {code} = {entry.rate.toFixed(4)} {BASE} · {entry.manual ? "pinned by hand" : entry.source === "feed" ? "automatic" : "estimate, no rate received yet"}
              {entry.updatedAt && `, ${new Date(entry.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="money-style">Written as</label>
            <select
              id="money-style"
              value={`${draft.symbol}.${draft.after}`}
              onChange={(e) => {
                const [symbol, after] = e.target.value.split(".").map((v) => v === "true");
                setDraft({ ...draft, symbol, after });
              }}
              className={FIELD}
            >
              {[[false, false], [false, true], [true, false], [true, true]].map(([symbol, after]) => (
                <option key={`${symbol}.${after}`} value={`${symbol}.${after}`}>{sample(symbol, after)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="money-decimals">Decimals</label>
            <select id="money-decimals" value={draft.decimals ?? "auto"} onChange={(e) => setDraft({ ...draft, decimals: e.target.value === "auto" ? null : Number(e.target.value) })} className={FIELD}>
              <option value="auto">Usual for {code}</option>
              {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
        {examples.length > 0 && (
          <dl aria-live="polite" className="flex flex-col gap-1.5 border-t border-ink-800 pt-3 text-[12px]">
            {examples.map((x) => (
              <div key={x.label} className="flex justify-between gap-3">
                <dt className="min-w-0 truncate text-dim">{x.label}</dt>
                <dd className="num shrink-0 text-bright">{costMoney(x.aed, x.unpriced ?? 0, { as, rates: x.rates })}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-[11px] leading-relaxed text-mute">
          Used on this device for every price, cost box and export. Your records stay in {BASE}, so changing it never alters a saved price. A batch is converted at the rate of the day it was recorded.
        </p>
        <Button type="submit" disabled={!changed || saving} className="self-end">{saving ? "Saving..." : done && !changed ? "Saved" : "Save currency"}</Button>
      </form>
    </Panel>
  );
}
