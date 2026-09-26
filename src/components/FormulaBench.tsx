"use client";

import { useMemo, useState } from "react";
import type { Accord, Component, Formula, Ingredient } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import { branchFormula, saveFormula } from "@/app/actions";
import {
  Button,
  Empty,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  Stat,
  StatusTag,
  TableWrap,
  Td,
  Th,
  Tr,
} from "./ui";
import { STATUSES, grams, labelize, money, n1, n2 } from "@/lib/format";

export function FormulaBench({
  formula,
  ingredients,
  accords,
  currency,
  alcoholPricePerKg,
}: {
  formula: Formula;
  ingredients: Ingredient[];
  accords: Accord[];
  currency: string;
  alcoholPricePerKg: number;
}) {
  const [components, setComponents] = useState<Component[]>(formula.components);
  const [concentration, setConcentration] = useState(formula.concentration);
  const [batchSize, setBatchSize] = useState(10);
  const [picker, setPicker] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const analysis = useMemo(
    () => analyseFormula(components, ingredients, accords, { concentration, alcoholPricePerKg }),
    [components, ingredients, accords, concentration, alcoholPricePerKg],
  );

  const scaled = useMemo(() => scaleToMass(analysis, batchSize), [analysis, batchSize]);

  const mutate = (fn: (draft: Component[]) => Component[]) => {
    setComponents((c) => fn([...c]));
    setDirty(true);
  };

  const addRef = (value: string) => {
    if (!value) return;
    const [kind, refId] = value.split(":") as ["ingredient" | "accord", string];
    mutate((d) => [...d, { kind, refId, parts: 1 }]);
    setPicker("");
  };

  const nameOf = (c: Component) =>
    c.kind === "accord"
      ? accords.find((a) => a.id === c.refId)?.name ?? "· missing accord ·"
      : ingredients.find((i) => i.id === c.refId)?.name ?? "· missing material ·";

  const totalParts = components.reduce((s, c) => s + (c.parts || 0), 0);

  const breaches = analysis.ifra.filter((f) => f.ratio > 1);
  const nearLimit = analysis.ifra.filter((f) => f.ratio > 0.8 && f.ratio <= 1);

  // Stock is held as neat material, so compare against neat grams needed.
  const shortages = scaled
    .map(({ line, grams: g }) => ({
      line,
      needed: (g * line.dilution) / 100,
    }))
    .filter((s) => s.needed > s.line.ingredient.stockG);

  async function persist(extra?: Record<string, string>) {
    setSaving(true);
    const fd = new FormData();
    fd.set("id", formula.id);
    fd.set("name", formula.name);
    fd.set("code", formula.code ?? "");
    fd.set("version", String(formula.version));
    fd.set("parentId", formula.parentId ?? "");
    fd.set("status", formula.status);
    fd.set("brief", formula.brief ?? "");
    fd.set("notes", formula.notes ?? "");
    fd.set("concentration", String(concentration));
    fd.set("components", JSON.stringify(components));
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    await saveFormula(fd);
    setDirty(false);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      {/* ---------------------------------------------------------- header */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-base font-semibold text-bright">{formula.name}</h1>
        <span className="num text-xs text-mute">v{formula.version}</span>
        {formula.code && <span className="num text-xs text-mute">{formula.code}</span>}
        <StatusTag status={formula.status} />
        <div className="ml-auto flex items-center gap-2">
          <select
            defaultValue={formula.status}
            onChange={(e) => persist({ status: e.target.value })}
            className="w-28"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {labelize(s)}
              </option>
            ))}
          </select>
          <form action={branchFormula}>
            <input type="hidden" name="id" value={formula.id} />
            <Button type="submit">Branch v{formula.version + 1}</Button>
          </form>
          <Button variant="primary" disabled={!dirty || saving} onClick={() => persist()}>
            {saving ? "Saving…" : dirty ? "Save formula" : "Saved"}
          </Button>
        </div>
      </div>

      {/* ----------------------------------------------------------- stats */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Lines" value={analysis.lines.length} sub={`${components.length} dosed`} />
        <Stat label="Total parts" value={n1(analysis.totalParts)} sub="solution basis" />
        <Stat
          label="Neat material"
          value={`${n1(
            analysis.totalParts > 0
              ? (analysis.totalNeatParts / analysis.totalParts) * 100
              : 0,
          )}%`}
          sub={`${n2(analysis.totalNeatParts)} parts odorous`}
        />
        <Stat
          label="Compound cost"
          value={money(analysis.costPerKgCompound, currency)}
          sub="per kg"
        />
        <Stat
          label="IFRA"
          value={breaches.length > 0 ? `${breaches.length} over` : nearLimit.length > 0 ? `${nearLimit.length} near` : "Clear"}
          tone={breaches.length > 0 ? "danger" : nearLimit.length > 0 ? "warn" : "ok"}
          sub={`at ${n1(concentration)}% in product`}
        />
        <Stat
          label="Stock"
          value={shortages.length > 0 ? `${shortages.length} short` : "Sufficient"}
          tone={shortages.length > 0 ? "warn" : "ok"}
          sub={`for ${n1(batchSize)} g batch`}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* ------------------------------------------------------ the sheet */}
        <div className="space-y-3">
          <Panel
            title="Formula sheet"
            right={
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-mute">Batch</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="w-20"
                />
                <span className="text-[10px] text-mute">g</span>
              </div>
            }
          >
            {components.length === 0 ? (
              <Empty>Nothing dosed yet. Add a material or an accord below.</Empty>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Component</Th>
                    <Th align="right">Parts</Th>
                    <Th align="right">Dil %</Th>
                    <Th align="right">% of cpd</Th>
                    <Th>Share</Th>
                    <Th align="right">Weigh</Th>
                    <Th align="right">Cost</Th>
                    <Th>Comment</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {components.map((c, idx) => {
                    const ing =
                      c.kind === "ingredient"
                        ? ingredients.find((i) => i.id === c.refId)
                        : undefined;
                    const pct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
                    // For an accord line, sum the scaled grams of its members.
                    const g =
                      scaled
                        .filter((s) =>
                          c.kind === "accord"
                            ? s.line.via[0] ===
                              accords.find((a) => a.id === c.refId)?.name
                            : s.line.ingredient.id === c.refId && s.line.via.length === 0,
                        )
                        .reduce((sum, s) => sum + s.grams, 0) || 0;
                    const cost =
                      analysis.lines
                        .filter((l) =>
                          c.kind === "accord"
                            ? l.via[0] === accords.find((a) => a.id === c.refId)?.name
                            : l.ingredient.id === c.refId && l.via.length === 0,
                        )
                        .reduce((sum, l) => sum + l.cost, 0) || 0;
                    return (
                      <Tr key={`${c.refId}-${idx}`}>
                        <Td>
                          <div className="flex items-center gap-1.5">
                            {c.kind === "accord" && (
                              <span className="rounded border border-gold-dim bg-gold/10 px-1 text-[9px] uppercase text-gold">
                                acc
                              </span>
                            )}
                            <span className="font-medium text-bright">{nameOf(c)}</span>
                            {ing && <NoteTag note={ing.note} />}
                          </div>
                          {ing && (
                            <div className="text-[10px] text-mute">
                              {labelize(ing.family)} · impact {ing.impact} · {ing.tenacity}h
                            </div>
                          )}
                        </Td>
                        <Td align="right">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={c.parts}
                            onChange={(e) =>
                              mutate((d) => {
                                d[idx] = { ...d[idx], parts: Number(e.target.value) };
                                return d;
                              })
                            }
                            className="num w-20 text-right"
                          />
                        </Td>
                        <Td align="right">
                          {c.kind === "ingredient" ? (
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              value={c.dilution ?? ing?.dilution ?? 100}
                              onChange={(e) =>
                                mutate((d) => {
                                  d[idx] = { ...d[idx], dilution: Number(e.target.value) };
                                  return d;
                                })
                              }
                              className="num w-16 text-right"
                            />
                          ) : (
                            <span className="text-mute">—</span>
                          )}
                        </Td>
                        <Td align="right" mono>{n2(pct)}</Td>
                        <Td className="w-24">
                          <Meter value={pct} max={100} tone="gold" />
                        </Td>
                        <Td align="right" mono className="text-gold">{grams(g)}</Td>
                        <Td align="right" mono className="text-dim">{money(cost, currency)}</Td>
                        <Td>
                          <input
                            value={c.comment ?? ""}
                            onChange={(e) =>
                              mutate((d) => {
                                d[idx] = { ...d[idx], comment: e.target.value };
                                return d;
                              })
                            }
                            className="w-32"
                            placeholder="—"
                          />
                        </Td>
                        <Td align="right">
                          <Button
                            variant="danger"
                            onClick={() => mutate((d) => d.filter((_, k) => k !== idx))}
                          >
                            ×
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                  <tr className="bg-ink-850 font-semibold">
                    <Td>Total</Td>
                    <Td align="right" mono>{n2(totalParts)}</Td>
                    <Td />
                    <Td align="right" mono>100.00</Td>
                    <Td />
                    <Td align="right" mono className="text-gold">{grams(batchSize)}</Td>
                    <Td align="right" mono>
                      {money((analysis.costPerKgCompound * batchSize) / 1000, currency)}
                    </Td>
                    <Td />
                    <Td />
                  </tr>
                </tbody>
              </TableWrap>
            )}

            <div className="flex flex-wrap items-end gap-2 border-t border-ink-700 px-3 py-2">
              <div className="min-w-[240px] flex-1">
                <label>Add component</label>
                <select value={picker} onChange={(e) => addRef(e.target.value)}>
                  <option value="">Select a material or accord…</option>
                  <optgroup label="Accords">
                    {accords.map((a) => (
                      <option key={a.id} value={`accord:${a.id}`}>
                        {a.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Materials">
                    {ingredients.map((i) => (
                      <option key={i.id} value={`ingredient:${i.id}`}>
                        {i.name} — {labelize(i.note)} · {labelize(i.family)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div className="w-32">
                <label>Concentration %</label>
                <input
                  type="number"
                  step="0.5"
                  value={concentration}
                  onChange={(e) => {
                    setConcentration(Number(e.target.value));
                    setDirty(true);
                  }}
                />
              </div>
            </div>
          </Panel>

          {/* ------------------------------------------- expanded materials */}
          {analysis.lines.some((l) => l.via.length > 0) && (
            <Panel title="Expanded material list — accords resolved">
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th>Via</Th>
                    <Th align="right">% of cpd</Th>
                    <Th align="right">Neat %</Th>
                    <Th align="right">Weigh</Th>
                    <Th align="right">Cost</Th>
                  </tr>
                </thead>
                <tbody>
                  {scaled.map(({ line, grams: g }, k) => (
                    <Tr key={`${line.ingredient.id}-${k}`}>
                      <Td>
                        <span className="font-medium text-bright">{line.ingredient.name}</span>{" "}
                        <NoteTag note={line.ingredient.note} />
                      </Td>
                      <Td className="text-[10px] text-mute">
                        {line.via.length > 0 ? line.via.join(" › ") : "direct"}
                      </Td>
                      <Td align="right" mono>{n2(line.pct)}</Td>
                      <Td align="right" mono className="text-dim">{n2(line.neatPct)}</Td>
                      <Td align="right" mono className="text-gold">{grams(g)}</Td>
                      <Td align="right" mono className="text-dim">{money(line.cost, currency)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </Panel>
          )}
        </div>

        {/* ------------------------------------------------------- analysis */}
        <div className="space-y-3">
          <Panel title="Structure">
            <div className="space-y-3 p-3">
              <div>
                <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wide text-mute">
                  <span>By mass</span>
                  <span className="num">
                    {n1(analysis.pyramid.top)} / {n1(analysis.pyramid.heart)} /{" "}
                    {n1(analysis.pyramid.base)}
                  </span>
                </div>
                <PyramidBar pyramid={analysis.pyramid} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wide text-mute">
                  <span>Impact weighted</span>
                  <span className="num">
                    {n1(analysis.perceivedPyramid.top)} / {n1(analysis.perceivedPyramid.heart)} /{" "}
                    {n1(analysis.perceivedPyramid.base)}
                  </span>
                </div>
                <PyramidBar pyramid={analysis.perceivedPyramid} />
                <p className="mt-1 text-[10px] text-mute">
                  Weighted by odour impact — usually closer to what the nose reads
                  than the mass split.
                </p>
              </div>
              <div className="flex gap-3 border-t border-ink-700 pt-2 text-[10px]">
                <span className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full bg-top" /> Top
                </span>
                <span className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full bg-heart" /> Heart
                </span>
                <span className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full bg-base" /> Base
                </span>
              </div>
            </div>
          </Panel>

          <Panel title="Odour families">
            {analysis.families.length === 0 ? (
              <Empty>No materials dosed.</Empty>
            ) : (
              <div className="space-y-1.5 p-3">
                {analysis.families.map((f) => (
                  <div key={f.family}>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-dim">{labelize(f.family)}</span>
                      <span className="num text-mute">{n1(f.pct)}%</span>
                    </div>
                    <Meter value={f.pct} max={100} tone="gold" />
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="IFRA — against finished product">
            {analysis.ifra.length === 0 ? (
              <Empty>No restricted materials in this formula.</Empty>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th align="right">In product</Th>
                    <Th align="right">Limit</Th>
                    <Th align="right">Use</Th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.ifra.map((f) => (
                    <Tr key={f.ingredientId}>
                      <Td className="text-bright">{f.name}</Td>
                      <Td align="right" mono>{n2(f.inProduct)}%</Td>
                      <Td align="right" mono className="text-mute">{n2(f.limit)}%</Td>
                      <Td
                        align="right"
                        mono
                        className={
                          f.ratio > 1 ? "text-danger" : f.ratio > 0.8 ? "text-warn" : "text-ok"
                        }
                      >
                        {n1(f.ratio * 100)}%
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Panel>

          {shortages.length > 0 && (
            <Panel title={`Stock shortfall for a ${n1(batchSize)} g batch`}>
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th align="right">Need</Th>
                    <Th align="right">Have</Th>
                  </tr>
                </thead>
                <tbody>
                  {shortages.map((s) => (
                    <Tr key={s.line.ingredient.id}>
                      <Td className="text-bright">{s.line.ingredient.name}</Td>
                      <Td align="right" mono className="text-warn">{grams(s.needed)}</Td>
                      <Td align="right" mono className="text-mute">
                        {grams(s.line.ingredient.stockG)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </Panel>
          )}

          {analysis.unresolved.length > 0 && (
            <Panel title="Unresolved references">
              <div className="p-3 text-[11px] text-danger">
                {analysis.unresolved.length} line(s) point at a material or accord that no
                longer exists. Remove them from the sheet.
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
