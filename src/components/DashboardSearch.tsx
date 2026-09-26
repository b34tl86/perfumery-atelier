"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import {
  Empty,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  StatusTag,
  TableWrap,
  Td,
  Th,
} from "./ui";
import { grams, labelize, money } from "@/lib/format";

/** A row that navigates on click but keeps a real link for keyboard and middle-click. */
function ClickRow({ href, children }: { href: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <tr
      onClick={() => router.push(href)}
      className="cursor-pointer transition-colors hover:bg-ink-850"
    >
      {children}
    </tr>
  );
}

type Availability = { tone: "ok" | "warn" | "danger"; label: string; short: string[] };

export function DashboardSearch({
  formulas,
  accords,
  ingredients,
  currency,
  alcoholPricePerKg,
}: {
  formulas: Formula[];
  accords: Accord[];
  ingredients: Ingredient[];
  currency: string;
  alcoholPricePerKg: number;
}) {
  const [compQ, setCompQ] = useState("");
  const [compKind, setCompKind] = useState("");
  const [matQ, setMatQ] = useState("");
  const [matAvail, setMatAvail] = useState("");
  const [batchG, setBatchG] = useState(10);
  const [showAllComp, setShowAllComp] = useState(false);
  const [showAllMat, setShowAllMat] = useState(false);

  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  /** Can this composition be weighed out of current stock at the chosen batch size? */
  const availabilityOf = (components: Formula["components"]): Availability => {
    const a = analyseFormula(components, ingredients, accords, {
      concentration: 100,
      alcoholPricePerKg,
    });
    if (a.lines.length === 0) return { tone: "warn", label: "empty", short: [] };
    const short = scaleToMass(a, batchG)
      // Stock is held as neat material, so compare against neat grams.
      .filter(({ line, grams: g }) => (g * line.dilution) / 100 > line.ingredient.stockG)
      .map(({ line }) => line.ingredient.name);
    if (a.unresolved.length > 0)
      return { tone: "danger", label: `${a.unresolved.length} missing`, short: [] };
    return short.length === 0
      ? { tone: "ok", label: "can make", short: [] }
      : { tone: "warn", label: `${short.length} short`, short };
  };

  /** Formulas and accords are searched together — they are both compositions. */
  const compositions = useMemo(() => {
    const needle = compQ.toLowerCase();
    const rows = [
      ...formulas.map((f) => ({
        kind: "formula" as const,
        id: f.id,
        name: f.name,
        href: `/formulas/${f.id}`,
        status: f.status,
        version: f.version,
        code: f.code,
        blurb: f.brief ?? "",
        components: f.components,
      })),
      ...accords.map((a) => ({
        kind: "accord" as const,
        id: a.id,
        name: a.name,
        href: `/accords?open=${a.id}`,
        status: null,
        version: null,
        code: null,
        blurb: a.notes ?? "",
        components: a.components,
      })),
    ];

    return rows
      .filter((r) => {
        if (compKind && r.kind !== compKind) return false;
        if (!needle) return true;
        if (r.name.toLowerCase().includes(needle)) return true;
        if ((r.code ?? "").toLowerCase().includes(needle)) return true;
        if (r.blurb.toLowerCase().includes(needle)) return true;
        // Searching a material name finds every composition that doses it.
        return r.components.some((c) =>
          (c.kind === "accord"
            ? accords.find((a) => a.id === c.refId)?.name
            : byId.get(c.refId)?.name
          )
            ?.toLowerCase()
            .includes(needle),
        );
      })
      .map((r) => {
        const analysis = analyseFormula(r.components, ingredients, accords, {
          concentration: 100,
          alcoholPricePerKg,
        });
        return { ...r, analysis, availability: availabilityOf(r.components) };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compQ, compKind, formulas, accords, ingredients, byId, batchG, alcoholPricePerKg]);

  /** How many compositions dose a given material, counted through accords. */
  const usageCount = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const f of formulas) {
      const seen = new Set<string>();
      for (const c of f.components) {
        if (c.kind === "ingredient") seen.add(c.refId);
        else
          for (const inner of accords.find((a) => a.id === c.refId)?.components ?? [])
            if (inner.kind === "ingredient") seen.add(inner.refId);
      }
      seen.forEach(bump);
    }
    for (const a of accords)
      for (const c of a.components) if (c.kind === "ingredient") bump(c.refId);
    return counts;
  }, [formulas, accords]);

  const materials = useMemo(() => {
    const needle = matQ.toLowerCase();
    return ingredients
      .filter((i) => {
        const out = i.stockG <= 0;
        const low = !out && i.stockG <= i.reorderG;
        if (matAvail === "out" && !out) return false;
        if (matAvail === "low" && !low) return false;
        if (matAvail === "ok" && (out || low)) return false;
        if (!needle) return true;
        return (
          i.name.toLowerCase().includes(needle) ||
          (i.synonym ?? "").toLowerCase().includes(needle) ||
          (i.cas ?? "").toLowerCase().includes(needle) ||
          (i.supplier ?? "").toLowerCase().includes(needle) ||
          i.family.includes(needle) ||
          i.descriptors.some((d) => d.toLowerCase().includes(needle))
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [ingredients, matQ, matAvail]);

  const TONE = { ok: "text-ok", warn: "text-warn", danger: "text-danger" };

  // The dashboard is a starting point, not the full catalogue: show a page of
  // 25 and let search or the dedicated pages handle the rest.
  const PAGE = 25;
  const compShown = showAllComp ? compositions : compositions.slice(0, PAGE);
  const matShown = showAllMat ? materials : materials.slice(0, PAGE);

  return (
    <div className="grid gap-3 2xl:grid-cols-2">
      {/* ------------------------------------------------ formulas + accords */}
      <Panel
        title={`Compositions — ${compShown.length} of ${compositions.length}`}
        right={
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wide text-mute">Can make</span>
            <input
              type="number"
              min="0"
              step="1"
              value={batchG}
              onChange={(e) => setBatchG(Number(e.target.value))}
              className="w-16"
            />
            <span className="text-[10px] text-mute">g</span>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <input
              value={compQ}
              onChange={(e) => setCompQ(e.target.value)}
              placeholder="Search formulas and accords — name, code, brief, or a material inside…"
            />
          </div>
          <div className="w-28">
            <select value={compKind} onChange={(e) => setCompKind(e.target.value)}>
              <option value="">Both</option>
              <option value="formula">Formulas</option>
              <option value="accord">Accords</option>
            </select>
          </div>
        </div>

        {compositions.length === 0 ? (
          <Empty>Nothing matches that search.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Kind</Th>
                <Th align="right">Materials</Th>
                <Th>Structure</Th>
                <Th align="right">{currency}/kg</Th>
                <Th>Can make</Th>
              </tr>
            </thead>
            <tbody>
              {compShown.map((r) => (
                <ClickRow key={`${r.kind}-${r.id}`} href={r.href}>
                  <Td>
                    <Link
                      href={r.href}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-bright hover:text-gold"
                    >
                      {r.name}
                    </Link>
                    {r.version != null && (
                      <span className="num ml-1.5 text-[10px] text-mute">v{r.version}</span>
                    )}
                    {r.blurb && (
                      <div className="max-w-[320px] truncate text-[10px] text-mute">{r.blurb}</div>
                    )}
                  </Td>
                  <Td>
                    {r.kind === "formula" ? (
                      <StatusTag status={r.status!} />
                    ) : (
                      <span className="rounded border border-gold-dim bg-gold/10 px-1.5 py-px text-[10px] uppercase tracking-wide text-gold">
                        accord
                      </span>
                    )}
                  </Td>
                  <Td align="right" mono>{r.analysis.lines.length}</Td>
                  <Td className="w-32">
                    <PyramidBar pyramid={r.analysis.pyramid} height={6} />
                  </Td>
                  <Td align="right" mono>{money(r.analysis.costPerKgCompound, currency)}</Td>
                  <Td>
                    <span className={`text-[11px] ${TONE[r.availability.tone]}`}>
                      {r.availability.label}
                    </span>
                    {r.availability.short.length > 0 && (
                      <div
                        className="max-w-[200px] truncate text-[10px] text-mute"
                        title={r.availability.short.join(", ")}
                      >
                        {r.availability.short.join(", ")}
                      </div>
                    )}
                  </Td>
                </ClickRow>
              ))}
            </tbody>
          </TableWrap>
        )}
        <MoreRow
          shown={compShown.length}
          total={compositions.length}
          expanded={showAllComp}
          onToggle={() => setShowAllComp((v) => !v)}
          href="/formulas"
          hrefLabel="all formulas"
        />
      </Panel>

      {/* ------------------------------------------------------- ingredients */}
      <Panel title={`Materials — ${matShown.length} of ${materials.length}`}>
        <div className="flex flex-wrap gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <input
              value={matQ}
              onChange={(e) => setMatQ(e.target.value)}
              placeholder="Search materials — name, synonym, CAS, supplier, family, descriptor…"
            />
          </div>
          <div className="w-32">
            <select value={matAvail} onChange={(e) => setMatAvail(e.target.value)}>
              <option value="">Any stock</option>
              <option value="ok">In stock</option>
              <option value="low">Low</option>
              <option value="out">Out of stock</option>
            </select>
          </div>
        </div>

        {materials.length === 0 ? (
          <Empty>Nothing matches that search.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Material</Th>
                <Th>Note</Th>
                <Th>Family</Th>
                <Th align="right">Stock</Th>
                <Th>Level</Th>
                <Th align="right">Used in</Th>
                <Th align="right">{currency}/kg</Th>
                <Th>Availability</Th>
              </tr>
            </thead>
            <tbody>
              {matShown.map((i) => {
                const out = i.stockG <= 0;
                const low = !out && i.stockG <= i.reorderG;
                const href = `/ingredients?open=${i.id}`;
                return (
                  <ClickRow key={i.id} href={href}>
                    <Td>
                      <Link
                        href={href}
                        onClick={(e) => e.stopPropagation()}
                        className="font-medium text-bright hover:text-gold"
                      >
                        {i.name}
                      </Link>
                      {i.synonym && (
                        <div className="max-w-[220px] truncate text-[10px] text-mute">
                          {i.synonym}
                        </div>
                      )}
                    </Td>
                    <Td>
                      <NoteTag note={i.note} />
                    </Td>
                    <Td className="text-dim">{labelize(i.family)}</Td>
                    <Td
                      align="right"
                      mono
                      className={out ? "text-danger" : low ? "text-warn" : ""}
                    >
                      {grams(i.stockG)}
                    </Td>
                    <Td className="w-20">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 3, i.stockG, 1)}
                        tone={out ? "danger" : low ? "warn" : "ok"}
                      />
                    </Td>
                    <Td align="right" mono className="text-dim">
                      {usageCount.get(i.id) ?? 0}
                    </Td>
                    <Td align="right" mono>{money(i.pricePerKg, currency)}</Td>
                    <Td>
                      <span
                        className={`text-[11px] ${
                          out ? "text-danger" : low ? "text-warn" : "text-ok"
                        }`}
                      >
                        {out ? "out of stock" : low ? "low" : "in stock"}
                      </span>
                    </Td>
                  </ClickRow>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        <MoreRow
          shown={matShown.length}
          total={materials.length}
          expanded={showAllMat}
          onToggle={() => setShowAllMat((v) => !v)}
          href="/ingredients"
          hrefLabel="full inventory"
        />
      </Panel>
    </div>
  );
}

/** Footer shown when a table is capped, offering the rest or the full page. */
function MoreRow({
  shown,
  total,
  expanded,
  onToggle,
  href,
  hrefLabel,
}: {
  shown: number;
  total: number;
  expanded: boolean;
  onToggle: () => void;
  href: string;
  hrefLabel: string;
}) {
  if (total <= shown && !expanded) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 px-3 py-1.5">
      <span className="text-[10px] text-mute">
        {expanded ? `showing all ${total}` : `${total - shown} more not shown`}
      </span>
      <span className="flex items-center gap-3">
        <button onClick={onToggle} className="text-[11px] text-gold hover:underline">
          {expanded ? "show first 25" : `show all ${total}`}
        </button>
        <Link href={href} className="text-[11px] text-mute hover:text-dim">
          {hrefLabel}
        </Link>
      </span>
    </div>
  );
}
