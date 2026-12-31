"use client";

import { useEffect, useRef, useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteAccord, saveAccord, bulkDelete, bulkConvertAccordsToFormulas, restoreItems } from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  SelectionCheck,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
  NumberInput,
} from "./ui";
import { labelize, n1, n2 } from "@/lib/format";
import { familyNames } from "@/lib/materialLists";
import { costMoney, shownCode } from "@/lib/currency";
import { unpricedCount } from "@/lib/formulaHealth";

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
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ ids: string[]; message: string; expiresAt: number; count: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => () => {
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
  }, []);

  const toggleSelectAll = () => {
    const allSelected = selected.size === accords.length && accords.length > 0;
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(accords.map((a) => a.id)));
    }
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const handleBulkConvert = async () => {
    if (selected.size === 0) return;
    await bulkConvertAccordsToFormulas(Array.from(selected));
    setSelected(new Set());
    setSelecting(false);
  };

  const handleBulkDelete = () => {
    if (selected.size === 0) return;
    setDeleteIds(Array.from(selected));
  };

  const handleConfirmDelete = async () => {
    if (!deleteIds || deleteIds.length === 0) return;
    const ids = [...deleteIds];
    setIsDeleting(true);
    try {
      await bulkDelete("accords", ids);
      setUndoToast({
        ids,
        count: ids.length,
        expiresAt: Date.now() + 10000,
        message: `Deleted ${ids.length} accord${ids.length === 1 ? "" : "s"}`,
      });
      setUndoNow(Date.now());
      setSelected((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (selected.size <= ids.length) {
        setSelecting(false);
      }
      setDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await restoreItems("accords", undoToast.ids);
    setUndoToast(null);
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
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 11 12 14 22 4"></polyline>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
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
          <TableWrap columns="accords">
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-8 shrink-0" align="center">
                    <SelectionCheck
                      checked={selected.size === accords.length && accords.length > 0}
                      indeterminate={selected.size > 0 && selected.size < accords.length}
                      onChange={toggleSelectAll}
                      ariaLabel={selected.size === accords.length ? "Clear selection" : "Select all accords"}
                    />
                  </Th>
                )}
                <Th>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (selecting) setSelected(new Set());
                        setSelecting(!selecting);
                      }}
                      disabled={accords.length === 0}
                      title={selecting ? "Done selecting" : "Select rows"}
                      className={`flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-50 ${
                        selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                      </svg>
                    </button>
                    Accord
                  </div>
                </Th>
                <Th>Family</Th>
                <Th align="right">Materials</Th>
                <Th>Structure</Th>
                <Th align="right">{shownCode()}/g</Th>
                <Th>Composition</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {accords.map((a, index) => {
                const an = analyseFormula(a.components, ingredients, accords, {
                  concentration: 100,
                  alcoholPricePerG,
                });
                return (
                  <Tr key={a.id} className={selecting ? "select-none" : ""}>
                    {selecting && (
                      <Td align="center" className="w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <SelectionCheck
                          checked={selected.has(a.id)}
                          delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                          onChange={() => {
                            const next = new Set(selected);
                            if (next.has(a.id)) next.delete(a.id);
                            else next.add(a.id);
                            setSelected(next);
                          }}
                          ariaLabel={`Select ${a.name}`}
                        />
                      </Td>
                    )}
                    <Td className="font-medium text-bright">{a.name}</Td>
                    <Td className="text-dim">{labelize(a.family)}</Td>
                    <Td align="right" mono>{an.lines.length}</Td>
                    <Td className="w-32">
                      <PyramidBar pyramid={an.pyramid} height={6} />
                    </Td>
                    <Td align="right" mono>{costMoney(an.costPerGCompound, an.unpriced, { decimals: 3 })}</Td>
                    <Td className="max-w-[420px] whitespace-normal text-[11px] text-mute">
                      {an.lines
                        .slice(0, 6)
                        .map((l) => `${l.ingredient.name} ${n1(l.pct)}%`)
                        .join(" · ")}
                      {an.lines.length > 6 && ` +${an.lines.length - 6}`}
                    </Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          onClick={() => {
                            setEditing(a);
                            setCreating(false);
                          }}
                        >
                          Edit
                        </Button>
                        <button
                          type="button"
                          onClick={() => setDeleteIds([a.id])}
                          className="flex items-center justify-center w-6 h-6 rounded border border-ink-700 bg-ink-900 text-mute hover:text-danger hover:border-danger/40 transition-colors"
                          title={`Delete ${a.name}`}
                          aria-label={`Delete ${a.name}`}
                        >
                          ×
                        </button>
                      </div>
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
          onDelete={() => {
            const id = editing?.id;
            setEditing(null);
            if (id) setDeleteIds([id]);
          }}
        />
      )}

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={Boolean(deleteIds && deleteIds.length > 0)}
        count={deleteIds?.length ?? 0}
        itemName="accord"
        onCancel={() => setDeleteIds(null)}
        onConfirm={handleConfirmDelete}
        loading={isDeleting}
      />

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
  onDelete,
}: {
  accord: Accord | null;
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  onClose: () => void;
  onDelete?: () => void;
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
              {familyNames().map((f) => (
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
                      <NumberInput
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
                      {costMoney(line?.cost ?? 0, line ? unpricedCount([line]) : 0)}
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
                <Td align="right" mono>{costMoney(analysis.totalCost, analysis.unpriced)}</Td>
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
          {accord && onDelete && (
            <Button type="button" variant="danger" onClick={onDelete}>
              Delete
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
