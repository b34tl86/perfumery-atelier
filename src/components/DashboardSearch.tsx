"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import {
  Empty,
  Meter,
  NoteTag,
  Panel,
  PyramidBar,
  SearchInput,
  StatusTag,
  TableWrap,
  Td,
  Th,
} from "./ui";
import { grams, labelize, type MaterialView } from "@/lib/format";
import { SYMBOL, costMoney } from "@/lib/currency";
import { isBelowLevel, live } from "@/lib/benchCounts";
import { isPriced } from "@/lib/material-costing";
import { MaterialModal } from "./MaterialModal";
import { useBenchPrefs } from "./bench-prefs";

/** The bench is an entry point, not the catalogue: one page, then a link. */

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

const NOTE_PILL: Record<string, string> = {
  top: "border-top/40 bg-top/15 text-top",
  heart: "border-heart/40 bg-heart/15 text-heart",
  base: "border-base/40 bg-base/15 text-base",
};

/** Fixed to UTC so the server and the browser render the same day. */
const addedOn = (at: Date) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Segmented note filter. Doubles as the legend for the note colours. */

function NotePills({
  value,
  onChange,
  counts,
}: {
  value: string;
  onChange: (v: string) => void;
  counts: { top: number; heart: number; base: number };
}) {
  const options = [
    { key: "", label: "All", count: counts.top + counts.heart + counts.base },
    { key: "top", label: "Top", count: counts.top },
    { key: "heart", label: "Heart", count: counts.heart },
    { key: "base", label: "Base", count: counts.base },
  ];
  return (
    <div className="flex gap-1">
      {options.map((o) => {
        const on = value === o.key;
        return (
          <button
            key={o.key || "all"}
            onClick={() => onChange(o.key)}
            aria-pressed={on}
            className={`min-h-6 rounded border px-2 py-0.5 text-[11px] transition-colors ${
              on
                ? (NOTE_PILL[o.key] ?? "border-ink-500 bg-ink-700 text-bright")
                : "border-ink-700 bg-ink-850 text-mute hover:text-dim"
            }`}
          >
            {o.label}
            <span className="num ml-1 opacity-70">{o.count}</span>
          </button>
        );
      })}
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
  pageSize,
}: {
  shown: number;
  total: number;
  expanded: boolean;
  onToggle: () => void;
  href: string;
  hrefLabel: string;
  pageSize: number;
}) {
  if (total <= shown && !expanded) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 px-3 py-1.5">
      <span className="text-[11px] text-mute">
        {expanded ? `showing all ${total}` : `${total - shown} more not shown`}
      </span>
      <span className="flex items-center gap-3">
        <button onClick={onToggle} className="min-h-6 text-[11px] text-jade hover:underline">
          {expanded ? `show first ${pageSize}` : `show all ${total}`}
        </button>
        <Link href={href} className="py-1 text-[11px] text-mute hover:text-dim">
          {hrefLabel}
        </Link>
      </span>
    </div>
  );
}

/* -------------------------------------------------------------- compositions */

