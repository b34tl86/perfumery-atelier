"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Accord, Batch, Formula, Ingredient, Settings, FormulaSummary } from "@/db/schema";
import { analyseFormula, costBatch, scaleToMass } from "@/lib/calc";
import { deleteBatch, deleteBatchDirect, restoreBatch, saveBatch } from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  Meter,
  Panel,
  Stat,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
  PageHeader,
} from "./ui";
import { grams, n1 } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { money } from "@/lib/currency";

export function ProductionClient({
  batches,
  formulas,
  ingredients,
  accords,
  settings,
  startOpen = false,
  startFormulaId,
}: {
  batches: Batch[];
  formulas: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  settings: Settings;
  /** Deep link: /production?new=1 opens the batch form on arrival. */
  startOpen?: boolean;
  /** Deep link: ?formula=<id> also preselects that formula. */
  startFormulaId?: string;
}) {
  const [open, setOpen] = useState(startOpen);
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ batch: Batch; message: string; expiresAt: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);

  useEffect(() => {
    if (!undoToast) return;
    const interval = setInterval(() => setUndoNow(Date.now()), 1000);
    const timeout = setTimeout(() => {
      setUndoToast(null);
    }, Math.max(0, undoToast.expiresAt - Date.now()));
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [undoToast]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const batch = deleteTarget;
    setIsDeleting(true);
    try {
      await deleteBatchDirect(batch.id);
      setUndoToast({
        batch,
        message: `Deleted batch ${batch.code}`,
        expiresAt: Date.now() + 10000,
      });
      setUndoNow(Date.now());
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await restoreBatch(undoToast.batch);
    setUndoToast(null);
  };

  const rows = batches.map((b) => {
    const f = formulas.find((x) => x.id === b.formulaId);
    const analysis = analyseFormula(f?.components ?? [], ingredients, accords, {
      concentration: b.concentration,
      alcoholPricePerG: settings.alcoholPricePerG,
    });
    const costing = costBatch(analysis, {
      volumeMl: b.volumeMl,
      concentration: b.concentration,
      density: b.density,
      packagingCost: b.packagingCost,
      units: b.units,
      alcoholPricePerG: settings.alcoholPricePerG,
    });
    return { batch: b, formula: f, costing };
  });

  const totalUnits = rows.reduce((s, r) => s + r.batch.units, 0);
  const totalCost = rows.reduce((s, r) => s + r.costing.totalCost, 0);
  const totalCompound = rows.reduce((s, r) => s + r.costing.batchCompoundG, 0);

  const batchColumns: Column<(typeof rows)[number]>[] = [
    { key: "code", header: "Batch", value: (r) => r.batch.code },
    { key: "formula", header: "Formula", value: (r) => (r.formula ? `${r.formula.name} v${r.formula.version}` : "deleted") },
    { key: "date", header: "Date", value: (r) => r.batch.date },
    { key: "vol", header: "Volume ml", value: (r) => amount(r.batch.volumeMl, 0), align: "right" },
    { key: "conc", header: "Conc %", value: (r) => n1(r.batch.concentration), align: "right" },
    { key: "units", header: "Units", value: (r) => r.batch.units, align: "right" },
    { key: "compound", header: "Compound g", value: (r) => amount(r.costing.batchCompoundG), align: "right" },
    { key: "cpd", header: "Compound AED", value: (r) => amount(r.costing.compoundCost), align: "right" },
    { key: "alc", header: "Alcohol AED", value: (r) => amount(r.costing.alcoholCost), align: "right" },
    { key: "pack", header: "Packaging AED", value: (r) => amount(r.costing.packagingCost), align: "right" },
    { key: "unit", header: "Unit cost AED", value: (r) => amount(r.costing.unitCost), align: "right" },
    { key: "total", header: "Batch cost AED", value: (r) => amount(r.costing.totalCost), align: "right" },
  ];

  return (
    <div className="space-y-3">
      <PageHeader
        title="Production"
        actions={
          <>
            <ExportMenu rows={rows} columns={batchColumns} title="Production batches" />
            <Button variant="primary" size="md" onClick={() => setOpen((o) => !o)}>
              {open ? "Cancel" : "+ New batch"}
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Batches" value={rows.length} />
        <Stat label="Units produced" value={totalUnits} />
        <Stat label="Compound used" value={grams(totalCompound)} />
        <Stat label="Total cost" value={money(totalCost)} sub="materials + alcohol + packaging" />
      </div>

      <Panel title="Batches">
        {open && (
          <BatchForm
            formulas={formulas}
            ingredients={ingredients}
            accords={accords}
            settings={settings}
            startFormulaId={startFormulaId}
            onDone={() => setOpen(false)}
          />
        )}

        {rows.length === 0 ? (
          <Empty>No batches recorded yet.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Batch</Th>
                <Th>Formula</Th>
                <Th>Date</Th>
                <Th align="right">Vol</Th>
                <Th align="right">Conc</Th>
                <Th align="right">Units</Th>
                <Th align="right">Compound</Th>
                <Th align="right">Cpd cost</Th>
                <Th align="right">Alcohol</Th>
                <Th align="right">Pack</Th>
                <Th align="right">Unit cost</Th>
                <Th align="right">Batch cost</Th>
                <Th align="right">Drew</Th>
                <Th align="right">Ready</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ batch: b, formula: f, costing: c }) => {
                const ready = new Date(b.date);
                // The concentrate rests, then the diluted batch macerates: both from Settings.
                ready.setDate(ready.getDate() + settings.maturationDays + settings.macerationDays);
                const readyStr = ready.toISOString().slice(0, 10);
                const matured = ready <= new Date();
                return (
                  <Tr key={b.id}>
                    <Td mono className="font-medium text-bright">{b.code}</Td>
                    <Td>
                      {f ? (
                        <Link href={`/formulas/${f.id}`} className="text-dim hover:text-jade">
                          {f.name} v{f.version}
                        </Link>
                      ) : (
                        <span className="text-danger">· deleted ·</span>
                      )}
                    </Td>
                    <Td mono className="text-mute">{b.date}</Td>
                    <Td align="right" mono>{n1(b.volumeMl)} ml</Td>
                    <Td align="right" mono>{n1(b.concentration)}%</Td>
                    <Td align="right" mono>{b.units}</Td>
                    <Td align="right" mono className="text-jade">{grams(c.batchCompoundG)}</Td>
                    <Td align="right" mono>{money(c.compoundCost)}</Td>
                    <Td align="right" mono className="text-dim">{money(c.alcoholCost)}</Td>
                    <Td align="right" mono className="text-dim">{money(c.packagingCost)}</Td>
                    <Td align="right" mono className="text-bright">{money(c.unitCost)}</Td>
                    <Td align="right" mono>{money(c.totalCost)}</Td>
                    <Td align="right" mono className={b.deductions.length ? "text-dim" : "text-mute"}>
                      {b.deductions.length
                        ? grams(b.deductions.reduce((s, d) => s + d.grams, 0))
                        : "not taken"}
                    </Td>
                    <Td align="right" mono className={matured ? "text-ok" : "text-warn"}>
                      {readyStr}
                    </Td>
                    <Td align="right">
                      <Button
                        variant="danger"
                        type="button"
                        onClick={() => setDeleteTarget(b)}
                        title={`Delete batch ${b.code}`}
                        aria-label={`Delete batch ${b.code}`}
                      >
                        ×
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <Panel title="Costing basis">
        <div className="grid gap-3 p-3 text-[11px] text-mute sm:grid-cols-3">
          <p>
            <span className="text-dim">Compound cost</span> comes from the formula as
            written: each line&apos;s neat material at its price per gram, plus the
            carrier solvent its dilution brings in.
          </p>
          <p>
            <span className="text-dim">Unit cost</span> is compound + ethanol + packaging
            for one finished bottle, using the batch density to convert millilitres to
            grams.
          </p>
          <p>
            <span className="text-dim">Ready</span> adds {settings.maturationDays} days of concentrate
            maturation and {settings.macerationDays} days of maceration to the batch date. Change
            either in Settings.
          </p>
          <p>
            <span className="text-dim">Stock.</span> Recording a batch draws its materials
            from inventory and remembers exactly what it took, so deleting the batch puts
            back that same amount even if the formula has changed since.
          </p>
        </div>
      </Panel>

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete batch ${deleteTarget.code}?` : undefined}
        subtitle="This will delete the batch record and return its consumed ingredients back to stock. You can undo for 10 seconds."
        count={1}
        itemName="batch"
        loading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}
    </div>
  );
}


/**
 * Batch entry with a live preview of what the batch will take out of stock,
 * because recording one moves inventory and that should never be a surprise.
 */
function BatchForm({
  formulas,
  ingredients,
  accords,
  settings,
  startFormulaId,
  onDone,
}: {
  formulas: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  settings: Settings;
  startFormulaId?: string;
  onDone: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const preselected = formulas.find((f) => f.id === startFormulaId);
  const [formulaId, setFormulaId] = useState(preselected?.id ?? "");
  const [volumeMl, setVolumeMl] = useState(50);
  const [concentration, setConcentration] = useState(preselected?.concentration ?? 20);
  const [density, setDensity] = useState(0.87);
  const [units, setUnits] = useState(1);
  const [skipStock, setSkipStock] = useState(false);

  const formula = formulas.find((f) => f.id === formulaId);
  const compoundG = ((volumeMl * density * concentration) / 100) * units;

  const draw = useMemo(() => {
    if (!formula) return [];
    const analysis = analyseFormula(formula.components, ingredients, accords, {
      concentration,
      alcoholPricePerG: settings.alcoholPricePerG,
    });
    return scaleToMass(analysis, compoundG)
      .map(({ line, grams: g }) => {
        const needed = (g * line.dilution) / 100;
        return {
          ingredient: line.ingredient,
          needed,
          after: line.ingredient.stockG - needed,
          short: needed > line.ingredient.stockG,
        };
      })
      .sort((a, b) => Number(b.short) - Number(a.short) || b.needed - a.needed);
  }, [formula, ingredients, accords, concentration, compoundG, settings.alcoholPricePerG]);

  const shortages = draw.filter((d) => d.short);

  return (
    <form
      action={async (fd) => {
        fd.set("skipStock", skipStock ? "1" : "0");
        await saveBatch(fd);
        onDone();
      }}
      className="border-b border-ink-700"
    >
      <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 lg:grid-cols-8">
        <div className="col-span-2">
          <label>Formula</label>
          <select
            name="formulaId"
            required
            value={formulaId}
            onChange={(e) => {
              setFormulaId(e.target.value);
              const f = formulas.find((x) => x.id === e.target.value);
              // A formula carries its intended concentration; start from that.
              if (f) setConcentration(f.concentration);
            }}
          >
            <option value="" disabled>
              Select…
            </option>
            {formulas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} v{f.version}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Batch code</label>
          <input name="code" required placeholder="2026-014" />
        </div>
        <div>
          <label>Date</label>
          <input type="date" name="date" defaultValue={today} />
        </div>
        <div>
          <label>Volume ml</label>
          <input
            type="number"
            step="1"
            name="volumeMl"
            value={volumeMl}
            onChange={(e) => setVolumeMl(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Conc %</label>
          <input
            type="number"
            step="0.5"
            name="concentration"
            value={concentration}
            onChange={(e) => setConcentration(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Density g/ml</label>
          <input
            type="number"
            step="0.001"
            name="density"
            value={density}
            onChange={(e) => setDensity(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Units</label>
          <input
            type="number"
            step="1"
            name="units"
            value={units}
            onChange={(e) => setUnits(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Packaging / unit</label>
          <input type="number" step="0.01" name="packagingCost" defaultValue={0} />
        </div>
        <div className="col-span-2 sm:col-span-3 lg:col-span-7">
          <label>Notes</label>
          <input name="notes" placeholder="Maceration, filtration, observations." />
        </div>
      </div>

      {formula && (
        <div className="border-t border-ink-700 px-3 py-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-mute">
              Will draw from stock — {grams(compoundG)} of compound across {draw.length}{" "}
              materials
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 normal-case tracking-normal">
              <input
                type="checkbox"
                checked={skipStock}
                onChange={(e) => setSkipStock(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              <span className="text-[11px] text-dim">
                Record without touching stock
              </span>
            </label>
          </div>

          {shortages.length > 0 && !skipStock && (
            <p className="mb-1.5 text-[11px] text-warn">
              {shortages.length} material{shortages.length === 1 ? "" : "s"} short of what
              this batch needs. Stock will floor at zero rather than go negative — fix the
              inventory or tick the box above.
            </p>
          )}

          <div className="max-h-52 overflow-y-auto rounded border border-ink-700">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Material</Th>
                  <Th align="right">Takes</Th>
                  <Th align="right">Have</Th>
                  <Th align="right">Left</Th>
                  <Th>Level after</Th>
                </tr>
              </thead>
              <tbody>
                {draw.map((d) => (
                  <Tr key={d.ingredient.id}>
                    <Td className={d.short ? "text-warn" : "text-bright"}>
                      {d.ingredient.name}
                    </Td>
                    <Td align="right" mono className="text-jade">{grams(d.needed)}</Td>
                    <Td align="right" mono className="text-dim">
                      {grams(d.ingredient.stockG)}
                    </Td>
                    <Td
                      align="right"
                      mono
                      className={d.short ? "text-danger" : d.after <= d.ingredient.reorderG ? "text-warn" : "text-dim"}
                    >
                      {d.short ? "short" : grams(d.after)}
                    </Td>
                    <Td className="w-24">
                      <Meter
                        value={Math.max(0, d.after)}
                        max={Math.max(d.ingredient.stockG, 1)}
                        tone={d.short ? "danger" : d.after <= d.ingredient.reorderG ? "warn" : "ok"}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-ink-700 px-3 py-2">
        <Button type="submit" variant="primary">
          Record batch
        </Button>
        <Button type="button" onClick={onDone}>
          Cancel
        </Button>
        <span className="ml-auto text-[11px] text-mute">
          Ready after {settings.maturationDays} days maturation and {settings.macerationDays} days maceration.
        </span>
      </div>
    </form>
  );
}
