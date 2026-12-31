"use client";

import { useState } from "react";
import { deleteOilBottlingRun, recordOilBottlingRun, saveOilLeft } from "@/app/actions";
import type { LotReturns } from "@/lib/finance";
import { n2 } from "@/lib/format";
import { ALCOHOL_G_PER_ML, computeOilBottlingDraw, oilRunProblem, type OilAdditive, type StockIngredientLike } from "@/lib/inspiredOilStock";
import { useCan } from "./bench-prefs";
import { LotBack } from "./LotBack";
import { Button } from "./ui";

export type OilRun = {
  id: string;
  inspiredOilId: string;
  code: string;
  date: string;
  units: number;
  volumeMl: number;
  takenOilMl: number;
  deductions: { ingredientId: string }[];
};

const FAILED = "No answer from the server. Reload the page and check the bottling runs before trying again.";

/** Records bottles filled from an oil, shows what they take from stock, and undoes them. */
export function OilBottling({
  oil,
  runs,
  returns,
  ingredients,
  volumeMl,
  concentratePercent,
  additives,
}: {
  /** The saved oil: an unsaved edit in the window never changes what is left. */
  oil: { id: string; quantity: number; usedQuantity?: number; name: string };
  runs: OilRun[];
  /** What each run sold and brought back, for the owner. */
  returns?: LotReturns;
  ingredients: StockIngredientLike[];
  volumeMl: number;
  concentratePercent: number;
  additives: OilAdditive[];
}) {
  const can = useCan();
  const canEdit = can("oils", "edit");
  const [units, setUnits] = useState("1");
  const [code, setCode] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [skipStock, setSkipStock] = useState(false);
  const [includeAlcohol, setIncludeAlcohol] = useState(true);
  const [acceptedFor, setAcceptedFor] = useState("");
  const [left, setLeft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  const run = { units: Number(units), volumeMl, concentratePercent, additives, includeAlcohol };
  const problem = oilRunProblem(run);
  const draw = computeOilBottlingDraw({ ...run, oil, ingredients });
  // The yes is for these numbers only: change the run, or the stock, and it asks again.
  const runKey = JSON.stringify([run, draw.oilAvailableMl]);
  const needsYes = !skipStock && draw.shortCount > 0 && acceptedFor !== runKey;

  /** One action at a time; a refusal or a lost connection is said, never swallowed. */
  const act = async (work: () => Promise<{ ok: true } | { ok: false; error: string }>, done: () => string) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await work();
      setMessage(res.ok ? { text: done(), bad: false } : { text: res.error, bad: true });
    } catch {
      setMessage({ text: FAILED, bad: true });
    } finally {
      setBusy(false);
    }
  };

  const record = () => {
    let text = "";
    return act(
      async () => {
        const res = await recordOilBottlingRun({ inspiredOilId: oil.id, ...run, date, code, skipStock });
        if (res.ok) {
          text = skipStock ? `${res.code} recorded. Stock was not touched.` : `${res.code} recorded. ${n2(res.takenOilMl)} ml of oil taken.`;
          setCode("");
          setAcceptedFor("");
        }
        return res;
      },
      () => text,
    );
  };

  const saveLeft = () =>
    act(
      async () => {
        const res = await saveOilLeft(oil.id, left?.trim() ? Number(left) : Number.NaN);
        if (res.ok) setLeft(null);
        return res;
      },
      () => "Amount left corrected. The cost per ml is unchanged.",
    );

  return (
    <details className="m-fold" role="group" aria-label={canEdit ? "Record bottling" : "Bottling"}>
      <summary>
        <span>{canEdit ? "Record bottling" : "Bottling"}</span>
        <span className={`m-fold-note ${draw.oilAvailableMl <= 0 ? "!text-danger" : ""}`}>{n2(draw.oilAvailableMl)} ml left{runs.length > 0 ? `, ${runs.length} ${runs.length === 1 ? "run" : "runs"}` : ""}</span>
      </summary>
      <div className="space-y-3 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-2 sm:max-w-[560px]">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-mute">
            <span>
              <span className={`num font-medium ${draw.oilAvailableMl <= 0 ? "text-danger" : "text-bright"}`}>{n2(draw.oilAvailableMl)} ml</span> left of{" "}
              {n2(oil.quantity)} ml bought
            </span>
            {canEdit && left === null && (
              <button type="button" onClick={() => setLeft(String(Number(draw.oilAvailableMl.toFixed(2))))} className="font-medium text-jade hover:text-bright">
                Correct
              </button>
            )}
          </div>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-dim">
            <label className="!mb-0 flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={includeAlcohol} onChange={(e) => setIncludeAlcohol(e.target.checked)} className="h-3.5 w-3.5" />
              Take alcohol
            </label>
            <label className="!mb-0 flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={skipStock} onChange={(e) => setSkipStock(e.target.checked)} className="h-3.5 w-3.5" />
              Skip stock
            </label>
          </div>
        )}
      </div>

      {left !== null && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-28">
            <label htmlFor="oil-left">ml left now</label>
            <input id="oil-left" type="number" min="0" max={oil.quantity} step="any" value={left} onChange={(e) => setLeft(e.target.value)} className="num text-right" />
          </div>
          <Button type="button" disabled={busy} onClick={saveLeft}>Save amount</Button>
          <Button type="button" onClick={() => setLeft(null)}>Cancel</Button>
        </div>
      )}

      {canEdit && (
        <div className="flex max-w-[560px] flex-wrap items-end gap-2">
          <div className="w-20">
            <label htmlFor="run-units">Bottles</label>
            <input id="run-units" type="number" min="1" step="1" value={units} onChange={(e) => setUnits(e.target.value)} className="num text-right" />
          </div>
          <div className="w-36">
            <label htmlFor="run-date">Date</label>
            <input id="run-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="min-w-[130px] flex-1">
            <label htmlFor="run-code">Batch code (optional)</label>
            <input id="run-code" maxLength={60} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Automatic" />
          </div>
        </div>
      )}

      {!canEdit ? null : problem ? (
        <p role="alert" className="text-[12px] text-danger">{problem}</p>
      ) : (
        <div className="grid max-w-[560px] gap-1 text-[12px]">
          <div className="text-mute">
            {skipStock ? "Would use" : "Takes"} for {units} × {n2(volumeMl)} ml
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={draw.oilShort ? "text-warn" : "text-bright"}>{oil.name}</span>
            <span className="num shrink-0 text-dim">{n2(draw.oilUsedMl)} ml, {draw.oilShort ? "short" : `${n2(draw.oilAfterMl)} ml left`}</span>
          </div>
          {draw.lines.map((l) => (
            <div key={l.ingredientId} className="flex items-center justify-between gap-2">
              <span className={l.short ? "text-warn" : "text-dim"}>{l.name}</span>
              <span className="num shrink-0 text-dim">{n2(l.grams)} g, {l.short ? `short, have ${n2(l.stockG)} g` : `${n2(l.stockG - l.grams)} g left`}</span>
            </div>
          ))}
          {includeAlcohol && draw.alcoholUsedMl > 0 && !draw.alcoholName && (
            <p className="text-warn">
              No alcohol in Materials, so {n2(draw.alcoholUsedMl)} ml ({n2(draw.alcoholUsedMl * ALCOHOL_G_PER_ML)} g) is not taken from stock.
            </p>
          )}
          {draw.missingAdditives > 0 && (
            <p className="text-warn">
              {draw.missingAdditives} {draw.missingAdditives === 1 ? "additive is" : "additives are"} no longer in Materials and not taken.
            </p>
          )}
        </div>
      )}

      {canEdit && !problem && !skipStock && draw.shortCount > 0 && (
        <label className="!mb-3 flex cursor-pointer items-center gap-2 rounded-[10px] border border-warn/30 bg-warn/10 px-2.5 py-2 text-[12px] text-bright">
          <input type="checkbox" checked={!needsYes} onChange={(e) => setAcceptedFor(e.target.checked ? runKey : "")} className="h-4 w-4 shrink-0" />
          Set the {draw.shortCount} short to zero
        </label>
      )}

      {canEdit && (
        <Button type="button" disabled={busy || !!problem || needsYes} onClick={record}>
          {busy ? "Saving…" : skipStock ? "Record only" : "Record and take from stock"}
        </Button>
      )}

      <p role="status" className={`text-[12px] ${message?.bad ? "text-danger" : "text-bright"} ${message ? "" : "hidden"}`}>{message?.text}</p>

      {runs.length > 0 && (
        <div className="border-t border-ink-700/70 pt-2.5">
          <h4 className="mb-1.5 text-[12.5px] font-medium text-bright">Bottling runs</h4>
          <ul className="max-h-60 max-w-[560px] space-y-1.5 overflow-y-auto">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="min-w-0">
                  <span className="num font-medium text-bright">{r.code}</span>{" "}
                  <span className="text-dim">
                    {r.units} × {n2(r.volumeMl)} ml, {n2(r.takenOilMl)} ml of oil taken
                  </span>{" "}
                  <span className="num text-mute">{r.date}</span>
                  {returns?.[r.id] && <span className="block text-dim"><LotBack back={returns?.[r.id]} /></span>}
                </span>
                {can("oils", "full") && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    aria-label={`Undo ${r.code}`}
                    onClick={() => act(() => deleteOilBottlingRun(r.id), () => `${r.code} undone. What it took is back in stock.`)}
                  >
                    Undo
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      </div>
    </details>
  );
}
