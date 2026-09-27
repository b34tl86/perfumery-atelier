"use client";

import { useMemo, useState, useTransition } from "react";
import type { Ingredient } from "@/db/schema";
import { MaterialModal } from "./MaterialModal";
import { MaterialImport } from "./MaterialImport";
import { DilutionCalculator } from "./DilutionCalculator";
import { adjustStock } from "@/app/actions";
import { ExportMenu } from "./ExportMenu";
import { Button, Empty, Meter, NoteTag, Panel, Tag, TableWrap, Td, Th, Tr } from "./ui";
import { FAMILIES, NOTES, TYPES, grams, labelize, n1 } from "@/lib/format";
import { amount, money } from "@/lib/currency";
import type { Column } from "@/lib/export";

type SortKey =
  | "name"
  | "maker"
  | "family"
  | "note"
  | "pricePerG"
  | "stockG"
  | "impact"
  | "dilution";

/**
 * Defined at module scope, not inside the table: a component created during
 * render is a fresh type each pass, which would remount the filter inputs on
 * every keystroke.
 */
function SortTh({
  k,
  sort,
  desc,
  onSort,
  children,
  align = "left",
}: {
  k: SortKey;
  sort: SortKey;
  desc: boolean;
  onSort: (k: SortKey) => void;
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <Th align={align}>
      <button onClick={() => onSort(k)} className="uppercase hover:text-bright">
        {children}
        {sort === k && <span className="ml-1 text-gold">{desc ? "▼" : "▲"}</span>}
      </button>
    </Th>
  );
}

/**
 * Stock as it changes at the bench: a decant out, a delivery in. Routine
 * movements are a button, not a trip through the editor.
 *
 * The step is 5 g for a material held in grams and 1 g for anything scarce,
 * because ±5 on a 12 g bottle of absolute is not an adjustment, it is a typo
 * waiting to happen. The editor remains the place for an exact figure.
 */
function StockCell({ material }: { material: Ingredient }) {
  const [pending, startTransition] = useTransition();
  const step = material.stockG >= 50 ? 5 : 1;

  const move = (delta: number) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", material.id);
      fd.set("delta", String(delta));
      await adjustStock(fd);
    });

  const low = material.stockG <= material.reorderG;

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        disabled={pending || material.stockG <= 0}
        onClick={(e) => {
          e.stopPropagation();
          move(-step);
        }}
        aria-label={`Take ${step} g of ${material.name} off the shelf`}
        title={`−${step} g`}
        className="rounded border border-ink-600 bg-ink-800 px-1.5 leading-4 text-mute transition-colors hover:border-ink-500 hover:text-bright disabled:opacity-30"
      >
        −
      </button>
      <span className={`num w-16 text-right ${pending ? "opacity-50" : ""} ${low ? "text-warn" : ""}`}>
        {grams(material.stockG)}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={(e) => {
          e.stopPropagation();
          move(step);
        }}
        aria-label={`Put ${step} g of ${material.name} back on the shelf`}
        title={`+${step} g`}
        className="rounded border border-ink-600 bg-ink-800 px-1.5 leading-4 text-mute transition-colors hover:border-ink-500 hover:text-bright disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

