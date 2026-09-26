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
  alcoholPricePerKg,
}: {
  formulas: Formula[];
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerKg: number;
}) {
  const [plan, setPlan] = useState<Record<string, number>>({});
  const [includeLow, setIncludeLow] = useState(true);

  const needs = useMemo(() => {
    const acc = new Map<string, Need>();
    const touch = (ing: Ingredient) =>
      acc.get(ing.id) ??
      acc.set(ing.id, { ingredient: ing, required: 0, shortfall: 0, reasons: [] }).get(ing.id)!;

    // What the planned batches will draw down.
    for (const f of formulas) {
      const batchG = plan[f.id];
      if (!batchG || batchG <= 0) continue;
      const analysis = analyseFormula(f.components, ingredients, accords, {
        concentration: f.concentration,
        alcoholPricePerKg,
      });
      for (const { line, grams: g } of scaleToMass(analysis, batchG)) {
        const n = touch(line.ingredient);
        n.required += (g * line.dilution) / 100;
        if (!n.reasons.includes(f.name)) n.reasons.push(f.name);
      }
    }

    // Anything at or below its reorder threshold, plus anything on the
    // wishlist, which by definition has never been bought.
    if (includeLow) {
      for (const i of ingredients) {
        if (!i.owned) {
          const n = touch(i);
          if (!n.reasons.includes("wishlist")) n.reasons.push("wishlist");
          continue;
        }
        if (i.stockG > i.reorderG) continue;
        const n = touch(i);
        if (!n.reasons.includes("below reorder")) n.reasons.push("below reorder");
      }
    }

    for (const n of acc.values()) {
      // Buying back up to the reorder level avoids ordering the same thing
      // twice. A wishlist material with no threshold still needs a first
      // purchase, so fall back to its pack size or a nominal 10 g.
      const floor = n.ingredient.owned
        ? n.ingredient.reorderG
        : Math.max(n.ingredient.reorderG, n.ingredient.suppliers[0]?.packSizeG ?? 10);
      const target = Math.max(n.required, floor);
      n.shortfall = Math.max(0, target - n.ingredient.stockG);
    }

    return [...acc.values()].filter((n) => n.shortfall > 0);
  }, [plan, includeLow, formulas, accords, ingredients, alcoholPricePerKg]);

  /** Grouped by the offer that will actually be used to buy each material. */
  const bySupplier = useMemo(() => {
    const groups = new Map<
      string,
      { supplier: string; lines: (Need & { packs: number; buyG: number; cost: number })[] }
    >();
    for (const n of needs) {
      const offer =
        n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0];
      const key = offer?.name || "· no supplier recorded ·";
      const pack = offer?.packSizeG;
      // With a known pack size you cannot buy a fraction of one.
      const packs = pack && pack > 0 ? Math.ceil(n.shortfall / pack) : 0;
      const buyG = packs > 0 ? packs * pack! : n.shortfall;
      const price = offer?.pricePerKg ?? n.ingredient.pricePerKg;
      const g = groups.get(key) ?? { supplier: key, lines: [] };
      g.lines.push({ ...n, packs, buyG, cost: (buyG * price) / 1000 });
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

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ExportMenu rows={orderRows} columns={orderColumns} title="Purchase order" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Formulas planned" value={selected} />
        <Stat label="Materials to buy" value={needs.length} tone={needs.length ? "warn" : "ok"} />
        <Stat label="Suppliers" value={bySupplier.length} />
        <Stat label="Estimated cost" value={money(total)} sub="at recorded prices" />
      </div>

      <Panel
        title="Plan — how much compound of each formula"
        right={
          <label className="flex cursor-pointer items-center gap-1.5 normal-case tracking-normal">
            <input
              type="checkbox"
              checked={includeLow}
              onChange={(e) => setIncludeLow(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span className="text-[11px] text-dim">
              Also restock anything below reorder, and everything on the wishlist
            </span>
          </label>
        }
      >
        {formulas.length === 0 ? (
          <Empty>No formulas to plan from.</Empty>
        ) : (
          <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
            {formulas.map((f) => (
              <div key={f.id} className="flex items-center gap-2 rounded border border-ink-700 bg-ink-850 px-2 py-1.5">
                <Link
                  href={`/formulas/${f.id}`}
                  className="flex-1 truncate text-[11px] text-dim hover:text-gold"
                >
                  {f.name} <span className="num text-mute">v{f.version}</span>
                </Link>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={plan[f.id] ?? ""}
                  onChange={(e) =>
                    setPlan((p) => ({ ...p, [f.id]: Number(e.target.value) }))
                  }
                  className="num w-20 text-right"
                  placeholder="0"
                />
                <span className="text-[10px] text-mute">g</span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {bySupplier.length === 0 ? (
        <Panel title="Order">
          <Empty>
            Nothing to buy. Set a batch size against a formula, or tick the restock
            option above.
          </Empty>
        </Panel>
      ) : (
        bySupplier.map((g) => {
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
                    <Th align="right">Required</Th>
                    <Th align="right">In stock</Th>
                    <Th align="right">Short</Th>
                    <Th align="right">Packs</Th>
                    <Th align="right">Order</Th>
                    <Th align="right">Cost</Th>
                    <Th>Why</Th>
                  </tr>
                </thead>
                <tbody>
                  {g.lines.map((l) => (
                    <Tr key={l.ingredient.id}>
                      <Td>
                        <Link
                          href={`/ingredients?open=${l.ingredient.id}`}
                          className="font-medium text-bright hover:text-gold"
                        >
                          {l.ingredient.name}
                        </Link>
                      </Td>
                      <Td align="right" mono className="text-dim">
                        {l.required > 0 ? grams(l.required) : "—"}
                      </Td>
                      <Td align="right" mono className="text-dim">{grams(l.ingredient.stockG)}</Td>
                      <Td align="right" mono className="text-warn">{grams(l.shortfall)}</Td>
                      <Td align="right" mono className="text-mute">{l.packs || "—"}</Td>
                      <Td align="right" mono className="text-gold">{grams(l.buyG)}</Td>
                      <Td align="right" mono>{money(l.cost)}</Td>
                      <Td className="max-w-[240px] truncate text-[10px] text-mute">
                        {l.reasons.join(", ")}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </Panel>
          );
        })
      )}

      {bySupplier.length > 0 && (
        <Panel title="Copy as plain text">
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
