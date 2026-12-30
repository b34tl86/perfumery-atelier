"use client";

import { useState, useTransition } from "react";
import { saveLookupOrder } from "@/app/actions/lookupOrder";
import { useCan } from "@/components/bench-prefs";
import { DEFAULT_LOOKUP, SOURCES, type LookupSettings } from "@/lib/lookupSettings";
import { Button, Panel } from "./ui";

/** Settings: which sources a material lookup uses, and in what order. */
export function LookupOrderPanel({ saved }: { saved: LookupSettings }) {
  const canEdit = useCan()("settings", "edit");
  const [set, setSet] = useState(saved);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const none = !set.order.some((s) => s.on);
  const changed = JSON.stringify(set) !== JSON.stringify(saved);

  const edit = (next: LookupSettings) => {
    setSet(next);
    setResult(null);
  };
  const move = (from: number, by: number) => {
    const order = [...set.order];
    [order[from], order[from + by]] = [order[from + by], order[from]];
    edit({ ...set, order });
  };

  return (
    <Panel title="Lookup order">
      <div className="flex flex-col gap-4 p-4">
        <p className="text-[11px] text-mute">Used by “Find information” and “Auto-fill”. The first source to give a value is used; the next ones only fill what is still blank.</p>
        <ol className="divide-y divide-ink-800">
          {set.order.map((s, k) => {
            const { label, help } = SOURCES[s.key];
            return (
              <li key={s.key} className="flex items-center gap-3 py-2.5">
                <span className="num w-4 shrink-0 text-[12px] text-mute" aria-hidden>{k + 1}</span>
                <div className="min-w-0 flex-1">
                  <label className="m-0 flex cursor-pointer items-start gap-2.5 font-normal">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0"
                      checked={s.on}
                      disabled={!canEdit}
                      onChange={() => edit({ ...set, order: set.order.map((o) => (o.key === s.key ? { ...o, on: !o.on } : o)) })}
                    />
                    <span className="min-w-0">
                      <span className={`block text-[12px] font-medium ${s.on ? "text-bright" : "text-mute"}`}>{label}</span>
                      <span className="block text-[11px] text-mute">{help}</span>
                    </span>
                  </label>
                  {s.key === "pubchem" && s.on && (
                    <label className="m-0 mt-2 flex cursor-pointer items-center gap-2.5 pl-[26px] text-[11px] font-normal text-dim">
                      <input type="checkbox" className="h-4 w-4 shrink-0" disabled={!canEdit} checked={set.pubchemFills} onChange={() => edit({ ...set, pubchemFills: !set.pubchemFills })} />
                      Fill blanks too (slower)
                    </label>
                  )}
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1.5">
                    <Button type="button" size="sm" className="min-h-9 min-w-9" disabled={k === 0} aria-label={`Move ${label} up`} onClick={() => move(k, -1)}>↑</Button>
                    <Button type="button" size="sm" className="min-h-9 min-w-9" disabled={k === set.order.length - 1} aria-label={`Move ${label} down`} onClick={() => move(k, 1)}>↓</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ink-800 pt-4">
            <p role="status" className={`min-w-0 flex-1 basis-40 text-[11px] ${none || result?.ok === false ? "text-warn" : result ? "text-jade" : "text-mute"}`}>
              {none ? "Keep at least one source on." : (result?.message ?? (changed ? "Not saved yet." : ""))}
            </p>
            <Button type="button" disabled={busy || JSON.stringify(set) === JSON.stringify(DEFAULT_LOOKUP)} onClick={() => edit(DEFAULT_LOOKUP)}>Back to default</Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={busy || none || !changed}
              onClick={() => startTransition(async () => setResult(await saveLookupOrder(set).catch(() => ({ ok: false, message: "The app could not be reached. Try again." }))))}
            >
              {busy ? "Saving…" : result?.ok && !changed ? "Saved" : "Save order"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
