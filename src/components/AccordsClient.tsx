"use client";

import { useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteAccord, saveAccord } from "@/app/actions";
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
import { FAMILIES, labelize, money, n1, n2 } from "@/lib/format";

export function AccordsClient({
  accords,
  ingredients,
  currency,
  alcoholPricePerKg,
  openId,
  startNew = false,
}: {
  accords: Accord[];
  ingredients: Ingredient[];
  currency: string;
  alcoholPricePerKg: number;
  /** Deep link from the dashboard: open this accord's editor on arrival. */
  openId?: string;
  /** Deep link: ?new=1 opens a blank accord editor. */
  startNew?: boolean;
}) {
  const [editing, setEditing] = useState<Accord | null>(
    () => accords.find((a) => a.id === openId) ?? null,
  );
  const [creating, setCreating] = useState(startNew);

  return (
    <div className="space-y-3">
      <Panel
        title={`Accords — ${accords.length}`}
        right={
          <Button
            variant="primary"
            onClick={() => {
              setCreating(true);
              setEditing(null);
            }}
          >
            + New accord
          </Button>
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
                <Th>Accord</Th>
                <Th>Family</Th>
                <Th align="right">Materials</Th>
                <Th>Structure</Th>
                <Th align="right">{currency}/kg</Th>
                <Th>Composition</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {accords.map((a) => {
                const an = analyseFormula(a.components, ingredients, accords, {
                  concentration: 100,
                  alcoholPricePerKg,
                });
                return (
                  <Tr key={a.id}>
                    <Td className="font-medium text-bright">{a.name}</Td>
                    <Td className="text-dim">{labelize(a.family)}</Td>
                    <Td align="right" mono>{an.lines.length}</Td>
                    <Td className="w-32">
                      <PyramidBar pyramid={an.pyramid} height={6} />
                    </Td>
                    <Td align="right" mono>{money(an.costPerKgCompound, currency)}</Td>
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
          currency={currency}
          alcoholPricePerKg={alcoholPricePerKg}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function AccordEditor({
  accord,
  accords,
  ingredients,
  currency,
  alcoholPricePerKg,
  onClose,
}: {
  accord: Accord | null;
  accords: Accord[];
  ingredients: Ingredient[];
  currency: string;
  alcoholPricePerKg: number;
  onClose: () => void;
}) {
  const [components, setComponents] = useState<Component[]>(accord?.components ?? []);
  const [picker, setPicker] = useState("");

  const analysis = analyseFormula(components, ingredients, accords, {
    concentration: 100,
    alcoholPricePerKg,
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
                      <Meter value={pct} max={100} tone="gold" />
                    </Td>
                    <Td align="right" mono className="text-dim">
                      {money(line?.cost ?? 0, currency)}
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
                <Td align="right" mono>{money(analysis.totalCost, currency)}</Td>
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
