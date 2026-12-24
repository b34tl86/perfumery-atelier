"use client";

import { useEffect, useRef, useState } from "react";
import { bulkEditIngredients, suggestForIngredient } from "@/app/actions";
import { mergeFills } from "@/lib/materialFill";
import { LookupSources } from "./LookupSources";
import { Button } from "./ui";
import { Modal } from "./Modal";

type Found = { id: string } & Awaited<ReturnType<typeof suggestForIngredient>>;

/** Looks each material up, then saves only the values that are ticked. */
export function AutoFillReview({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const [found, setFound] = useState<Found[]>([]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // The list this dialog was opened for, whatever happens to the selection behind it.
  const [queue] = useState(ids);
  const started = useRef(false);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    if (!started.current) {
      started.current = true;
      void (async () => {
        for (const id of queue) {
          if (!open.current) return;
          const res = await suggestForIngredient(id).catch(() => ({ ok: false as const, name: "One material", error: "No answer from the server." }));
          setFound((f) => [...f, { id, ...res }]);
        }
      })();
    }
    return () => {
      open.current = false;
    };
  }, [queue]);

  const done = found.length === queue.length;
  const all = found.flatMap((m) => (m.ok ? m.fills.map((f) => ({ ...f, id: m.id, tick: `${m.id}:${f.key}` })) : []));
  const empties = all.filter((f) => f.empty);
  const chosen = all.filter((f) => ticked.has(f.tick));

  async function save() {
    setSaving(true);
    setError("");
    try {
      for (const m of found) {
        const mine = chosen.filter((f) => f.id === m.id);
        if (m.ok && mine.length) await bulkEditIngredients([m.id], mergeFills(m.tags, mine));
      }
      onClose();
    } catch {
      setError("Not everything was saved. Check your connection and save again.");
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      requireExplicitClose
      maxHeight="max-h-[calc(100dvh-13rem)]"
      title="Review what was found"
      subtitle={done ? "Nothing is saved until you tick it." : `Looking up ${found.length + 1} of ${queue.length}…`}
      footer={
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="text-[11px] text-danger">{error}</p>}
          <Button type="button" onClick={onClose} disabled={saving}>Cancel</Button>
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
        {found.map((m) => (
          <section key={m.id} className="py-3">
            <h4 className="text-xs font-semibold text-bright">{m.name}</h4>
            {!m.ok ? (
              <p className="mt-1 break-words text-[11px] text-danger">{m.error}</p>
            ) : (
              <>
                <p className="mt-0.5 text-[11px] text-mute">From {m.source}, confidence {m.confidence}</p>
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
      </div>
    </Modal>
  );
}
