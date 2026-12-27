"use client";

import { useEffect, useRef, useState } from "react";
import { saveFills } from "@/app/actions";
import { suggestForIngredient } from "@/app/actions/enrich";
import { LookupSources } from "./LookupSources";
import { Button } from "./ui";
import { Modal } from "./Modal";

type Found = { id: string } & Awaited<ReturnType<typeof suggestForIngredient>>;

/** Looks each material up, then saves only the values that are ticked. With `identity`, only the materials' own supplier links are read, for the Identity boxes. No AI either way. */
export function AutoFillReview({ ids, identity = false, onClose }: { ids: string[]; identity?: boolean; onClose: () => void }) {
  const [found, setFound] = useState<Found[]>([]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [stopped, setStopped] = useState(false);
  // The list this dialog was opened for, whatever happens to the selection behind it.
  const [queue] = useState(ids);
  const started = useRef(false);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    if (!started.current) {
      started.current = true;
      void (async () => {
        const refused = new Set<string>();
        for (const id of queue) {
          if (!open.current) return;
          const res = await suggestForIngredient(id, identity, [...refused]).catch(() => ({ ok: false as const, name: "One material", error: "No answer from the server.", refused: [] }));
          if (!open.current) return;
          res.refused.forEach((shop) => refused.add(shop));
          setFound((f) => [...f, { id, ...res }]);
          // An empty box of a sure match starts ticked; anything that replaces or is in doubt waits for the owner.
          if (identity && res.ok && res.confidence !== "low") setTicked((t) => new Set([...t, ...res.fills.filter((f) => f.empty).map((f) => `${id}:${f.key}`)]));
        }
      })();
    }
    return () => {
      open.current = false;
    };
  }, [queue, identity]);

  const done = stopped || found.length === queue.length;
  const all = found.flatMap((m) => (m.ok ? m.fills.map((f) => ({ ...f, id: m.id, sure: m.confidence !== "low", tick: `${m.id}:${f.key}` })) : []));
  const empties = all.filter((f) => f.empty && f.sure);
  const chosen = all.filter((f) => ticked.has(f.tick));
  const useful = found.filter((m) => m.ok && m.fills.length > 0 && m.confidence !== "low");
  const doubtful = found.filter((m) => m.ok && m.confidence === "low");
  const failed = found.filter((m) => !m.ok);
  const nothing = found.length - useful.length - doubtful.length - failed.length;

  async function save() {
    setSaving(true);
    setError("");
    try {
      const items = found.flatMap((m) => {
        const fills = m.ok ? m.fills.filter((f) => ticked.has(`${m.id}:${f.key}`)) : [];
        return fills.length ? [{ id: m.id, fills }] : [];
      });
      const res = await saveFills(items);
      if (res.kept === 0) return onClose();
      setTicked(new Set());
      setNote(`${res.saved} saved. ${res.kept} left alone, because the box was changed in the meantime.`);
      setSaving(false);
    } catch {
      setError("Nothing was saved. Check your connection and save again.");
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      requireExplicitClose
      maxHeight="max-h-[calc(100dvh-13rem)]"
      title={identity ? "Fill identity from supplier links" : "Review what was found"}
      subtitle={done ? `${found.length} of ${queue.length} looked up. Only what is ticked is saved.` : `Looking up ${found.length + 1} of ${queue.length}…`}
      footer={
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="text-[11px] text-danger">{error}</p>}
          {note && <p role="status" className="text-[11px] text-dim">{note}</p>}
          {!done && <Button type="button" onClick={() => { open.current = false; setStopped(true); }}>Stop here</Button>}
          <Button type="button" onClick={onClose} disabled={saving}>{note ? "Close" : "Cancel"}</Button>
          <Button type="button" disabled={saving || empties.length === 0} onClick={() => setTicked((t) => new Set([...t, ...empties.map((f) => f.tick)]))}>
            Tick empty boxes
          </Button>
          <Button type="button" variant="primary" disabled={saving || !done || chosen.length === 0} onClick={save}>
            {saving ? "Saving…" : `Save ${chosen.length || ""} ${chosen.length === 1 ? "value" : "values"}`}
          </Button>
        </div>
      }
    >
      <div className="divide-y divide-ink-700 px-4" aria-live="polite" aria-busy={!done}>
        {found.length === 0 && <p className="py-4 text-xs text-dim">Looking up…</p>}
        {[...useful, ...doubtful, ...failed].map((m) => (
          <section key={m.id} className="py-3">
            <h4 className="text-xs font-semibold text-bright">{m.name}</h4>
            {!m.ok ? (
              <p className="mt-1 break-words text-[11px] text-danger">{m.error}</p>
            ) : (
              <>
                <p className="mt-0.5 text-[11px] text-mute">From {m.source}{m.confidence === "low" ? " · check this one: nothing is ticked for you" : ""}</p>
                <LookupSources sources={m.sources} fromMemory={m.fromMemory} />
                {m.warning && <p className="mt-0.5 break-words text-[11px] text-warn">{m.warning}</p>}
                {m.fills.length === 0 && <p className="mt-1 text-[11px] text-dim">Nothing new found.</p>}
                <ul>
                  {m.fills.map((f) => {
                    const tick = `${m.id}:${f.key}`;
                    return (
                      <li key={f.key}>
                        <label className="m-0 flex items-start gap-2 py-1.5 text-[11px] font-normal">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 shrink-0"
                            checked={ticked.has(tick)}
                            disabled={saving}
                            onChange={() => {
                              const next = new Set(ticked);
                              if (!next.delete(tick)) next.add(tick);
                              setTicked(next);
                            }}
                          />
                          <span className="min-w-0 break-words">
                            <span className="font-medium text-bright">{f.label}</span> <span className="text-dim">{f.to}</span>
                            {f.from && <span className="block text-mute">Replaces: {f.from}</span>}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        ))}
        {nothing > 0 && <p className="py-3 text-[11px] text-mute">{nothing} {nothing === 1 ? "material" : "materials"} had nothing new to add.</p>}
      </div>
    </Modal>
  );
}
