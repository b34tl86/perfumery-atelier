"use client";

import type { MaterialDraft } from "@/lib/materialDraft";
import { FIELD_SECTION, SECTIONS } from "@/lib/materialDraft";
import { infoPage, lookupLink } from "@/lib/shopPrice";
import { LookupSources } from "./LookupSources";
import { currentValue, type MaterialEditorState, type Offer, offersIn, same, shown } from "./MaterialEditor";
import { Button } from "./ui";

/**
 * Looks the material up, then lists what was found beside what it holds now.
 * Nothing goes in a box until it is accepted, and each accepted value can be
 * undone by itself. It reads the supplier links kept in Inventory.
 */
export function MaterialReview({ editor, isNew, onFind }: { editor: MaterialEditorState; isNew: boolean; onFind: () => void }) {
  const { draft: d, dirty, patch, setSection, enrich } = editor;
  const { suggestion, before, setBefore } = enrich;
  const link = lookupLink(d.suppliers);

  const holds = (o: Offer) => (Object.keys(o.change) as (keyof MaterialDraft)[]).every((k) => same(d[k], o.change[k]));
  const all = suggestion ? offersIn(suggestion, d) : [];
  const alike = all.filter((o) => holds(o) && !before[o.key]);
  const rows = all.filter((o) => !alike.includes(o));
  const accepted = rows.filter(holds);
  const waiting = rows.filter((o) => !holds(o));
  // An IFRA limit is a safety figure, so it is always accepted by itself.
  const acceptable = waiting.filter((o) => o.key !== "ifraLimit");

  const accept = (offers: Offer[]) => {
    const kept = offers.map((o) => {
      const old = Object.fromEntries((Object.keys(o.change) as (keyof MaterialDraft)[]).map((k) => [k, d[k]])) as Partial<MaterialDraft>;
      return [o.key, { old, was: currentValue(o, d, dirty, isNew) }];
    });
    setBefore({ ...before, ...Object.fromEntries(kept) });
    patch(Object.assign({}, ...offers.map((o) => o.change)) as Partial<MaterialDraft>);
  };
  const undo = (offers: Offer[]) => {
    patch(Object.assign({}, ...offers.map((o) => before[o.key]?.old)) as Partial<MaterialDraft>);
    setBefore(Object.fromEntries(Object.entries(before).filter(([key]) => !offers.some((o) => o.key === key))));
  };

  return (
    <section className="m-box p-3.5" aria-label="Find information">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h4 className="text-[12.5px] font-medium text-bright">Find information</h4>
          <p className="mt-0.5 text-[11.5px] text-mute">
            {link ? `Uses your ${infoPage(link)?.shop ?? "supplier"} link and your Lookup order. ` : "No supplier link yet, so only the other sources are used. "}
            <button type="button" className="text-jade hover:underline" onClick={() => setSection("inventory")}>
              {link ? "See links" : "Add a link"}
            </button>
          </p>
        </div>
        <Button type="button" variant={suggestion ? "default" : "primary"} onClick={onFind} disabled={enrich.enriching || !d.name.trim()}>
          {enrich.enriching ? "Looking up…" : suggestion ? "Find again" : "Find information"}
        </Button>
      </div>

      {enrich.error && (
        <p role="alert" className="mt-3 rounded border border-danger/40 bg-danger/10 px-2 py-1.5 text-[11.5px] text-danger">
          {enrich.error}
        </p>
      )}

      {suggestion && (
        <div className="mt-3 border-t border-ink-700 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-[12px] text-bright">
              {rows.length === 0 ? "Nothing new was found." : accepted.length === 0 ? `${rows.length} to review` : `${accepted.length} of ${rows.length} accepted. Not saved yet.`}
              {enrich.source && <span className="text-mute"> From {enrich.source}.</span>}
            </p>
            <div className="flex gap-2">
              {accepted.length > 1 && <Button type="button" onClick={() => undo(accepted)}>Undo all</Button>}
              {acceptable.length > 0 && <Button type="button" variant="primary" onClick={() => accept(acceptable)}>{accepted.length ? "Accept the rest" : "Accept all"}</Button>}
            </div>
          </div>

          {suggestion.confidence === "low" && <p className="mt-2 text-[11.5px] text-warn">This may be a different material. Check it before you accept.</p>}
          {suggestion.notesForUser && <p className="mt-2 text-[11.5px] text-warn">{suggestion.notesForUser}</p>}
          <div className="mt-2">
            <LookupSources sources={enrich.from.sources ?? []} fromMemory={!!enrich.from.fromMemory} />
          </div>

          {SECTIONS.map((s) => {
            const here = rows.filter((o) => FIELD_SECTION[Object.keys(o.change)[0] as keyof MaterialDraft] === s.key);
            if (here.length === 0) return null;
            return (
              <div key={s.key} className="mt-3">
                <h5 className="text-[11px] font-medium text-mute">{s.label}</h5>
                <ul className="divide-y divide-ink-800">
                  {here.map((o) => {
                    const done = holds(o);
                    const old = done ? before[o.key]?.was : currentValue(o, d, dirty, isNew);
                    return (
                      <li key={o.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 py-2.5 sm:grid-cols-[112px_minmax(0,1fr)_auto]">
                        <span className="col-start-1 text-[11.5px] font-medium text-dim">{o.label}</span>
                        <div className="col-start-1 min-w-0 break-words text-[12.5px] sm:col-start-2 sm:row-start-1">
                          <p className="text-bright">{shown(o.key, o.value)}</p>
                          {old?.trim() && <p className="mt-0.5 text-[11.5px] text-mute">{done ? "Replaced" : "You have"}: {old}</p>}
                          {o.key === "ifraLimit" && !done && <p className="mt-0.5 text-[11.5px] text-warn">A safety limit. Check it, then accept it by itself.</p>}
                        </div>
                        <div className="col-start-2 row-span-2 row-start-1 flex items-center gap-2 sm:col-start-3 sm:row-span-1">
                          {done && <span className="text-[11.5px] text-ok">Accepted</span>}
                          <Button type="button" aria-label={`${done ? "Undo" : "Accept"} ${o.label}`} onClick={() => (done ? undo([o]) : accept([o]))}>
                            {done ? "Undo" : "Accept"}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {alike.length > 0 && <p className="mt-3 text-[11.5px] text-mute">Same as you have: {alike.map((o) => o.label).join(", ")}.</p>}
        </div>
      )}
    </section>
  );
}
