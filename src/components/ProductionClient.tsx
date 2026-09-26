"use client";

import { useState } from "react";
import Link from "next/link";
import type { Accord, Batch, Formula, Ingredient, Settings } from "@/db/schema";
import { analyseFormula, costBatch } from "@/lib/calc";
import { deleteBatch, saveBatch } from "@/app/actions";
import { Button, Empty, Panel, Stat, TableWrap, Td, Th, Tr } from "./ui";
import { grams, money, n1, n2 } from "@/lib/format";

export function ProductionClient({
  batches,
  formulas,
  ingredients,
  accords,
  settings,
}: {
  batches: Batch[];
  formulas: Formula[];
  ingredients: Ingredient[];
  accords: Accord[];
  settings: Settings;
}) {
  const [open, setOpen] = useState(false);
  const currency = settings.currency;
  const today = new Date().toISOString().slice(0, 10);

  const rows = batches.map((b) => {
    const f = formulas.find((x) => x.id === b.formulaId);
    const analysis = analyseFormula(f?.components ?? [], ingredients, accords, {
      concentration: b.concentration,
      alcoholPricePerKg: settings.alcoholPricePerKg,
    });
    const costing = costBatch(analysis, {
      volumeMl: b.volumeMl,
      concentration: b.concentration,
      density: b.density,
      packagingCost: b.packagingCost,
      units: b.units,
      alcoholPricePerKg: settings.alcoholPricePerKg,
    });
    return { batch: b, formula: f, costing };
  });

  const totalUnits = rows.reduce((s, r) => s + r.batch.units, 0);
  const totalCost = rows.reduce((s, r) => s + r.costing.totalCost, 0);
  const totalCompound = rows.reduce((s, r) => s + r.costing.batchCompoundG, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Batches" value={rows.length} />
        <Stat label="Units produced" value={totalUnits} />
        <Stat label="Compound used" value={grams(totalCompound)} />
        <Stat label="Total cost" value={money(totalCost, currency)} sub="materials + alcohol + packaging" />
      </div>

      <Panel
        title="Production batches"
        right={
          <Button variant="primary" onClick={() => setOpen((o) => !o)}>
            {open ? "Cancel" : "+ New batch"}
          </Button>
        }
      >
        {open && (
          <form
            action={async (fd) => {
              await saveBatch(fd);
              setOpen(false);
            }}
            className="grid grid-cols-2 gap-2.5 border-b border-ink-700 p-3 sm:grid-cols-4 lg:grid-cols-8"
          >
            <div className="col-span-2">
              <label>Formula</label>
              <select name="formulaId" required defaultValue="">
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
              <input type="number" step="1" name="volumeMl" defaultValue={50} />
            </div>
            <div>
              <label>Conc %</label>
              <input type="number" step="0.5" name="concentration" defaultValue={20} />
            </div>
            <div>
              <label>Density g/ml</label>
              <input type="number" step="0.001" name="density" defaultValue={0.87} />
            </div>
            <div>
              <label>Packaging / unit</label>
              <input type="number" step="0.01" name="packagingCost" defaultValue={0} />
            </div>
            <div>
              <label>Units</label>
              <input type="number" step="1" name="units" defaultValue={1} />
            </div>
            <div className="col-span-2 sm:col-span-3 lg:col-span-6">
              <label>Notes</label>
              <input name="notes" placeholder="Maceration, filtration, observations." />
            </div>
            <div className="col-span-2 sm:col-span-4 lg:col-span-8">
              <Button type="submit" variant="primary">
                Record batch
              </Button>
              <span className="ml-3 text-[10px] text-mute">
                Default maceration {settings.macerationDays} days.
              </span>
            </div>
          </form>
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
                <Th align="right">Ready</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ batch: b, formula: f, costing: c }) => {
                const ready = new Date(b.date);
                ready.setDate(ready.getDate() + settings.macerationDays);
                const readyStr = ready.toISOString().slice(0, 10);
                const matured = ready <= new Date();
                return (
                  <Tr key={b.id}>
                    <Td mono className="font-medium text-bright">{b.code}</Td>
                    <Td>
                      {f ? (
                        <Link href={`/formulas/${f.id}`} className="text-dim hover:text-gold">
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
                    <Td align="right" mono className="text-gold">{grams(c.batchCompoundG)}</Td>
                    <Td align="right" mono>{money(c.compoundCost, currency)}</Td>
                    <Td align="right" mono className="text-dim">{money(c.alcoholCost, currency)}</Td>
                    <Td align="right" mono className="text-dim">{money(c.packagingCost, currency)}</Td>
                    <Td align="right" mono className="text-bright">{money(c.unitCost, currency)}</Td>
                    <Td align="right" mono>{money(c.totalCost, currency)}</Td>
                    <Td align="right" mono className={matured ? "text-ok" : "text-warn"}>
                      {readyStr}
                    </Td>
                    <Td align="right">
                      <form action={deleteBatch}>
                        <input type="hidden" name="id" value={b.id} />
                        <Button variant="danger" type="submit">
                          ×
                        </Button>
                      </form>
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
            written: each line&apos;s neat material at its price per kilogram, plus the
            carrier solvent its dilution brings in.
          </p>
          <p>
            <span className="text-dim">Unit cost</span> is compound + ethanol + packaging
            for one finished bottle, using the batch density to convert millilitres to
            grams.
          </p>
          <p>
            <span className="text-dim">Ready</span> adds the default maceration window of{" "}
            {settings.macerationDays} days to the batch date. Change it in Settings.
          </p>
        </div>
      </Panel>
    </div>
  );
}
