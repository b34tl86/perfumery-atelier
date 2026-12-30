"use client";

import { useMemo, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { updateBatch } from "@/app/actions";
import type { Accord, Batch, FormulaSummary, Ingredient } from "@/db/schema";
import { masses, resizeDraw, sizeChanged, splitWeighed, stockChanges, type BatchSize } from "@/lib/batchEdit";
import { analyseFormula } from "@/lib/calc";
import { shownCode } from "@/lib/currency";
import type { Bottle } from "@/lib/dilutionBottles";
import { grams, n1 } from "@/lib/format";
import type { PageSettings } from "@/lib/visibleData";
import { useCan } from "./bench-prefs";
import { IfraCheck } from "./IfraCheck";
import { Blend, Button, MoneyField, NumberInput, TableWrap, Td, Th, Tr } from "./ui";

/** Corrects a recorded batch, and shows what that does to stock before it is saved. */
export function EditBatchForm({
  batch,
  formula,
  weighed,
  ingredients,
  accords,
  settings,
  bottles,
  onDone,
}: {
  batch: Batch;
  formula: FormulaSummary | undefined;
  /** It holds what went on the scale: only how that is shared out can change. */
  weighed: boolean;
  ingredients: Ingredient[];
  accords: Accord[];
  settings: PageSettings;
  bottles: Bottle[];
  onDone: () => void;
}) {
  const can = useCan();
  const [typed, setTyped] = useState<BatchSize>({ volumeMl: batch.volumeMl, concentration: batch.concentration, density: batch.density, units: batch.units });
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState("");
  /** The strength the server refused as over a limit, when this screen had not seen it. */
  const [askedFor, setAskedFor] = useState<number | null>(null);

  const real = Object.values(typed).every((n) => n > 0) && typed.concentration <= 100 && Number.isInteger(typed.units);
  const size = weighed && real ? splitWeighed(batch, typed.units) : typed;
  const { volumeMl, concentration, density, units } = size;
  const resized = real && !weighed && sizeChanged(batch, size);
  const drew = batch.deductions.length > 0;

  const changes = useMemo(() => {
    if (!resized || !drew || masses(batch).compound <= 0) return [];
    const next = resizeDraw(batch, { volumeMl, concentration, density, units }, ingredients, bottles);
    return stockChanges(batch.deductions, next, ingredients, bottles);
  }, [resized, drew, batch, volumeMl, concentration, density, units, ingredients, bottles]);
  const names = useMemo(() => new Map(ingredients.map((i) => [i.id, i.name])), [ingredients]);
  const short = new Set(changes.filter((c) => c.short).map((c) => c.ingredientId)).size;

  const stronger = real && concentration !== batch.concentration;
  const analysis = useMemo(
    () => (stronger && formula ? analyseFormula(formula.components, ingredients, accords, { concentration, alcoholPricePerG: settings.alcoholPricePerG }) : null),
    [stronger, formula, ingredients, accords, concentration, settings.alcoholPricePerG],
  );

  const box = (label: string, name: keyof BatchSize, step: string, fixed = false) => (
    <div>
      <label htmlFor={`edit-${name}`}>{label}</label>
      <NumberInput
        id={`edit-${name}`}
        name={name}
        step={step}
        min={name === "units" ? 1 : 0}
        max={name === "concentration" ? 100 : undefined}
        required
        readOnly={fixed}
        className={fixed ? "opacity-60" : undefined}
        value={fixed ? Number(size[name].toFixed(3)) : typed[name]}
        onChange={(e) => !fixed && setTyped((t) => ({ ...t, [name]: Number(e.target.value) }))}
      />
    </div>
  );

  return (
    <form
      action={async (fd) => {
        setSaving(true);
        setRefused("");
        try {
          const res = await updateBatch(fd);
          if (res.ok) return onDone();
          setRefused(res.error);
          if (res.overLimit) setAskedFor(concentration);
        } catch (err) {
          unstable_rethrow(err);
          setRefused("No answer from the app. Reload and check the batch before you save again.");
        } finally {
          setSaving(false);
        }
      }}
      // After an action React puts a form back as it was. A refused correction keeps what was typed.
      onReset={(e) => e.preventDefault()}
    >
      <input type="hidden" name="id" value={batch.id} />
      <input type="hidden" name="rev" value={batch.rev ?? ""} />
      <div className="grid grid-cols-2 gap-2.5 px-4 py-3 sm:grid-cols-4">
        <div className="col-span-2">
          <label htmlFor="edit-code">Batch code</label>
          <input id="edit-code" name="code" required defaultValue={batch.code} />
        </div>
        <div className="col-span-2">
          <label htmlFor="edit-date">Date</label>
          <input id="edit-date" type="date" name="date" required defaultValue={batch.date} />
        </div>
        {box("Volume ml", "volumeMl", "any", weighed)}
        {box("Conc %", "concentration", "any", weighed)}
        {box("Density g/ml", "density", "any", weighed)}
        {box("Units", "units", "1")}
        <div className="col-span-2">
          <label htmlFor="edit-packaging">Packaging / unit ({shownCode()})</label>
          <MoneyField id="edit-packaging" name="packagingCost" defaultValue={batch.packagingCost} />
        </div>
        <div className="col-span-2 sm:col-span-4">
          <label htmlFor="edit-notes">Notes</label>
          <input id="edit-notes" name="notes" defaultValue={batch.notes ?? ""} placeholder="Maceration, filtration, observations." />
        </div>
      </div>

      {analysis && (
        <div className="border-t border-ink-700 px-4 py-2.5">
          {/* A new key for another strength, so a tick given for one does not carry over. */}
          <IfraCheck key={concentration} analysis={analysis} strength={`${n1(concentration)}%`} asked={askedFor === concentration} confirm={{ name: "overLimitOk", value: "1", required: true }} />
        </div>
      )}

      <section aria-label="Stock changes" className="border-t border-ink-700 px-4 py-3 text-[12px]">
        <h3 className="mb-1.5 text-[13px] font-medium text-bright">Stock changes</h3>
        <p aria-live="polite" className={short ? "text-warn" : "text-dim"}>
          {weighed
            ? `Stock stays as it is. This batch was weighed on the scale, so its ${grams(masses(batch).compound)} of compound do not change; more units share them out.`
            : !real
              ? "Enter a volume and density above 0, a strength up to 100%, and whole units."
              : !drew
                ? "This batch was recorded without touching stock, so nothing changes."
                : !resized
                  ? "Stock stays as it is."
                  : changes.length === 0
                    ? "What it takes is worked out from the formula when you save."
                    : short > 0
                      ? `You have too little of ${short} ${short === 1 ? "material" : "materials"} for this size. Correct the stock first, or accept below that ${short === 1 ? "it goes" : "they go"} to zero.`
                      : "Only the difference moves."}
        </p>
        {changes.length > 0 && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded border border-ink-700">
            <TableWrap fit>
              <thead>
                <tr><Th dense>Material</Th><Th dense align="right">Change</Th><Th dense align="right">Have</Th><Th dense align="right">After</Th></tr>
              </thead>
              <tbody>
                {changes.map((c) => (
                  <Tr key={`${c.ingredientId}:${c.dilution ?? ""}`}>
                    <Td dense className={c.short ? "text-warn" : "text-bright"}>
                      {names.get(c.ingredientId) ?? "Deleted material"}
                      {c.dilution && <span className="num block text-[11px] text-mute">{c.dilution}% bottle</span>}
                    </Td>
                    <Td dense align="right" mono className="text-bright">{c.change > 0 ? "+" : ""}{grams(c.change)}</Td>
                    <Td dense align="right" mono className="text-dim">{grams(c.have)}</Td>
                    <Td dense align="right" mono className={c.short ? "text-danger" : "text-dim"}>{c.short ? "short" : grams(c.after)}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </section>

      {short > 0 && (
        // Required, so neither the button nor Enter in a field saves it unread. A new size asks again.
        <label key={`${volumeMl}-${concentration}-${density}-${units}`} className="flex cursor-pointer items-center gap-2 border-t border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-bright">
          <input type="checkbox" required className="h-4 w-4 shrink-0" />
          Set {short === 1 ? "the short material" : `the ${short} short materials`} to 0 g in stock
        </label>
      )}

      {refused && <p role="alert" className="border-t border-danger/40 bg-danger/10 px-4 py-2 text-[12px] text-danger">{refused}</p>}
      <div className="flex items-center gap-2 border-t border-ink-700 px-4 py-3">
        {can("production", "edit") && <Button type="submit" variant="primary" disabled={saving}><Blend>{saving ? "Saving…" : "Save changes"}</Blend></Button>}
        <Button type="button" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
