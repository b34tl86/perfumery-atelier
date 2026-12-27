"use client";

import { useState, useTransition } from "react";
import { addSupplier, removeSupplier, type SupplierResult } from "@/app/actions/suppliers";
import { useCan } from "@/components/bench-prefs";
import { hostOf, type SupplierRow } from "@/lib/suppliers";
import { Button, Panel } from "./ui";

const field = "w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none";

/** Settings: every supplier in use, and a place to add more. */
export function SupplierPanel({ rows }: { rows: SupplierRow[] }) {
  const can = useCan();
  const canEdit = can("settings", "edit");
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const [result, setResult] = useState<SupplierResult | null>(null);
  const [busy, startTransition] = useTransition();

  const run = (work: () => Promise<SupplierResult>, done?: () => void) => {
    setResult(null);
    startTransition(async () => {
      const res = await work().catch((): SupplierResult => ({ ok: false, message: "The app could not be reached. Try again." }));
      setResult(res);
      if (res.ok) done?.();
    });
  };

  return (
    <Panel title="Inventory suppliers">
      <div className={`grid gap-x-10 gap-y-5 p-4 ${canEdit ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]" : ""}`}>
        <ul className="divide-y divide-ink-800">
          {rows.map((s) => (
            <li key={`${s.from} ${s.name}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words text-[12px] font-medium text-bright">{s.name}</p>
                <p className="text-[11px] text-mute">
                  {s.site ? (
                    <a href={s.site} target="_blank" rel="noopener noreferrer" className="break-all text-jade underline-offset-2 hover:underline">{hostOf(s.site)}</a>
                  ) : (
                    "No website"
                  )}
                  {" · "}
                  {s.reads ? "Get price, search and photos" : s.from === "materials" ? "Only named in your materials" : "Prices typed by hand"}
                </p>
              </div>
              <span className="num shrink-0 text-[11px] text-dim">{s.materials} {s.materials === 1 ? "material" : "materials"}</span>
              {s.from === "settings" && can("settings", "full") && (
                <Button type="button" disabled={busy} aria-label={`Remove ${s.name} from the list`} onClick={() => run(() => removeSupplier(s.name))}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>

        {canEdit && (
          <form
            className="flex flex-col gap-3 self-start border-t border-ink-800 pt-4 lg:border-t-0 lg:pt-0"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => addSupplier(name, site), () => {
                setName("");
                setSite("");
              });
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <label className="mb-0 flex flex-col gap-1.5 text-[11px] font-medium text-mute">
                Supplier name
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className={field} />
              </label>
              <label className="mb-0 flex flex-col gap-1.5 text-[11px] font-medium text-mute">
                Website (optional)
                <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="www.example.com" inputMode="url" autoCapitalize="none" className={field} />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className={`min-w-0 flex-1 basis-48 text-[11px] ${result ? (result.ok ? "text-jade" : "text-warn") : "text-mute"}`}>
                {result?.message ?? (busy ? "Checking…" : "With a website, the app checks if it can read the shop's prices.")}
              </p>
              <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Working…" : "Add supplier"}</Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
