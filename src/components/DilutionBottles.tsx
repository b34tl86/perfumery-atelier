"use client";

import { useEffect, useState } from "react";
import { lookupBottles, saveBottleLeft } from "@/app/actions";
import type { Ingredient } from "@/db/schema";
import type { BottleSummary } from "@/lib/dilutions";
import { grams } from "@/lib/format";
import { useCan } from "./bench-prefs";
import { Button } from "./ui";

/** Each diluted bottle of a material: made, used by batches, and what is left. */
export function DilutionBottles({ material }: { material: Ingredient }) {
  const canEdit = useCan()("materials", "edit");
  const [bottles, setBottles] = useState<BottleSummary[] | null>(null);
  const [editing, setEditing] = useState<{ percent: number | null; strength: string; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    lookupBottles(material.id)
      .then((b) => current && setBottles(b))
      .catch(() => current && setError("Could not load the bottles."));
    return () => {
      current = false;
    };
  }, [material.id]);

  const counted = new Map((bottles ?? []).map((b) => [b.percent, b]));
  const strengths = [...new Set([...counted.keys(), material.dilution, ...material.dilutions])].filter((p) => p > 0 && p < 100).sort((a, b) => b - a);

  const save = async () => {
    if (!editing) return;
    const percent = Number(editing.strength);
    // Setting an amount replaces it, so a bottle already counted is corrected on its own row.
    if (editing.percent === null && counted.has(Number(percent.toFixed(2)))) {
      setError(`There is already a ${percent}% bottle. Correct its amount in the list.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await saveBottleLeft(material.id, percent, Number(editing.value));
      if (res.ok) {
        setBottles(await lookupBottles(material.id));
        setEditing(null);
      } else setError(res.error);
    } catch {
      setError("No answer from the server. Open the material again to check the amount.");
    } finally {
      setBusy(false);
    }
  };

  const edit = (percent: number | null, strength: string, value: string) => {
    setError(null);
    setEditing({ percent, strength, value });
  };

  const form = (p: number | null) => editing && (
    <form
      className="ml-auto flex flex-wrap items-center justify-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {p === null && (
        <>
          <input
            type="number" min="0.01" max="99.99" step="any" required autoFocus
            aria-label="Strength of the bottle in percent"
            value={editing.strength}
            onChange={(e) => setEditing({ ...editing, strength: e.target.value })}
            className="num !w-20 text-right"
          />
          <span className="text-mute">%</span>
        </>
      )}
      <input
        type="number" min="0" step="any" required autoFocus={p !== null}
        aria-label={p === null ? "Grams in the bottle" : `Grams in the ${p}% bottle`}
        value={editing.value}
        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
        className="num !w-20 text-right"
      />
      <span className="text-mute">g</span>
      <Button type="button" disabled={busy} onClick={() => { setError(null); setEditing(null); }}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save amount"}</Button>
    </form>
  );

  // With nothing to add, a list of no strengths would be an empty card.
  if (!canEdit && strengths.length === 0) return null;

  return (
    <section className="m-box p-3.5" aria-label="Diluted bottles">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-[13.5px] font-medium text-bright">Diluted bottles</h3>
        <span className="text-[11px] text-mute">Batches use these before the neat material</span>
      </div>
      <ul className="divide-y divide-ink-800">
        {strengths.map((p) => {
          const b = counted.get(p);
          return (
            <li key={p} className="flex min-h-[44px] flex-wrap items-center gap-x-4 gap-y-1.5 py-1.5 text-[12px]">
              <span className="num w-12 text-bright">{p}%</span>
              {editing?.percent === p ? (
                form(p)
              ) : (
                <>
                  <span className="num text-mute">{b ? `made ${grams(b.madeG)} · used ${grams(b.usedG)}` : bottles ? "not counted" : ""}</span>
                  <span className="ml-auto flex items-center gap-3">
                    {b && <span className={`num ${b.stockG > 0 ? "text-bright" : "text-warn"}`}>{grams(b.stockG)} left</span>}
                    {canEdit && (
                      <Button type="button" disabled={!bottles} onClick={() => edit(p, String(p), b ? String(Number(b.stockG.toFixed(3))) : "")} aria-label={`${b ? "Correct" : "Enter"} the grams in the ${p}% bottle`}>
                        {b ? "Correct" : "Enter grams"}
                      </Button>
                    )}
                  </span>
                </>
              )}
            </li>
          );
        })}
        {canEdit && (
          <li className="flex min-h-[44px] flex-wrap items-center gap-2 py-1.5 text-[12px]">
            {editing && editing.percent === null ? form(null) : (
              <>
                <span className="text-mute">{strengths.length ? "Another strength on your shelf?" : "Already have one made up?"}</span>
                <Button type="button" className="ml-auto" disabled={!bottles} onClick={() => edit(null, "", "")}>Add a bottle</Button>
              </>
            )}
          </li>
        )}
      </ul>
      {error && <p role="alert" className="mt-1.5 text-[11px] text-danger">{error}</p>}
    </section>
  );
}