export function IngredientsClient({
  ingredients,
  openId,
  startNew = false,
  startOwnership = "",
}: {
  ingredients: Ingredient[];
  /** Deep link from the dashboard: open this material's editor on arrival. */
  openId?: string;
  /** Deep link: ?new=1 opens a blank material form. */
  startNew?: boolean;
  /** Deep link: ?own=owned|wishlist preselects the ownership filter. */
  startOwnership?: string;
}) {
  const [q, setQ] = useState("");
  const [family, setFamily] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("");
  const [ownership, setOwnership] = useState(startOwnership);
  const [lowOnly, setLowOnly] = useState(false);
  /** Ticking is for exporting a subset, so the column only exists then. */
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [diluting, setDiluting] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [desc, setDesc] = useState(false);

  const [editing, setEditing] = useState<Ingredient | null>(
    () => ingredients.find((i) => i.id === openId) ?? null,
  );
  const [creating, setCreating] = useState(startNew);

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    const out = ingredients.filter((i) => {
      if (family && i.family !== family) return false;
      if (note && i.note !== note) return false;
      if (type && i.type !== type) return false;
      if (lowOnly && i.stockG > i.reorderG) return false;
      if (ownership === "owned" && !i.owned) return false;
      if (ownership === "wishlist" && i.owned) return false;
      if (!needle) return true;
      return (
        i.name.toLowerCase().includes(needle) ||
        (i.synonym ?? "").toLowerCase().includes(needle) ||
        (i.cas ?? "").toLowerCase().includes(needle) ||
        (i.supplier ?? "").toLowerCase().includes(needle) ||
        (i.maker ?? "").toLowerCase().includes(needle) ||
        (i.origin ?? "").toLowerCase().includes(needle) ||
        i.tags.some((t) => t.toLowerCase().includes(needle)) ||
        i.descriptors.some((d) => d.toLowerCase().includes(needle))
      );
    });
    out.sort((a, b) => {
      const va = a[sort];
      const vb = b[sort];
      if (typeof va === "number" && typeof vb === "number") {
        return desc ? vb - va : va - vb;
      }
      const sa = va == null ? "" : String(va);
      const sb = vb == null ? "" : String(vb);
      // Blanks sink to the bottom whichever way the column is sorted.
      if (sa === "" || sb === "") return sa === sb ? 0 : sa === "" ? 1 : -1;
      const cmp = sa.localeCompare(sb);
      return desc ? -cmp : cmp;
    });
    return out;
  }, [ingredients, q, family, note, type, lowOnly, ownership, sort, desc]);

  const toggleSort = (k: SortKey) => {
    if (k === sort) setDesc((d) => !d);
    else {
      setSort(k);
      setDesc(false);
    }
  };

  /** One spec, used by every export format. */
  const columns: Column<Ingredient>[] = [
    { key: "name", header: "Material", value: (i) => i.name },
    { key: "synonym", header: "Synonym", value: (i) => i.synonym ?? "" },
    { key: "cas", header: "CAS", value: (i) => i.cas ?? "" },
    { key: "maker", header: "Maker", value: (i) => i.maker ?? "" },
    { key: "type", header: "Type", value: (i) => labelize(i.type) },
    { key: "family", header: "Family", value: (i) => labelize(i.family) },
    { key: "note", header: "Note", value: (i) => labelize(i.note) },
    { key: "origin", header: "Origin", value: (i) => i.origin ?? "" },
    { key: "impact", header: "Impact", value: (i) => i.impact, align: "right" },
    { key: "tenacity", header: "Tenacity (h)", value: (i) => i.tenacity, align: "right" },
    { key: "dilution", header: "Dilution %", value: (i) => n1(i.dilution), align: "right" },
    { key: "ifra", header: "IFRA %", value: (i) => (i.ifraLimit == null ? "" : n1(i.ifraLimit)), align: "right" },
    { key: "price", header: "AED/g", value: (i) => amount(i.pricePerG, 3), align: "right" },
    { key: "stock", header: "Stock (g)", value: (i) => amount(i.stockG), align: "right" },
    { key: "reorder", header: "Reorder at (g)", value: (i) => amount(i.reorderG), align: "right" },
    { key: "status", header: "Status", value: (i) => (i.owned ? "Owned" : "Wishlist") },
    { key: "supplier", header: "Supplier", value: (i) => i.supplier ?? "" },
    { key: "descriptors", header: "Odour profile", value: (i) => i.descriptors.join("; ") },
    { key: "tags", header: "Tags", value: (i) => i.tags.join("; ") },
  ];

  /**
   * Only what is both ticked and currently shown. A material that a filter
   * has hidden cannot be exported by surprise.
   */
  const picked = selecting ? rows.filter((i) => selected.has(i.id)) : [];
  const allShown = rows.length > 0 && picked.length === rows.length;

  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAllShown = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShown) rows.forEach((i) => next.delete(i.id));
      else rows.forEach((i) => next.add(i.id));
      return next;
    });

  const lowCount = ingredients.filter((i) => i.stockG <= i.reorderG).length;
  const modalOpen = editing !== null || creating;

  return (
    <div className="space-y-3">
      <Panel
        title={`Materials — ${rows.length} of ${ingredients.length}`}
        right={
          <div className="flex items-center gap-2">
            {selecting && (
              <span className="flex items-center gap-1.5 text-[10px] text-mute">
                <span className="num text-gold">{picked.length}</span> selected
              </span>
            )}
            <Button
              onClick={() => {
                // Leaving selection mode drops the ticks with it: a hidden
                // selection would make the next export a surprise.
                setSelecting((v) => !v);
                setSelected(new Set());
              }}
            >
              {selecting ? "Done selecting" : "Select"}
            </Button>
            <Button onClick={() => setImporting(true)}>Import</Button>
            <Button onClick={() => setDiluting(true)}>Dilute</Button>
            <ExportMenu
              rows={picked.length > 0 ? picked : rows}
              columns={columns}
              title={picked.length > 0 ? "Materials (selection)" : "Materials"}
              label={picked.length > 0 ? "Export selected" : "Export"}
            />
            <Button
              variant="primary"
              onClick={() => {
                setCreating(true);
                setEditing(null);
              }}
            >
              + New material
            </Button>
          </div>
        }
      >
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <label>Search</label>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="name, CAS, supplier, origin, tag, descriptor…"
            />
          </div>
          <div className="w-32">
            <label>Family</label>
            <select value={family} onChange={(e) => setFamily(e.target.value)}>
              <option value="">All</option>
              {FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {labelize(f)}
                </option>
              ))}
            </select>
          </div>
          <div className="w-28">
            <label>Note</label>
            <select value={note} onChange={(e) => setNote(e.target.value)}>
              <option value="">All</option>
              {NOTES.map((nt) => (
                <option key={nt} value={nt}>
                  {labelize(nt)}
                </option>
              ))}
            </select>
          </div>
          <div className="w-32">
            <label>Ownership</label>
            <select value={ownership} onChange={(e) => setOwnership(e.target.value)}>
              <option value="">All</option>
              <option value="owned">Owned</option>
              <option value="wishlist">Wishlist</option>
            </select>
          </div>
          <div className="w-36">
            <label>Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {labelize(t)}
                </option>
              ))}
            </select>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 pb-1.5 normal-case tracking-normal">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(e) => setLowOnly(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span className="text-[11px] text-dim">
              Low stock{lowCount > 0 && <span className="ml-1 text-warn">({lowCount})</span>}
            </span>
          </label>
        </div>

        {rows.length === 0 ? (
          <Empty>No materials match. Adjust the filters, or add one.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                <Th align="center" className="w-8">
                  <input
                    type="checkbox"
                    checked={allShown}
                    ref={(el) => {
                      if (el) el.indeterminate = picked.length > 0 && !allShown;
                    }}
                    onChange={toggleAllShown}
                    disabled={rows.length === 0}
                    aria-label={allShown ? "Clear selection" : "Select every material shown"}
                    title={allShown ? "Clear selection" : "Select every material shown"}
                    className="h-3.5 w-3.5 align-middle"
                  />
                </Th>
                )}
                <SortTh k="name" sort={sort} desc={desc} onSort={toggleSort}>Material</SortTh>
                <SortTh k="family" sort={sort} desc={desc} onSort={toggleSort}>Family</SortTh>
                <SortTh k="note" sort={sort} desc={desc} onSort={toggleSort}>Note</SortTh>
                <SortTh k="impact" sort={sort} desc={desc} onSort={toggleSort} align="right">Impact</SortTh>
                <SortTh k="dilution" sort={sort} desc={desc} onSort={toggleSort} align="right">Dil %</SortTh>
                <Th align="right">IFRA %</Th>
                <SortTh k="pricePerG" sort={sort} desc={desc} onSort={toggleSort} align="right">AED/g</SortTh>
                <SortTh k="stockG" sort={sort} desc={desc} onSort={toggleSort} align="right">Stock</SortTh>
                <Th>Level</Th>
                <SortTh k="maker" sort={sort} desc={desc} onSort={toggleSort}>Maker</SortTh>
                <Th>Supplier</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const low = i.stockG <= i.reorderG;
                return (
                  <Tr
                    key={i.id}
                    title={`Open ${i.name}`}
                    onClick={() => {
                      setEditing(i);
                      setCreating(false);
                    }}
                  >
                    {/* Ticking a material must not also open it. */}
                    {selecting && (
                    <Td align="center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(i.id)}
                        onChange={() => toggleOne(i.id)}
                        aria-label={`Select ${i.name}`}
                        className="h-3.5 w-3.5 align-middle"
                      />
                    </Td>
                    )}
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <span className={`font-medium ${i.owned ? "text-bright" : "text-mute"}`}>
                          {i.name}
                        </span>
                        {!i.owned && (
                          <span className="rounded border border-ink-600 bg-ink-800 px-1 text-[9px] uppercase tracking-wide text-mute">
                            wishlist
                          </span>
                        )}
                      </div>
                      {(i.synonym || i.cas) && (
                        <div className="text-[10px] text-mute">
                          {[
                            i.synonym,
                            i.cas ? <span key="cas" className="num">CAS {i.cas}</span> : null,
                          ]
                            .filter(Boolean)
                            .map((part, idx) => (
                              <span key={idx}>
                                {idx > 0 && " · "}
                                {part}
                              </span>
                            ))}
                        </div>
                      )}
                      {i.descriptors.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {i.descriptors.slice(0, 4).map((d) => (
                            <Tag key={d}>{d}</Tag>
                          ))}
                        </div>
                      )}
                    </Td>
                    <Td className="text-dim">{labelize(i.family)}</Td>
                    <Td>
                      <NoteTag note={i.note} />
                    </Td>
                    <Td align="right" mono>{i.impact}</Td>
                    <Td align="right" mono>{n1(i.dilution)}</Td>
                    <Td align="right" mono className={i.ifraLimit == null ? "text-mute" : "text-warn"}>
                      {i.ifraLimit == null ? "—" : n1(i.ifraLimit)}
                    </Td>
                    <Td align="right" mono>{amount(i.pricePerG, 3)}</Td>
                    {/* The buttons swallow their clicks; the cell still opens the row. */}
                    <Td align="right" onClick={(e) => e.stopPropagation()}>
                      <StockCell material={i} />
                    </Td>
                    <Td className="w-24">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 3, i.stockG, 1)}
                        tone={low ? "warn" : "ok"}
                      />
                    </Td>
                    <Td className={i.maker ? "text-dim" : "text-mute"}>{i.maker ?? "—"}</Td>
                    <Td className="text-dim">
                      {i.supplier ?? "—"}
                      {i.suppliers.length > 1 && (
                        <span className="num ml-1 text-[10px] text-mute">
                          +{i.suppliers.length - 1}
                        </span>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 px-3 py-1.5 text-[10px] text-mute">
          <span>
            Inventory value{" "}
            <span className="num text-dim">
              {money(rows.reduce((s, i) => s + i.stockG * i.pricePerG, 0))}
            </span>{" "}
            across the {rows.length} shown
          </span>
          <span>All figures in AED.</span>
        </div>
      </Panel>

      <DilutionCalculator
        library={ingredients}
        open={diluting}
        onClose={() => setDiluting(false)}
      />

      <MaterialImport
        library={ingredients}
        open={importing}
        onClose={() => setImporting(false)}
      />

      <MaterialModal
        key={editing?.id ?? "new"}
        material={editing}
        library={ingredients}
        open={modalOpen}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
      />
    </div>
  );
}