export function CompositionsPanel({
  formulas,
  accords,
  ingredients,
  alcoholPricePerG,
  benchRowsPerPage = 25,
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  benchRowsPerPage?: number;
}) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [showAll, setShowAll] = useState(false);

  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    // Deleted compositions are not listed; the full lists still resolve what
    // the live ones are made of.
    const all = [
      ...live(formulas).map((f) => ({
        kind: "formula" as const,
        id: f.id,
        name: f.name,
        href: `/formulas/${f.id}`,
        status: f.status,
        version: f.version as number | null,
        code: f.code,
        blurb: f.brief ?? "",
        added: f.createdAt,
        components: f.components,
      })),
      ...live(accords).map((a) => ({
        kind: "accord" as const,
        id: a.id,
        name: a.name,
        href: `/accords?open=${a.id}`,
        status: null,
        version: null,
        code: null,
        blurb: a.notes ?? "",
        added: a.createdAt,
        components: a.components,
      })),
    ];

    return all
      .filter((r) => {
        if (kind && r.kind !== kind) return false;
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
      .map((r) => ({
        ...r,
        analysis: analyseFormula(r.components, ingredients, accords, {
          concentration: 100,
          alcoholPricePerG,
        }),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [q, kind, formulas, accords, ingredients, byId, alcoholPricePerG]);

  const shown = showAll ? rows : rows.slice(0, benchRowsPerPage);

  return (
    <Panel title={`Compositions — ${shown.length} of ${rows.length}`}>
      <div className="flex flex-wrap gap-2 border-b border-ink-700 px-3 py-2">
        <div className="min-w-[180px] flex-1">
          <SearchInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onClear={() => setQ("")}
            placeholder="Search formulas and accords — name, code, brief, or a material inside…"
          />
        </div>
        <div className="w-28">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Both</option>
            <option value="formula">Formulas</option>
            <option value="accord">Accords</option>
          </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty>Nothing matches that search.</Empty>
      ) : (
        <TableWrap fit>
          <thead>
            <tr>
              <Th dense>Name</Th>
              <Th dense className="hidden sm:table-cell">Kind</Th>
              <Th dense>Status</Th>
              <Th dense align="right" className="hidden sm:table-cell">Lines</Th>
              <Th dense className="hidden md:table-cell w-24">Structure</Th>
              <Th dense align="right">{SYMBOL}/g</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <ClickRow key={`${r.kind}-${r.id}`} href={r.href}>
                {/* The name takes whatever width is left and truncates, so the
                    figures to its right are never pushed out of the panel. */}
                <Td dense className="w-full max-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Link
                      href={r.href}
                      className="truncate font-medium text-bright hover:text-jade"
                    >
                      {r.name}
                    </Link>
                    {r.version != null && (
                      <span className="num text-[11px] text-mute shrink-0">v{r.version}</span>
                    )}
                  </div>
                  {/* Imports often share a name and a brief; the code and the
                      day it was added are what tell two of them apart. */}
                  <div className="truncate text-[11px] text-mute">
                    {[r.code, `added ${addedOn(r.added)}`, r.blurb].filter(Boolean).join(" · ")}
                  </div>
                </Td>
                <Td dense className="hidden sm:table-cell whitespace-nowrap text-dim">
                  {r.kind === "formula" ? "Formula" : "Accord"}
                </Td>
                <Td dense className="whitespace-nowrap">
                  {r.kind === "formula" ? <StatusTag status={r.status!} /> : <span className="text-mute">—</span>}
                </Td>
                <Td dense align="right" mono className="hidden sm:table-cell whitespace-nowrap">
                  {r.analysis.lines.length}
                </Td>
                <Td dense className="w-24 hidden md:table-cell">
                  <PyramidBar pyramid={r.analysis.pyramid} height={6} />
                </Td>
                <Td dense align="right" mono className="whitespace-nowrap">
                  {costMoney(r.analysis.costPerGCompound, r.analysis.unpriced, { decimals: 2 })}
                </Td>
              </ClickRow>
            ))}
          </tbody>
        </TableWrap>
      )}

      <MoreRow
        pageSize={benchRowsPerPage}
        shown={shown.length}
        total={rows.length}
        expanded={showAll}
        onToggle={() => setShowAll((v) => !v)}
        href="/formulas"
        hrefLabel="all formulas"
      />
    </Panel>
  );
}

/* ----------------------------------------------------------------- materials */

