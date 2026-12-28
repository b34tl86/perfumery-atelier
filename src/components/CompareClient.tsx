"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCan } from "@/components/bench-prefs";
import { useMemo, useState } from "react";
import type { Accord, Evaluation, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula, diffFormulas, type DiffStatus } from "@/lib/calc";
import {
  Chip,
  Empty,
  IdTag,
  LinkButton,
  PageHeader,
  Panel,
  PyramidBar,
  SearchInput,
  SortTh,
  Stat,
  StatusTag,
  TableWrap,
  Td,
  Th,
  ToolField,
  Tr,
} from "./ui";
import { PinBar } from "./PinBar";
import { labelize, n1, n2 } from "@/lib/format";
import { costMoney, moneyChange } from "@/lib/currency";

const HOLLOW = "!rounded-[2px] border border-dim";
const STATUS: Record<DiffStatus, { label: string; dot?: string }> = {
  added: { label: "Added" },
  removed: { label: "Removed", dot: "m-ember-dot" },
  raised: { label: "Raised", dot: "m-glow-pip" },
  lowered: { label: "Lowered", dot: HOLLOW },
  strength: { label: "Strength", dot: "m-glow-pip" },
  shifted: { label: "Shifted", dot: HOLLOW },
  same: { label: "Same", dot: HOLLOW },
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

/** A signed number where the sign is the point. Neither way is better, so it is neutral unless given a `tone`. */
function Delta({ v, unit = "", places = 2, tone = "text-bright" }: { v: number; unit?: string; places?: number; tone?: string }) {
  if (Math.abs(v) < 10 ** -places / 2)
    return <span className="num text-mute">—</span>;
  return (
    <span className={`num ${tone}`}>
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
  const can = useCan();
  const canSeeRatings = can("evaluations", "view");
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

  const cost = A && B ? moneyChange(A.costPerGCompound, B.costPerGCompound, { decimals: 3 }) : null;
  // With a price missing on either side, the lower figure may not be the cheaper formula.
  const costTone = !cost?.by || A?.unpriced || B?.unpriced ? "text-bright" : cost.by < 0 ? "text-ok" : "text-danger";

  const [q, setQ] = useState("");
  // Biggest move first, whichever way it went.
  const [sort, setSort] = useState<"name" | "a" | "b" | "delta" | "status">("delta");
  const [desc, setDesc] = useState(true);
  const onSort = (k: typeof sort) => {
    setDesc(k === sort ? !desc : k !== "name" && k !== "status");
    setSort(k);
  };
  const rows = (diff?.rows ?? [])
    .filter((r) => `${r.ingredient.name} ${r.status}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((x, y) => {
      const by = {
        name: x.ingredient.name.localeCompare(y.ingredient.name), a: x.a - y.a, b: x.b - y.b,
        delta: x.move - y.move, status: x.status.localeCompare(y.status),
      }[sort];
      return desc ? -by : by;
    });

  const ratingOf = (id?: string) => {
    const rows = evaluations.filter((e) => e.formulaId === id);
    if (rows.length === 0) return null;
    return { mean: rows.reduce((s, e) => s + e.rating, 0) / rows.length, count: rows.length };
  };
  const ra = ratingOf(aFormula?.id);
  const rb = ratingOf(bFormula?.id);

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title={noun === "accord" ? "Compare accords" : "Compare"}
        meta={aFormula && bFormula && diff ? `${aFormula.name} v${aFormula.version} → ${bFormula.name} v${bFormula.version} · ${diff.changed} ${diff.changed === 1 ? "change" : "changes"}` : undefined}
        actions={bFormula && <LinkButton href={`/${plural}/${bFormula.id}`}>Back to sheet</LinkButton>}
      />
      <div className="m-toolbar m-compare">
          <div className="min-w-[240px] flex-1">
            <ToolField label="Baseline (A)">
              <Picker items={formulas} noun={noun} value={aId} onPick={(id) => setSide("a", id)} />
            </ToolField>
            {aFormula && (
              <div className="mt-2 flex items-center gap-2 text-[11px] text-mute">
                <StatusTag status={aFormula.status} />
                <Link href={`/${plural}/${aFormula.id}`} className="hover:text-bright">open</Link>
                {ra && <span className="num">mean {n1(ra.mean)} over {ra.count}</span>}
              </div>
            )}
          </div>
          <div className="min-w-[240px] flex-1">
            <ToolField label="Compared (B)">
              <Picker items={formulas} noun={noun} value={bId} onPick={(id) => setSide("b", id)} />
            </ToolField>
            {bFormula && (
              <div className="mt-2 flex items-center gap-2 text-[11px] text-mute">
                <StatusTag status={bFormula.status} />
                <Link href={`/${plural}/${bFormula.id}`} className="hover:text-bright">open</Link>
                {rb && <span className="num">mean {n1(rb.mean)} over {rb.count}</span>}
              </div>
            )}
          </div>
      </div>

      {!A || !B || !diff || !cost ? (
        <Panel title="Difference">
          <Empty>
            {formulas.length < 2
              ? `Compare needs two ${plural}.${can(plural, "edit") ? " Branch one from the bench to create a second version." : ""}`
              : `Pick ${noun === "accord" ? "an" : "a"} ${noun} on each side.`}
          </Empty>
        </Panel>
      ) : (
        <>
          <section className="ov-card m-section min-w-0" aria-labelledby="share-delta">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="share-delta" className="text-[18px] font-medium tracking-[-0.01em] text-bright">Material share delta</h2>
              <Chip accent>{cost.by === 0 ? "Same cost / g" : `${cost.text}/g`}</Chip>
            </div>
            <div className="m-toolbar">
              <ToolField label="Search" className="min-w-[180px] flex-1">
                <SearchInput showIcon={false} value={q} onChange={(e) => setQ(e.target.value)} onClear={() => setQ("")} placeholder="Search material or change…" />
              </ToolField>
              <IdTag>{rows.length} rows</IdTag>
            </div>
            <p className="text-[12px] text-mute">
              “Shifted” means the dose is untouched and its share moved because the rest changed.{" "}
              {Math.abs(diff.scale - 1) > 0.001 && `B is written ${n2(diff.scale)} times the size of A, so doses are compared at the same size.`}
            </p>
            <PinBar title="Material share delta" search={q} onSearch={setQ} placeholder="Search material or change…">
            <TableWrap fit tableClassName="!min-w-[620px]">
              <thead>
                <tr>
                  <SortTh k="name" sort={sort} desc={desc} onSort={onSort}>Material</SortTh>
                  <SortTh k="a" sort={sort} desc={desc} onSort={onSort} align="right">A %</SortTh>
                  <SortTh k="b" sort={sort} desc={desc} onSort={onSort} align="right">B %</SortTh>
                  <SortTh k="delta" sort={sort} desc={desc} onSort={onSort} align="right">Delta</SortTh>
                  <SortTh k="status" sort={sort} desc={desc} onSort={onSort} align="right">Change</SortTh>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.ingredient.id}>
                    <Td>
                      <div className={`text-[14.5px] font-medium leading-[1.3] ${r.status === "same" ? "text-dim" : "text-bright"}`}>{r.ingredient.name}</div>
                      <div className="num text-[11.5px] text-mute">{r.aParts === 0 ? "—" : n2(r.aParts)} → {r.bParts === 0 ? "—" : n2(r.bParts)} parts{r.strength && <span className="text-bright"> · strength {r.strength.a} → {r.strength.b}</span>}</div>
                    </Td>
                    <Td align="right" mono className="text-bright">{n2(r.a)}%</Td>
                    <Td align="right" mono className="text-bright">{n2(r.b)}%</Td>
                    <Td align="right"><Delta v={r.delta} unit="%" /></Td>
                    <Td align="right"><Chip accent={r.status === "added"} dot={STATUS[r.status].dot}>{STATUS[r.status].label}</Chip></Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
            {rows.length === 0 && <Empty>No matching changes.</Empty>}
            </PinBar>
          </section>

          <div className="m-kpis">
            <Stat label="Materials changed" value={diff.changed} sub={`of ${diff.rows.length}`} />
            <Stat
              label="Cost / g"
              value={<span className={`num ${costTone}`}>{cost.text}</span>}
              sub={`${costMoney(A.costPerGCompound, A.unpriced, { decimals: 3 })} → ${costMoney(B.costPerGCompound, B.unpriced, { decimals: 3 })}`}
            />
            <Stat
              label="IFRA over limit"
              value={`${A.ifra.filter((f) => f.ratio > 1).length} → ${B.ifra.filter((f) => f.ratio > 1).length}`}
              tone={B.ifra.some((f) => f.ratio > 1) ? "danger" : "ok"}
            />
            {canSeeRatings && (
              <Stat
                label="Mean rating"
                value={ra && rb ? <Delta v={rb.mean - ra.mean} places={1} tone={rb.mean > ra.mean ? "text-ok" : "text-danger"} /> : "—"}
                sub={ra && rb ? `${n1(ra.mean)} → ${n1(rb.mean)}` : "not both assessed"}
              />
            )}
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2">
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
        </>
      )}
    </div>
  );
}
