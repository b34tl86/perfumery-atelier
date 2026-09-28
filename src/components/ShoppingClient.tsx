"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import { Empty, Panel, Stat, TableWrap, Td, Th, Tr } from "./ui";
import { grams } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { money } from "@/lib/currency";
import { MaterialModal } from "./MaterialModal";

interface Need {
  ingredient: Ingredient;
  /** Neat grams required by the selected plan. */
  required: number;
  /** Neat grams short of stock. */
  shortfall: number;
  reasons: string[];
}

export function ShoppingClient({
  formulas,
  accords,
  ingredients,
  alcoholPricePerG,
}: {
  formulas: Formula[];
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
}) {
  const [plan, setPlan] = useState<Record<string, number>>({});
  const [includeLow, setIncludeLow] = useState(true);
  const [editingMaterial, setEditingMaterial] = useState<Ingredient | null>(null);
  const [selectedSuppliers, setSelectedSuppliers] = useState<Record<string, string>>({});

  const needs = useMemo(() => {
    const acc = new Map<string, Need>();
    const touch = (ing: Ingredient) =>
      acc.get(ing.id) ??
      acc.set(ing.id, { ingredient: ing, required: 0, shortfall: 0, reasons: [] }).get(ing.id)!;

    // Everything on the shopping list goes straight in.
    if (includeLow) {
      for (const i of ingredients) {
        if (!i.owned) {
          const n = touch(i);
          if (!n.reasons.includes("Wishlist")) n.reasons.push("Wishlist");
          continue;
        }
        if (i.stockG > i.reorderG) continue;
        const n = touch(i);
        if (!n.reasons.includes("Low stock")) n.reasons.push("Low stock");
      }
    }

    // Now stack all the planned compounding on top.
    for (const [id, mass] of Object.entries(plan)) {
      if (!mass) continue;
      const f = formulas.find((f) => f.id === id);
      if (!f) continue;
      const analysis = analyseFormula(f.components, ingredients, accords, {
        concentration: f.concentration,
        alcoholPricePerG,
      });
      for (const { line, grams: g } of scaleToMass(analysis, mass)) {
        const n = touch(line.ingredient);
        n.required += (g * line.dilution) / 100;
        if (!n.reasons.includes(f.name)) n.reasons.push(f.name);
      }
    }

    // Finally compute the gap. Some materials don't come in sizes smaller
    // than a kilo, so the required amount is rounded up to the nearest pack
    // in the supplier grouping. Here we just compute the raw grams missing.
    for (const n of acc.values()) {
      // If we are replacing an existing stock item, we want to buy at least
      // the reorder point. If it's a new item, we only want the amount for the
      // purchase, so fall back to its pack size or a nominal 10 g.
      const floor = n.ingredient.owned
        ? n.ingredient.reorderG
        : Math.max(n.ingredient.reorderG, n.ingredient.suppliers[0]?.packSizeG ?? 10);
      const target = Math.max(n.required, floor);
      n.shortfall = Math.max(0, target - n.ingredient.stockG);
    }

    return [...acc.values()].filter((n) => n.shortfall > 0);
  }, [plan, includeLow, formulas, accords, ingredients, alcoholPricePerG]);

  /** Grouped by the offer that will actually be used to buy each material. */
  const bySupplier = useMemo(() => {
    const groups = new Map<
      string,
      { supplier: string; lines: (Need & { packs: number; buyG: number; cost: number })[] }
    >();
    for (const n of needs) {
      const explicit = selectedSuppliers[n.ingredient.id];
      if (explicit === 'SKIP') continue;
      
      const offer = explicit 
        ? n.ingredient.suppliers.find((o) => o.name === explicit)
        : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
        
      const key = offer?.name || "· no supplier recorded ·";
      const pack = offer?.packSizeG;
      // With a known pack size you cannot buy a fraction of one.
      const packs = pack && pack > 0 ? Math.ceil(n.shortfall / pack) : 0;
      const buyG = packs > 0 ? packs * pack! : n.shortfall;
      const price = offer?.pricePerG ?? n.ingredient.pricePerG;
      const g = groups.get(key) ?? { supplier: key, lines: [] };
      g.lines.push({ ...n, packs, buyG, cost: buyG * price });
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => a.supplier.localeCompare(b.supplier));
  }, [needs]);

  const total = bySupplier.reduce(
    (s, g) => s + g.lines.reduce((t, l) => t + l.cost, 0),
    0,
  );
  const selected = Object.values(plan).filter((v) => v > 0).length;

  type OrderLine = (typeof bySupplier)[number]["lines"][number] & { supplier: string };
  const orderRows: OrderLine[] = bySupplier.flatMap((g) =>
    g.lines.map((l) => ({ ...l, supplier: g.supplier })),
  );
  const orderColumns: Column<OrderLine>[] = [
    { key: "supplier", header: "Supplier", value: (l) => l.supplier },
    { key: "material", header: "Material", value: (l) => l.ingredient.name },
    { key: "required", header: "Required (g)", value: (l) => amount(l.required), align: "right" },
    { key: "stock", header: "In stock (g)", value: (l) => amount(l.ingredient.stockG), align: "right" },
    { key: "short", header: "Short (g)", value: (l) => amount(l.shortfall), align: "right" },
    { key: "packs", header: "Packs", value: (l) => l.packs || "", align: "right" },
    { key: "order", header: "Order (g)", value: (l) => amount(l.buyG), align: "right" },
    { key: "cost", header: "Cost AED", value: (l) => amount(l.cost), align: "right" },
    { key: "why", header: "Reason", value: (l) => l.reasons.join("; ") },
  ];

  // For the dropdown
  const unselectedFormulas = formulas.filter(f => !(plan[f.id] > 0));
  const plannedFormulas = formulas.filter(f => plan[f.id] > 0);

  return (
    <div className="space-y-4">
      {editingMaterial && (
        <MaterialModal
          material={editingMaterial}
          library={ingredients}
          open={!!editingMaterial}
          onClose={() => setEditingMaterial(null)}
          defaultTab="purchasing"
          shoppingMode={true}
        />
      )}

      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-xl font-semibold text-bright tracking-tight">Shopping list</h1>
          <p className="text-xs text-mute mt-1">Plan batches and restock your lab inventory.</p>
        </div>
        <ExportMenu rows={orderRows} columns={orderColumns} title="Purchase order" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Formulas planned" value={selected} />
        <Stat label="Materials to buy" value={needs.length} tone={needs.length ? "warn" : "ok"} />
        <Stat label="Suppliers" value={bySupplier.length} />
        <Stat label="Estimated cost" value={money(total)} sub="at recorded prices" />
      </div>

      <Panel
        title="Plan batches"
        right={
          <label className="flex cursor-pointer items-center gap-1.5 normal-case tracking-normal">
            <input
              type="checkbox"
              checked={includeLow}
              onChange={(e) => setIncludeLow(e.target.checked)}
              className="h-3.5 w-3.5 accent-gold"
            />
            <span className="text-[11px] text-dim">
              Auto-include low stock and wishlist items
            </span>
          </label>
        }
      >
        <div className="p-3">
          {plannedFormulas.length === 0 ? (
            <Empty>No formulas added to plan yet.</Empty>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 mb-4">
              {plannedFormulas.map((f) => (
                <div key={f.id} className="flex items-center gap-2 rounded border border-ink-700 bg-ink-850 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <Link href={`/formulas/${f.id}`} className="truncate block text-[12px] font-medium text-bright hover:text-gold">
                      {f.name}
                    </Link>
                    <span className="text-[10px] text-mute">v{f.version}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={plan[f.id] ?? ""}
                      onChange={(e) => setPlan((p) => ({ ...p, [f.id]: Number(e.target.value) }))}
                      className="num w-16 text-right bg-ink-950 border border-ink-700 rounded px-1.5 py-1 text-[12px]"
                      placeholder="0"
                    />
                    <span className="text-[10px] text-mute">g</span>
                  </div>
                  <button 
                    onClick={() => setPlan(p => ({ ...p, [f.id]: 0 }))}
                    className="text-mute hover:text-danger ml-1 p-1"
                    title="Remove from plan"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-ink-800">
            <select 
              className="bg-ink-950 border border-ink-700 rounded px-3 py-1.5 text-[11px] text-dim w-64"
              onChange={(e) => {
                if (e.target.value) {
                  setPlan(p => ({ ...p, [e.target.value]: 100 }));
                  e.target.value = "";
                }
              }}
              defaultValue=""
            >
              <option value="" disabled>+ Add formula to plan...</option>
              {unselectedFormulas.map(f => (
                <option key={f.id} value={f.id}>{f.name} (v{f.version})</option>
              ))}
            </select>
          </div>
        </div>
      </Panel>

      {needs.length > 0 && (
        <Panel title="Unified Materials List">
          <TableWrap>
            <thead>
              <tr>
                <Th>Material</Th>
                <Th align="right">Shortfall (g)</Th>
                <Th>Buy From</Th>
                <Th>Reasons</Th>
              </tr>
            </thead>
            <tbody>
              {needs.sort((a,b) => b.shortfall - a.shortfall).map((n) => (
                <Tr key={n.ingredient.id}>
                  <Td>
                    <button
                      onClick={() => setEditingMaterial(n.ingredient)}
                      className="font-medium text-bright hover:text-gold text-left underline decoration-dotted underline-offset-2"
                      title="Edit purchasing details"
                    >
                      {n.ingredient.name}
                    </button>
                  </Td>
                  <Td align="right" mono className="text-warn">{grams(n.shortfall)}</Td>
                  <Td>
                    {n.ingredient.suppliers.length === 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-danger">No supplier</span>
                        <select
                          className="bg-transparent border border-ink-700 rounded px-1 py-0.5 text-[9px] text-dim w-16"
                          value={selectedSuppliers[n.ingredient.id] ?? ""}
                          onChange={(e) => setSelectedSuppliers(prev => ({ ...prev, [n.ingredient.id]: e.target.value }))}
                        >
                          <option value="" disabled>Action</option>
                          <option value="SKIP">Skip</option>
                        </select>
                      </div>
                    ) : (
                      <select 
                        className="bg-ink-950 border border-ink-700 rounded px-1.5 py-1 text-[10px] text-dim max-w-[140px]"
                        value={selectedSuppliers[n.ingredient.id] ?? (n.ingredient.suppliers.find(o => o.preferred)?.name ?? n.ingredient.suppliers[0].name)}
                        onChange={(e) => setSelectedSuppliers(prev => ({ ...prev, [n.ingredient.id]: e.target.value }))}
                      >
                        {n.ingredient.suppliers.map(s => (
                          <option key={s.name} value={s.name}>{s.name} ({money(s.pricePerG)}/g)</option>
                        ))}
                        <option value="SKIP">Skip (Do not order)</option>
                      </select>
                    )}
                  </Td>
                  <Td className="text-[10px] text-mute">{n.reasons.join(", ")}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        </Panel>
      )}

      {bySupplier.length > 0 && (
        <div className="pt-4 border-t border-ink-800 mt-6">
          <h2 className="text-sm font-medium text-dim uppercase tracking-widest mb-3 pl-1">Supplier Breakdown</h2>
          <div className="grid gap-3">
            {bySupplier.map((g) => {
              const subtotal = g.lines.reduce((s, l) => s + l.cost, 0);
              return (
                <Panel
                  key={g.supplier}
                  title={g.supplier}
                  right={<span className="num text-[11px] text-bright">{money(subtotal)}</span>}
                >
                  <TableWrap>
                    <thead>
                      <tr>
                        <Th>Material</Th>
                        <Th align="right">Order</Th>
                        <Th align="right">Cost</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.lines.map((l) => (
                        <Tr key={l.ingredient.id}>
                          <Td>
                            <button
                              onClick={() => setEditingMaterial(l.ingredient)}
                              className="font-medium text-bright hover:text-gold text-left"
                            >
                              {l.ingredient.name}
                            </button>
                          </Td>
                          <Td align="right" mono className="text-gold">
                            {grams(l.buyG)}
                            {l.packs ? <span className="text-mute block text-[9px] mt-0.5">{l.packs} pk</span> : null}
                          </Td>
                          <Td align="right" mono>{money(l.cost)}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </Panel>
              );
            })}
          </div>
        </div>
      )}

      {bySupplier.length > 0 && (
        <Panel title="Copy as plain text" className="mt-8">
          <pre className="overflow-x-auto p-3 text-[11px] leading-relaxed text-dim">
{bySupplier
  .map(
    (g) =>
      `${g.supplier}\n` +
      g.lines
        .map(
          (l) =>
            `  ${l.ingredient.name} — ${grams(l.buyG)}${
              l.packs ? ` (${l.packs} pack${l.packs > 1 ? "s" : ""})` : ""
            }`,
        )
        .join("\n"),
  )
  .join("\n\n")}
          </pre>
        </Panel>
      )}
    </div>
  );
}