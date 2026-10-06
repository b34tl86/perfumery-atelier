"use client";

import { useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteAccord, saveAccord, bulkDelete, bulkConvertAccordsToFormulas } from "@/app/actions";
import {
  Button,
  Empty,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  TableWrap,
  Td,
  Th,
  Tr,
} from "./ui";
import { FAMILIES, labelize, n1, n2 } from "@/lib/format";
import { SYMBOL, money } from "@/lib/currency";

export function AccordsClient({
  accords,
  ingredients,
  alcoholPricePerG,
  openId,
  startNew = false,
}: {
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  /** Deep link from the dashboard: open this accord's editor on arrival. */
  openId?: string;
  /** Deep link: ?new=1 opens a blank accord editor. */
  startNew?: boolean;
}) {
  const [editing, setEditing] = useState<Accord | null>(
    () => accords.find((a) => a.id === openId) ?? null,
  );
  const [creating, setCreating] = useState(startNew);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const handleBulkConvert = async () => {
    if (selected.size === 0) return;
    await bulkConvertAccordsToFormulas(Array.from(selected));
    setSelected(new Set());
    setSelecting(false);
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    if (confirm(`Delete ${selected.size} accords?`)) {
      await bulkDelete("accords", Array.from(selected));
      setSelected(new Set());
      setSelecting(false);
    }
  };

  return (
    <div className="space-y-3">
      <Panel
        title={`Accords — ${accords.length}`}
        right={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (selecting) setSelected(new Set());
                setSelecting(!selecting);
              }}
              title={selecting ? "Done selecting" : "Select rows"}
              className={`p-1.5 rounded transition-colors ${
                selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </button>
            <Button
              variant="primary"
              onClick={() => {
                setCreating(true);
                setEditing(null);
              }}
            >
              + New accord
            </Button>
          </div>
        }
      >
        {accords.length === 0 ? (
          <Empty>
            No accords yet. An accord is a reusable sub-blend you can dose into a
            formula as a single line.
          </Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-10" align="center">
                    <input
                      type="checkbox"
                      checked={selected.size === accords.length && accords.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelected(new Set(accords.map((a) => a.id)));
                        else setSelected(new Set());
                      }}
                      className="accent-jade"
                    />
                  </Th>
                )}
                <Th>Accord</Th>
                <Th>Family</Th>
                <Th align="right">Materials</Th>
                <Th>Structure</Th>
                <Th align="right">{SYMBOL}/g</Th>
                <Th>Composition</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {accords.map((a) => {
                const an = analyseFormula(a.components, ingredients, accords, {
                  concentration: 100,
                  alcoholPricePerG,
                });
                return (
                  <Tr key={a.id}>
                    {selecting && (
                      <Td align="center">
                        <input
                          type="checkbox"
                          checked={selected.has(a.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(a.id);
                            else next.delete(a.id);
                            setSelected(next);
                          }}
                          className="accent-jade"
                        />
                      </Td>
                    )}
                    <Td className="font-medium text-bright">{a.name}</Td>
                    <Td className="text-dim">{labelize(a.family)}</Td>
                    <Td align="right" mono>{an.lines.length}</Td>
                    <Td className="w-32">
                      <PyramidBar pyramid={an.pyramid} height={6} />
                    </Td>
                    <Td align="right" mono>{money(an.costPerGCompound, { decimals: 3 })}</Td>
                    <Td className="max-w-[420px] whitespace-normal text-[11px] text-mute">
                      {an.lines
                        .slice(0, 6)
                        .map((l) => `${l.ingredient.name} ${n1(l.pct)}%`)
                        .join(" · ")}
                      {an.lines.length > 6 && ` +${an.lines.length - 6}`}
                    </Td>
                    <Td align="right">
                      <Button
                        onClick={() => {
                          setEditing(a);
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
        <AccordEditor
          key={editing?.id ?? "new"}
          accord={editing}
          accords={accords}
          ingredients={ingredients}
          alcoholPricePerG={alcoholPricePerG}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
        />
      )}

      {selecting && selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50">
          <span className="text-sm font-medium text-bright">{selected.size} selected</span>
          <div className="flex gap-2">
            <Button variant="default" onClick={handleBulkConvert}>Convert to Formula</Button>
            <Button variant="danger" onClick={handleBulkDelete}>Delete</Button>
            <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AccordEditor({
  accord,
  accords,
  ingredients,
  alcoholPricePerG,
  onClose,
}: {
  accord: Accord | null;
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  onClose: () => void;
}) {
  const [components, setComponents] = useState<Component[]>(accord?.components ?? []);
  const [picker, setPicker] = useState("");

  const analysis = analyseFormula(components, ingredients, accords, {
    concentration: 100,
    alcoholPricePerG,
  });
  const totalParts = components.reduce((s, c) => s + (c.parts || 0), 0);

  return (
    <Panel title={accord ? `Edit accord — ${accord.name}` : "New accord"}>
      <form
        action={async (fd) => {
          fd.set("components", JSON.stringify(components));
          await saveAccord(fd);
          onClose();
        }}
      >
        <input type="hidden" name="id" defaultValue={accord?.id ?? ""} />
        <div className="grid grid-cols-2 gap-2.5 border-b border-ink-700 p-3 sm:grid-cols-4">
          <div>
            <label>Name</label>
            <input name="name" defaultValue={accord?.name ?? ""} required autoFocus />
          </div>
          <div>
            <label>Family</label>
            <select name="family" defaultValue={accord?.family ?? "woody"}>
              {FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {labelize(f)}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label>Notes</label>
            <input name="notes" defaultValue={accord?.notes ?? ""} />
          </div>
        </div>

        {components.length === 0 ? (
          <Empty>Add the materials that make up this accord.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Material</Th>
                <Th align="right">Parts</Th>
                <Th align="right">%</Th>
                <Th>Share</Th>
                <Th align="right">Cost</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {components.map((c, idx) => {
                const ing = ingredients.find((i) => i.id === c.refId);
                const pct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
                const line = analysis.lines.find((l) => l.ingredient.id === c.refId);
                return (
                  <Tr key={`${c.refId}-${idx}`}>
                    <Td>
                      <span className="font-medium text-bright">
                        {ing?.name ?? "· missing ·"}
                      </span>{" "}
                      {ing && <NoteTag note={ing.note} />}
                    </Td>
                    <Td align="right">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={c.parts}
                        onChange={(e) =>
                          setComponents((d) => {
                            const next = [...d];
                            next[idx] = { ...next[idx], parts: Number(e.target.value) };
                            return next;
                          })
                        }
                        className="num w-20 text-right"
                      />
                    </Td>
                    <Td align="right" mono>{n2(pct)}</Td>
                    <Td className="w-28">
                      <Meter value={pct} max={100} tone="jade" />
                    </Td>
                    <Td align="right" mono className="text-dim">
                      {money(line?.cost ?? 0)}
                    </Td>
                    <Td align="right">
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => setComponents((d) => d.filter((_, k) => k !== idx))}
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
                <Td align="right" mono>100.00</Td>
                <Td />
                <Td align="right" mono>{money(analysis.totalCost)}</Td>
                <Td />
              </tr>
            </tbody>
          </TableWrap>
        )}

        <div className="flex flex-wrap items-end gap-2 border-t border-ink-700 p-3">
          <div className="min-w-[240px] flex-1">
            <label>Add material</label>
            <select
              value={picker}
              onChange={(e) => {
                if (!e.target.value) return;
                setComponents((d) => [
                  ...d,
                  { kind: "ingredient", refId: e.target.value, parts: 1 },
                ]);
                setPicker("");
              }}
            >
              <option value="">Select a material…</option>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} — {labelize(i.note)} · {labelize(i.family)}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="primary">
            {accord ? "Save accord" : "Create accord"}
          </Button>
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          {accord && (
            <Button type="submit" variant="danger" formAction={deleteAccord} formNoValidate>
              Delete
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
