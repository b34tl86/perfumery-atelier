"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { Accord, Evaluation, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula, diffFormulas, type DiffStatus } from "@/lib/calc";
import {
  Empty,
  Panel,
  PyramidBar,
  Stat,
  StatusTag,
  TableWrap,
  Td,
  Th,
  Tr,
  PageHeader,
} from "./ui";
import { labelize, n1, n2 } from "@/lib/format";
import { costMoney } from "@/lib/currency";

const STATUS: Record<DiffStatus, { label: string; cls: string }> = {
  added: { label: "added", cls: "text-ok" },
  removed: { label: "removed", cls: "text-danger" },
  raised: { label: "raised", cls: "text-top" },
  lowered: { label: "lowered", cls: "text-base" },
  shifted: { label: "shifted", cls: "text-mute" },
  same: { label: "—", cls: "text-mute" },
};

/** A formula, or an accord compared neat (concentration 100). */
export type CompareItem = Pick<FormulaSummary, "id" | "name" | "version" | "parentId" | "components" | "concentration" | "status"> & {
  code?: string | null;
};

function Picker({
  items,
  noun,
  value,
  onPick,
}: {
  items: CompareItem[];
  noun: string;
  value: string;
  onPick: (id: string) => void;
}) {
  // An id from the URL that is not in the list shows as nothing picked.
  const known = items.some((f) => f.id === value);
  return (
    <select value={known ? value : ""} onChange={(e) => onPick(e.target.value)}>
      <option value="">Select {noun === "accord" ? "an" : "a"} {noun}…</option>
      {items.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name} v{f.version}
          {f.code ? ` · ${f.code}` : ""}
        </option>
      ))}
    </select>
  );
}

/** A signed number where the sign is the point. */
function Delta({ v, unit = "", places = 2 }: { v: number; unit?: string; places?: number }) {
  if (Math.abs(v) < 10 ** -places / 2)
    return <span className="num text-mute">—</span>;
  return (
    <span className={`num ${v > 0 ? "text-ok" : "text-danger"}`}>
      {v > 0 ? "+" : "−"}
      {Math.abs(v).toFixed(places)}
      {unit}
    </span>
  );
}

