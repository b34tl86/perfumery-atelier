"use client";

import { useMemo, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { deleteIngredient, saveIngredient } from "@/app/actions";
import {
  Button,
  Empty,
  Meter,
  NoteTag,
  Panel,
  Tag,
  Td,
  Th,
  TableWrap,
  Tr,
} from "./ui";
import { FAMILIES, NOTES, TYPES, grams, labelize, money, n1 } from "@/lib/format";

type SortKey = "name" | "family" | "note" | "pricePerKg" | "stockG" | "impact" | "dilution";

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

export function IngredientsClient({
  ingredients,
  currency,
  openId,
}: {
  ingredients: Ingredient[];
  currency: string;
  /** Deep link from the dashboard: open this material's editor on arrival. */
  openId?: string;
}) {
  const [q, setQ] = useState("");
  const [family, setFamily] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [desc, setDesc] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(
    () => ingredients.find((i) => i.id === openId) ?? null,
  );
  const [creating, setCreating] = useState(false);

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    const out = ingredients.filter((i) => {
      if (family && i.family !== family) return false;
      if (note && i.note !== note) return false;
      if (type && i.type !== type) return false;
      if (lowOnly && i.stockG > i.reorderG) return false;
      if (!needle) return true;
      return (
        i.name.toLowerCase().includes(needle) ||
        (i.synonym ?? "").toLowerCase().includes(needle) ||
        (i.cas ?? "").toLowerCase().includes(needle) ||
        (i.supplier ?? "").toLowerCase().includes(needle) ||
        i.descriptors.some((d) => d.toLowerCase().includes(needle))
      );
    });
    out.sort((a, b) => {
      const va = a[sort];
      const vb = b[sort];
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb));
      return desc ? -cmp : cmp;
    });
    return out;
  }, [ingredients, q, family, note, type, lowOnly, sort, desc]);

  const toggleSort = (k: SortKey) => {
    if (k === sort) setDesc((d) => !d);
    else {
      setSort(k);
      setDesc(false);
    }
  };

  const lowCount = ingredients.filter((i) => i.stockG <= i.reorderG).length;

  return (
    <div className="space-y-3">
      <Panel
        title={`Materials — ${rows.length} of ${ingredients.length}`}
        right={
          <Button
            variant="primary"
            onClick={() => {
              setCreating(true);
              setEditing(null);
            }}
          >
            + New material
          </Button>
        }
      >
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <label>Search</label>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="name, CAS, supplier, descriptor…"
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
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="name">Material</SortTh>
                <Th>Type</Th>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="family">Family</SortTh>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="note">Note</SortTh>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="impact" align="right">Impact</SortTh>
                <Th align="right">Tenacity</Th>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="dilution" align="right">Dil %</SortTh>
                <Th align="right">IFRA %</Th>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="pricePerKg" align="right">{currency}/kg</SortTh>
                <SortTh sort={sort} desc={desc} onSort={toggleSort} k="stockG" align="right">Stock</SortTh>
                <Th>Level</Th>
                <Th>Supplier</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const low = i.stockG <= i.reorderG;
                return (
                  <Tr key={i.id}>
                    <Td>
                      <div className="font-medium text-bright">{i.name}</div>
                      {(i.synonym || i.cas) && (
                        <div className="text-[10px] text-mute">
                          {i.synonym}
                          {i.synonym && i.cas ? " · " : ""}
                          {i.cas && <span className="num">CAS {i.cas}</span>}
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
                    <Td className="text-dim">{labelize(i.type)}</Td>
                    <Td className="text-dim">{labelize(i.family)}</Td>
                    <Td>
                      <NoteTag note={i.note} />
                    </Td>
                    <Td align="right" mono>{i.impact}</Td>
                    <Td align="right" mono className="text-dim">{i.tenacity}h</Td>
                    <Td align="right" mono>{n1(i.dilution)}</Td>
                    <Td align="right" mono className={i.ifraLimit == null ? "text-mute" : "text-warn"}>
                      {i.ifraLimit == null ? "—" : n1(i.ifraLimit)}
                    </Td>
                    <Td align="right" mono>{money(i.pricePerKg, currency)}</Td>
                    <Td align="right" mono className={low ? "text-warn" : ""}>
                      {grams(i.stockG)}
                    </Td>
                    <Td className="w-24">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 3, i.stockG, 1)}
                        tone={low ? "warn" : "ok"}
                      />
                    </Td>
                    <Td className="text-dim">{i.supplier ?? "—"}</Td>
                    <Td align="right">
                      <Button
                        onClick={() => {
                          setEditing(i);
                          setCreating(false);
                        }}
                      >
                        Edit
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      {(editing || creating) && (
        <IngredientForm
          key={editing?.id ?? "new"}
          ingredient={editing}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function IngredientForm({
  ingredient,
  onClose,
}: {
  ingredient: Ingredient | null;
  onClose: () => void;
}) {
  const i = ingredient;
  return (
    <Panel title={i ? `Edit — ${i.name}` : "New material"}>
      <form
        action={async (fd) => {
          await saveIngredient(fd);
          onClose();
        }}
        className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 lg:grid-cols-6"
      >
        <input type="hidden" name="id" defaultValue={i?.id ?? ""} />
        <div className="col-span-2">
          <label>Name</label>
          <input name="name" defaultValue={i?.name ?? ""} required autoFocus />
        </div>
        <div className="col-span-2">
          <label>Synonym / trade name</label>
          <input name="synonym" defaultValue={i?.synonym ?? ""} />
        </div>
        <div>
          <label>CAS</label>
          <input name="cas" defaultValue={i?.cas ?? ""} />
        </div>
        <div>
          <label>Supplier</label>
          <input name="supplier" defaultValue={i?.supplier ?? ""} />
        </div>
        <div>
          <label>Type</label>
          <select name="type" defaultValue={i?.type ?? "aroma-chemical"}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {labelize(t)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Family</label>
          <select name="family" defaultValue={i?.family ?? "woody"}>
            {FAMILIES.map((f) => (
              <option key={f} value={f}>
                {labelize(f)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Note</label>
          <select name="note" defaultValue={i?.note ?? "heart"}>
            {NOTES.map((nt) => (
              <option key={nt} value={nt}>
                {labelize(nt)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Impact 1–10</label>
          <input type="number" name="impact" min={1} max={10} defaultValue={i?.impact ?? 5} />
        </div>
        <div>
          <label>Tenacity (h)</label>
          <input type="number" step="0.5" name="tenacity" defaultValue={i?.tenacity ?? 24} />
        </div>
        <div>
          <label>Dilution %</label>
          <input type="number" step="0.1" name="dilution" defaultValue={i?.dilution ?? 10} />
        </div>
        <div>
          <label>Solvent</label>
          <input name="solvent" defaultValue={i?.solvent ?? ""} placeholder="DPG, ethanol…" />
        </div>
        <div>
          <label>IFRA limit %</label>
          <input
            type="number"
            step="0.001"
            name="ifraLimit"
            defaultValue={i?.ifraLimit ?? ""}
            placeholder="blank = none"
          />
        </div>
        <div>
          <label>Price / kg</label>
          <input type="number" step="0.01" name="pricePerKg" defaultValue={i?.pricePerKg ?? 0} />
        </div>
        <div>
          <label>Stock (g)</label>
          <input type="number" step="0.01" name="stockG" defaultValue={i?.stockG ?? 0} />
        </div>
        <div>
          <label>Reorder at (g)</label>
          <input type="number" step="0.01" name="reorderG" defaultValue={i?.reorderG ?? 0} />
        </div>
        <div className="col-span-2 sm:col-span-4 lg:col-span-3">
          <label>Descriptors (comma separated)</label>
          <input
            name="descriptors"
            defaultValue={i?.descriptors.join(", ") ?? ""}
            placeholder="dry, powdery, iris"
          />
        </div>
        <div className="col-span-2 sm:col-span-4 lg:col-span-3">
          <label>Notes</label>
          <input name="notes" defaultValue={i?.notes ?? ""} />
        </div>
        <div className="col-span-2 flex items-center gap-2 sm:col-span-4 lg:col-span-6">
          <Button type="submit" variant="primary">
            {i ? "Save changes" : "Create material"}
          </Button>
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          {i && (
            <span className="ml-auto">
              <Button
                type="submit"
                variant="danger"
                formAction={async (fd: FormData) => {
                  await deleteIngredient(fd);
                  onClose();
                }}
                formNoValidate
              >
                Delete
              </Button>
            </span>
          )}
        </div>
      </form>
    </Panel>
  );
}