export function MaterialsPanel({
  formulas,
  accords,
  ingredients,
  benchRowsPerPage = 25,
  defaultView = "all",
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  ingredients: Ingredient[];
  benchRowsPerPage?: number;
  /** The stock view chosen in Settings; the filter starts there. */
  defaultView?: MaterialView;
}) {
  const { lowStockFloorG } = useBenchPrefs();
  const [q, setQ] = useState("");
  const [avail, setAvail] = useState<string>(defaultView === "all" ? "" : defaultView);
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);

  const [selectedMaterial, setSelectedMaterial] = useState<Ingredient | null>(null);

  /** What is in the library now. Deleted materials are not listed or counted. */
  const shelf = useMemo(() => live(ingredients), [ingredients]);

  const noteCounts = useMemo(() => {
    const c = { top: 0, heart: 0, base: 0 };
    for (const i of shelf) if (i.note in c) c[i.note as keyof typeof c]++;
    return c;
  }, [shelf]);

  /** How many compositions dose a given material, counted through accords. */
  const usageCount = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const f of live(formulas)) {
      const seen = new Set<string>();
      for (const c of f.components) {
        if (c.kind === "ingredient") seen.add(c.refId);
        else
          for (const inner of accords.find((a) => a.id === c.refId)?.components ?? [])
            if (inner.kind === "ingredient") seen.add(inner.refId);
      }
      seen.forEach(bump);
    }
    for (const a of live(accords))
      for (const c of a.components) if (c.kind === "ingredient") bump(c.refId);
    return counts;
  }, [formulas, accords]);

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    return shelf
      .filter((i) => {
        if (note && i.note !== note) return false;
        
        const isWishlist = !i.owned;
        const isOut = i.owned && i.stockG <= 0;
        const isLow = i.owned && !isOut && isBelowLevel(i, lowStockFloorG);
        const isOk = i.owned && !isOut && !isLow;

        if (avail === "ok" && !isOk) return false;
        if (avail === "low" && !isLow) return false;
        if (avail === "tobuy" && !(isOut || isWishlist)) return false;
        if (avail === "instock" && !(i.owned && i.stockG > 0)) return false;
        if (avail === "out" && !isOut) return false;
        if (avail === "wishlist" && !isWishlist) return false;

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
  }, [shelf, q, avail, note, lowStockFloorG]);

  const shown = showAll ? rows : rows.slice(0, benchRowsPerPage);

  return (
    <>
      <Panel
        title={`Materials — ${shown.length} of ${rows.length}`}
        right={<NotePills value={note} onChange={setNote} counts={noteCounts} />}
      >
        <div className="flex flex-wrap gap-2 border-b border-ink-700 px-3 py-2">
          <div className="min-w-[180px] flex-1">
            <SearchInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onClear={() => setQ("")}
              placeholder="Search materials — name, synonym, CAS, supplier, family, descriptor…"
            />
          </div>
          <div className="w-32">
            <select value={avail} onChange={(e) => setAvail(e.target.value)}>
              <option value="">All</option>
              <option value="ok">In Stock</option>
              <option value="low">Low</option>
              <option value="tobuy">To Buy</option>
              <option value="instock">On Hand</option>
              <option value="out">Out of Stock</option>
              <option value="wishlist">Wishlist</option>
            </select>
          </div>
        </div>

        {shown.length === 0 ? (
          <Empty>Nothing matches that search.</Empty>
        ) : (
          <TableWrap fit>
            <thead>
              <tr>
                <Th dense>Material</Th>
                <Th dense className="hidden md:table-cell">Family</Th>
                <Th dense align="right">Stock</Th>
                <Th dense className="hidden sm:table-cell w-16">Level</Th>
                <Th dense align="right" className="hidden lg:table-cell">Used</Th>
                <Th dense align="right">{SYMBOL}/g</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const out = i.stockG <= 0;
                const low = !out && isBelowLevel(i, lowStockFloorG);
                return (
                  <tr
                    key={i.id}
                    onClick={() => setSelectedMaterial(i)}
                    className="cursor-pointer transition-colors hover:bg-ink-850"
                  >
                    <Td dense className="w-full max-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`truncate font-medium text-left ${i.owned ? "text-bright" : "text-mute"} hover:text-jade`}>
                          {i.name}
                        </span>
                        {!i.owned && (
                          <span className="rounded border border-ink-600 bg-ink-800 px-1 text-[11px] text-mute">
                            wishlist
                          </span>
                        )}
                        <NoteTag note={i.note} />
                      </div>
                      {i.synonym && (
                        <div className="truncate text-[11px] text-mute">
                          {i.synonym}
                        </div>
                      )}
                    </Td>
                    <Td dense className="text-dim hidden md:table-cell truncate max-w-[90px]">
                      {labelize(i.family)}
                    </Td>
                    <Td dense align="right" mono className={`whitespace-nowrap ${out ? "text-danger" : low ? "text-warn" : ""}`}>
                      {grams(i.stockG, 1)}
                    </Td>
                    <Td dense className="w-16 hidden sm:table-cell">
                      <Meter
                        value={i.stockG}
                        max={Math.max(i.reorderG * 3, i.stockG, 1)}
                        tone={out ? "danger" : low ? "warn" : "jade"}
                      />
                    </Td>
                    <Td dense align="right" mono className="text-dim hidden lg:table-cell whitespace-nowrap">
                      {usageCount.get(i.id) ?? 0}
                    </Td>
                    <Td dense align="right" mono className="whitespace-nowrap">
                      {costMoney(i.pricePerG, isPriced(i) ? 0 : 1, { decimals: 2 })}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}

        <MoreRow
        pageSize={benchRowsPerPage}
          shown={shown.length}
          total={rows.length}
          expanded={showAll}
          onToggle={() => setShowAll((v) => !v)}
          href="/ingredients"
          hrefLabel="full inventory"
        />
      </Panel>

      {selectedMaterial !== null && (
        <MaterialModal
          material={selectedMaterial}
          library={ingredients}
          open={true}
          onClose={() => setSelectedMaterial(null)}
        />
      )}
    </>
  );
}