export function CompareClient({
  items: formulas,
  basePath,
  ingredients,
  accords,
  evaluations,
  alcoholPricePerG,
}: {
  items: CompareItem[];
  basePath: "/formulas/compare" | "/accords/compare";
  ingredients: Ingredient[];
  accords: Accord[];
  /** Ratings keyed by the compared item's id; accord evaluations arrive with accordId as formulaId. */
  evaluations: Pick<Evaluation, "formulaId" | "rating">[];
  alcoholPricePerG: number;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const noun = basePath === "/accords/compare" ? "accord" : "formula";
  const plural = noun === "accord" ? "accords" : "formulas";

  // Default to the most recent formula against whatever it was branched from.
  const fallback = formulas[0];
  const bId = params.get("b") ?? fallback?.id ?? "";
  const bFormula = formulas.find((f) => f.id === bId);
  const aId = params.get("a") ?? bFormula?.parentId ?? formulas.find((f) => f.id !== bId)?.id ?? "";
  const aFormula = formulas.find((f) => f.id === aId);

  const setSide = (side: "a" | "b", id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(side, id);
    if (!next.get("a")) next.set("a", aId);
    if (!next.get("b")) next.set("b", bId);
    router.replace(`${basePath}?${next.toString()}`);
  };

  const A = useMemo(
    () =>
      aFormula
        ? analyseFormula(aFormula.components, ingredients, accords, {
            concentration: aFormula.concentration,
            alcoholPricePerG,
          })
        : null,
    [aFormula, ingredients, accords, alcoholPricePerG],
  );
  const B = useMemo(
    () =>
      bFormula
        ? analyseFormula(bFormula.components, ingredients, accords, {
            concentration: bFormula.concentration,
            alcoholPricePerG,
          })
        : null,
    [bFormula, ingredients, accords, alcoholPricePerG],
  );
  const diff = useMemo(() => (A && B ? diffFormulas(A, B) : null), [A, B]);

  const ratingOf = (id?: string) => {
    const rows = evaluations.filter((e) => e.formulaId === id);
    if (rows.length === 0) return null;
    return { mean: rows.reduce((s, e) => s + e.rating, 0) / rows.length, count: rows.length };
  };
  const ra = ratingOf(aFormula?.id);
  const rb = ratingOf(bFormula?.id);

  return (
    <div className="space-y-3">
      <PageHeader title={`Compare ${plural}`} />
      <Panel title={noun === "accord" ? "Accords to compare" : "Formulas to compare"}>
        <div className="grid gap-3 p-3 sm:grid-cols-2">
          <div>
            <label>Baseline (A)</label>
            <Picker items={formulas} noun={noun} value={aId} onPick={(id) => setSide("a", id)} />
            {aFormula && (
              <div className="mt-1 flex items-center gap-2 text-[11px] text-mute">
                <StatusTag status={aFormula.status} />
                <Link href={`/${plural}/${aFormula.id}`} className="hover:text-jade">
                  open
                </Link>
                {ra && <span className="num">mean {n1(ra.mean)} over {ra.count}</span>}
              </div>
            )}
          </div>
          <div>
            <label>Compared (B)</label>
            <Picker items={formulas} noun={noun} value={bId} onPick={(id) => setSide("b", id)} />
            {bFormula && (
              <div className="mt-1 flex items-center gap-2 text-[11px] text-mute">
                <StatusTag status={bFormula.status} />
                <Link href={`/${plural}/${bFormula.id}`} className="hover:text-jade">
                  open
                </Link>
                {rb && <span className="num">mean {n1(rb.mean)} over {rb.count}</span>}
              </div>
            )}
          </div>
        </div>
      </Panel>

      {!A || !B || !diff ? (
        <Panel title="Difference">
          <Empty>
            {formulas.length < 2
              ? `Compare needs two ${plural}. Branch one from the bench to create a second version.`
              : `Pick ${noun === "accord" ? "an" : "a"} ${noun} on each side.`}
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Materials changed" value={diff.changed} sub={`of ${diff.rows.length}`} />
            <Stat
              label="Cost per kg"
              value={<Delta v={diff.costPerG} />}
              sub={`${costMoney(A.costPerGCompound, A.unpriced, { decimals: 3 })} → ${costMoney(B.costPerGCompound, B.unpriced, { decimals: 3 })}`}
            />
            <Stat
              label="IFRA over limit"
              value={`${A.ifra.filter((f) => f.ratio > 1).length} → ${B.ifra.filter((f) => f.ratio > 1).length}`}
              tone={B.ifra.some((f) => f.ratio > 1) ? "danger" : "ok"}
            />
            <Stat
              label="Mean rating"
              value={ra && rb ? <Delta v={rb.mean - ra.mean} places={1} /> : "—"}
              sub={ra && rb ? `${n1(ra.mean)} → ${n1(rb.mean)}` : "not both assessed"}
            />
          </div>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Panel
              title={`Material differences — ${diff.changed} edited`}
              right={
                <span className="text-[11px] text-mute">
                  “shifted” = dose untouched, share moved because the rest changed
                </span>
              }
            >
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th>Change</Th>
                    <Th align="right">A parts</Th>
                    <Th align="right">B parts</Th>
                    <Th align="right">A %</Th>
                    <Th align="right">B %</Th>
                    <Th align="right">Δ %</Th>
                  </tr>
                </thead>
                <tbody>
                  {diff.rows.map((r) => (
                    <Tr key={r.ingredient.id}>
                      <Td className={r.status === "same" ? "text-dim" : "text-bright"}>
                        {r.ingredient.name}
                      </Td>
                      <Td className={`text-[11px] ${STATUS[r.status].cls}`}>
                        {STATUS[r.status].label}
                      </Td>
                      <Td align="right" mono className="text-dim">
                        {r.aParts === 0 ? "—" : n2(r.aParts)}
                      </Td>
                      <Td align="right" mono className="text-dim">
                        {r.bParts === 0 ? "—" : n2(r.bParts)}
                      </Td>
                      <Td align="right" mono className="text-mute">
                        {r.a === 0 ? "—" : n2(r.a)}
                      </Td>
                      <Td align="right" mono className="text-mute">
                        {r.b === 0 ? "—" : n2(r.b)}
                      </Td>
                      <Td align="right">
                        <Delta v={r.delta} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </Panel>

            <div className="min-w-0 space-y-3">
              <Panel title="Structure">
                <div className="space-y-3 p-3">
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-mute">A</div>
                    <PyramidBar pyramid={A.pyramid} />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-medium text-mute">B</div>
                    <PyramidBar pyramid={B.pyramid} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-ink-700 pt-2 text-center">
                    {(["top", "heart", "base"] as const).map((p) => (
                      <div key={p}>
                        <div className="text-[11px] font-medium text-mute">{p}</div>
                        <Delta v={diff.pyramid[p]} places={1} />
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>

              <Panel title="Family shifts">
                {diff.families.length === 0 ? (
                  <Empty>No family moved by more than 0.1%.</Empty>
                ) : (
                  <TableWrap>
                    <thead>
                      <tr>
                        <Th>Family</Th>
                        <Th align="right">A</Th>
                        <Th align="right">B</Th>
                        <Th align="right">Δ</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {diff.families.map((f) => (
                        <Tr key={f.family}>
                          <Td className="text-dim">{labelize(f.family)}</Td>
                          <Td align="right" mono className="text-mute">{n1(f.a)}</Td>
                          <Td align="right" mono className="text-mute">{n1(f.b)}</Td>
                          <Td align="right">
                            <Delta v={f.delta} places={1} />
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
