"use client";

import { useState, useTransition } from "react";
import { addListName, changeListName, keepListNames, removeListName, type ListResult } from "@/app/actions/materialLists";
import { useCan } from "@/components/bench-prefs";
import { labelize } from "@/lib/format";
import { familyOf, MAX_NAME, nameOf, showName, type ListKey, type ListRow } from "@/lib/materialLists";
import { Button, Panel, SearchInput } from "./ui";

const LISTS: { key: ListKey; label: string; one: string }[] = [
  { key: "maker", label: "Makers", one: "maker" },
  { key: "origin", label: "Origins", one: "origin" },
  { key: "type", label: "Types", one: "type" },
  { key: "family", label: "Odour families", one: "odour family" },
  { key: "sub", label: "Sub-families", one: "sub-family" },
];
const field = "w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none";
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Settings: the names materials may use, taken from the materials themselves and added by hand. */
export function MaterialListsPanel({ lists }: { lists: Record<ListKey, ListRow[]> }) {
  const can = useCan();
  const canEdit = can("settings", "edit");
  const [tab, setTab] = useState<ListKey>("maker");
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [family, setFamily] = useState("citrus");
  const [edit, setEdit] = useState<{ id: string; merge: boolean; value: string } | null>(null);
  const [result, setResult] = useState<ListResult | null>(null);
  const [busy, startTransition] = useTransition();

  const { one } = LISTS.find((l) => l.key === tab)!;
  const rows = lists[tab];
  const fresh = rows.filter((r) => r.isNew);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => `${showName(tab, r.id)} ${tab === "sub" ? familyOf(r.id) : ""}`.toLowerCase().includes(needle));

  const run = (work: () => Promise<ListResult>, done?: () => void) => {
    setResult(null);
    startTransition(async () => {
      const res = await work().catch((): ListResult => ({ ok: false, message: "The app could not be reached. Try again." }));
      setResult(res);
      if (res.ok) done?.();
    });
  };

  return (
    <Panel title="Material lists">
      <div className="grid gap-x-8 gap-y-5 p-4 lg:grid-cols-[190px_minmax(0,1fr)]">
        <div className="flex flex-wrap gap-1 self-start lg:flex-col" role="group" aria-label="Which list">
          {LISTS.map((l) => {
            const n = lists[l.key].filter((r) => r.isNew).length;
            const on = tab === l.key;
            return (
              <button
                key={l.key}
                type="button"
                aria-pressed={on}
                className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-left text-[13px] transition-colors ${on ? "m-bevel-raised font-medium text-bright" : "text-dim hover:bg-ink-850 hover:text-bright"}`}
                onClick={() => { setTab(l.key); setQ(""); setName(""); setEdit(null); setResult(null); }}
              >
                <span className="flex-1">{l.label}</span>
                {n > 0 ? <span className="rounded border border-jade px-1.5 text-[11px] text-jade">{n} new</span> : <span className="num text-[11px] text-mute">{lists[l.key].length}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this list…" aria-label="Search this list" containerClassName="min-w-0 flex-1 basis-48" />
          {canEdit && (
            <form
              className="flex min-w-0 flex-[2] basis-72 flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); run(() => addListName(tab, name, family), () => setName("")); }}
            >
              {tab === "sub" && (
                <select value={family} onChange={(e) => setFamily(e.target.value)} aria-label="Odour family it belongs to" className={`${field} flex-1 basis-28`}>
                  {lists.family.map((f) => <option key={f.id} value={f.id}>{labelize(f.id)}</option>)}
                </select>
              )}
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} placeholder={`New ${one}`} aria-label={`New ${one}`} className={`${field} min-w-0 flex-[2] basis-32`} />
              <Button type="submit" disabled={busy || !name.trim()}>Add</Button>
            </form>
          )}
        </div>

        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <p role="status" className={`min-w-0 flex-1 basis-48 text-[11px] ${result ? (result.ok ? "text-jade" : "text-warn") : "text-mute"}`}>
            {result?.message ?? (busy ? "Saving…" : "Names from your materials show here by themselves." + (canEdit ? " Rename and Merge update every material." : ""))}
          </p>
          {canEdit && fresh.length > 1 && <Button type="button" disabled={busy} onClick={() => run(() => keepListNames(tab, fresh.map((r) => r.id)))}>Keep all {fresh.length} new</Button>}
        </div>

        <ul className="max-h-[440px] divide-y divide-ink-800 overflow-y-auto border-t border-ink-800 pr-2">
          {shown.map((r) => {
            const label = showName(tab, r.id);
            const others = rows.filter((o) => o.id !== r.id && (tab !== "sub" || familyOf(o.id) === familyOf(r.id)));
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="break-words text-[12px] font-medium text-bright">
                    {label}
                    {r.isNew && <span className="ml-2 rounded border border-jade px-1.5 py-0.5 text-[11px] text-jade">New</span>}
                  </p>
                  <p className="text-[11px] text-mute">
                    {[tab === "sub" && labelize(familyOf(r.id)), count(r.materials, "material"), r.accords > 0 && count(r.accords, "accord"), r.builtIn && "built in"].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {edit?.id === r.id ? (
                  <form
                    className="flex flex-1 basis-60 flex-wrap items-center gap-2"
                    onSubmit={(e) => { e.preventDefault(); run(() => changeListName(tab, r.id, edit.value, edit.merge), () => setEdit(null)); }}
                  >
                    {edit.merge ? (
                      <select autoFocus aria-label={`Merge ${label} into`} value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} className={`${field} min-w-0 flex-1 basis-32`}>
                        <option value="">Merge into…</option>
                        {others.map((o) => <option key={o.id} value={o.id}>{showName(tab, o.id)}</option>)}
                      </select>
                    ) : (
                      <input autoFocus aria-label={`New name for ${label}`} value={edit.value} maxLength={Math.max(MAX_NAME, nameOf(tab, r.id).length)} onChange={(e) => setEdit({ ...edit, value: e.target.value })} className={`${field} min-w-0 flex-1 basis-32`} />
                    )}
                    <Button type="submit" variant="primary" size="sm" disabled={busy || !edit.value.trim()}>{edit.merge ? "Merge" : "Rename"}</Button>
                    <Button type="button" size="sm" onClick={() => setEdit(null)}>Cancel</Button>
                    {edit.merge && <p className="basis-full text-[11px] text-mute">A merge cannot be undone.</p>}
                  </form>
                ) : canEdit && !r.builtIn && (
                  <div className="flex flex-wrap gap-2">
                    {r.isNew && <Button type="button" size="sm" disabled={busy} aria-label={`Keep ${label}`} onClick={() => run(() => keepListNames(tab, [r.id]))}>Keep</Button>}
                    <Button type="button" size="sm" disabled={busy} aria-label={`Rename ${label}`} onClick={() => setEdit({ id: r.id, merge: false, value: label })}>Rename</Button>
                    {others.length > 0 && <Button type="button" size="sm" disabled={busy} aria-label={`Merge ${label}`} onClick={() => setEdit({ id: r.id, merge: true, value: "" })}>Merge</Button>}
                    {can("settings", "full") && r.materials + r.accords === 0 && <Button type="button" size="sm" disabled={busy} aria-label={`Remove ${label}`} onClick={() => run(() => removeListName(tab, r.id))}>Remove</Button>}
                  </div>
                )}
              </li>
            );
          })}
          {!shown.length && <li className="py-6 text-[11px] text-mute">{needle ? "Nothing matches that search." : `No ${one} yet.${canEdit ? " Add one above, or save a material that has one." : ""}`}</li>}
        </ul>
        </div>
      </div>
    </Panel>
  );
}
