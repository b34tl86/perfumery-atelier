import Link from "next/link";
import type { CSSProperties } from "react";
import { BenchOverview, CardHead, type BenchAlert } from "@/components/BenchOverview";
import { ShowCount, ShownItems } from "@/components/show-count";
import { LinkButton, PyramidBar } from "@/components/ui";
import { analyseFormula } from "@/lib/calc";
import type { ActivityEvent } from "@/lib/activity";
import type { BatchReminder } from "@/lib/batchReady";
import { isOnHand, isRetestDue, levelOf, restockCost } from "@/lib/benchCounts";
import { costMoney, money } from "@/lib/currency";
import { n1 } from "@/lib/format";
import { leftOf, lookalike } from "@/lib/lookalike";
import { isPriced } from "@/lib/material-costing";
import { MOST_SHOWN } from "@/lib/showCounts";
import { allows, type Permissions } from "@/lib/permissions";
import type { Accord, FormulaSummary, Ingredient } from "@/db/schema";

/**
 * Works out what the Bench shows, on the server, and hands the screen only what
 * it needs. The shelf map draws every material in its family's colour, its state
 * in the cell's form; "Jump back in" returns to recent work.
 * `ingredients`, `accords` and `formulas` include deleted rows so lines still
 * resolve; `low` is the shared reorder list, so "low" means the same here as
 * on Shopping.
 */
export function BenchDashboard({ permissions: p, ingredients, accords, formulas, alcoholPricePerG, low, lowStockFloorG, retestWindowDays, events, lots }: {
  permissions: Permissions;
  ingredients: Ingredient[]; accords: Accord[]; formulas: FormulaSummary[]; alcoholPricePerG: number; low: Ingredient[];
  /** From Settings: the level for a material with none of its own. */
  lowStockFloorG: number;
  /** From Settings: a retest date this close counts as due. */
  retestWindowDays: number;
  events: ActivityEvent[];
  /** Batches ready to bottle, or nearly. */
  lots: BatchReminder[];
}) {
  const seesFormulas = allows(p, "formulas", "view");
  const seesMaterials = allows(p, "materials", "view");
  const seesShopping = allows(p, "shopping", "view");
  /** The shelf itself. Somebody with formulas alone has its materials here only for the maths. */
  const seesShelf = seesMaterials || seesShopping;
  const shelf = ingredients.filter((i) => seesShelf && !i.deletedAt && !i.archived && i.owned);
  const live = formulas.filter((f) => !f.deletedAt && f.status !== "archived");
  const analysed = live.map((f) => ({
    f,
    a: analyseFormula(f.components, ingredients, accords, { concentration: f.concentration, alcoholPricePerG }),
  }));

  const lowIds = new Set(low.map((i) => i.id));
  const stateOf = (i: Ingredient): CellState => (!lowIds.has(i.id) ? "ok" : i.stockG <= 0 ? "out" : "low");
  const shelfValue = shelf.reduce((s, i) => s + i.stockG * i.pricePerG, 0);
  const shelfUnpriced = shelf.filter((i) => i.stockG > 0 && !isPriced(i)).length;
  // The same sum Shopping shows.
  const restock = restockCost(ingredients, lowStockFloorG);
  const outCount = low.filter((i) => i.stockG <= 0).length;

  const flagged = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio > 1)).length;
  const nearLimit = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio >= 0.8 && x.ratio <= 1)).length;

  // ── What needs you, worst first ──────────────────────────────────
  const alerts: BenchAlert[] = [];
  const inLiveUse = new Map<string, string[]>();
  for (const { f, a } of analysed) {
    for (const x of a.ifra) {
      if (x.ratio < 0.8) continue;
      alerts.push({
        kind: "review",
        rank: x.ratio > 1 ? 0 : 2,
        name: x.name,
        sub: `${f.name} · ${x.inProduct.toFixed(2)}% in product, limit ${x.limit}%`,
        tag: "IFRA",
        figure: `${Math.round(x.ratio * 100)}%`,
        tone: x.ratio > 1 ? "danger" : "warn",
        href: `/formulas/${f.id}`,
      });
    }
    if (a.unresolved.length)
      alerts.push({
        kind: "fix",
        rank: 1,
        name: "A line points at a deleted material",
        sub: f.name,
        tag: "Broken line",
        figure: `${a.unresolved.length} ${a.unresolved.length === 1 ? "line" : "lines"}`,
        tone: "danger",
        href: `/formulas/${f.id}`,
      });
    for (const l of a.lines) {
      const users = inLiveUse.get(l.ingredient.id) ?? [];
      if (!users.includes(f.name)) inLiveUse.set(l.ingredient.id, [...users, f.name]);
    }
  }
  for (const i of seesShelf ? low : []) {
    // Without formulas there is no telling what is in live use, so everything low is listed.
    const users = inLiveUse.get(i.id);
    if (!users && seesFormulas) continue;
    const out = i.stockG <= 0;
    const level = levelOf(i, lowStockFloorG);
    const twin = lookalike(i, ingredients);
    alerts.push({
      kind: "order",
      rank: out ? 3 : 4,
      name: i.name,
      sub: users ? `${cap(i.family)} · used in ${users.length === 1 ? users[0] : `${users.length} live formulas`}` : cap(i.family),
      tag: out ? "Out of stock" : "Low stock",
      figure: `${out ? "0" : leftOf(i.stockG, level)} g`,
      need: level > 0 ? `${level} g` : undefined,
      twin: twin && { name: twin.match.name, stock: `${n1(twin.match.stockG)} g`, by: twin.by, href: seesMaterials ? `/ingredients?open=${twin.match.id}` : undefined },
      tone: out ? "danger" : "warn",
      href: seesShopping ? `/shopping?material=${i.id}` : `/ingredients?open=${i.id}`,
    });
  }
  // A bottle past or near its retest date: smell it before trusting it in a batch.
  const now = Date.now();
  let retests = 0;
  for (const i of seesMaterials ? shelf : []) {
    if (!isRetestDue(i, retestWindowDays, now)) continue;
    retests++;
    const days = Math.ceil((new Date(i.expiryDate!).getTime() - now) / 86_400_000);
    const past = days <= 0;
    alerts.push({
      kind: "review",
      rank: past ? 2 : 5,
      name: i.name,
      sub: `${cap(i.family)} · retest ${past ? "was due" : "due"} ${i.expiryDate}${i.lotNumber ? ` · lot ${i.lotNumber}` : ""}`,
      tag: "Retest",
      figure: past ? `${-days} days past` : `${days} days`,
      tone: past ? "danger" : "warn",
      href: `/ingredients?open=${i.id}`,
    });
  }
  for (const b of lots) {
    const ready = b.days <= 0;
    alerts.push({
      kind: "batch",
      rank: ready ? 2 : 5,
      name: b.name,
      sub: `Batch ${b.code} · ready ${ready ? "since" : "on"} ${b.ready}`,
      tag: "Batch",
      figure: ready ? "Ready to bottle" : `Ready in ${b.days} ${b.days === 1 ? "day" : "days"}`,
      tone: "warn",
      href: `/production#batch-${b.id}`,
    });
  }
  alerts.sort((x, y) => x.rank - y.rank || x.name.localeCompare(y.name));

  // ── The shelf map: families, largest first ───────────────────────
  const families = new Map<string, Ingredient[]>();
  for (const i of shelf) families.set(i.family, [...(families.get(i.family) ?? []), i]);
  const order = { ok: 0, low: 1, out: 2 } as const;
  const rows = [...families.entries()]
    .map(([family, items]) => ({
      family,
      items: items.sort((x, y) => order[stateOf(x)] - order[stateOf(y)] || x.name.localeCompare(y.name)),
      low: items.filter((i) => lowIds.has(i.id)).length,
    }))
    .sort((x, y) => y.items.length - x.items.length);
  const lowLeaders = [...rows].filter((r) => r.low > 0).sort((x, y) => y.low - x.low).slice(0, 2);
  const shelfLine = lowLeaders.length
    ? `${lowLeaders.map((r) => cap(r.family)).join(" and ")} hold ${lowLeaders.reduce((s, r) => s + r.low, 0)} of the ${low.length} below reorder.`
    : "Every material on the shelf is above its reorder point.";

  // ── Jump back in ─────────────────────────────────────────────────
  const recent = [...analysed].sort((x, y) => +new Date(y.f.updatedAt) - +new Date(x.f.updatedAt)).slice(0, MOST_SHOWN);
  // Only formulas priced in full: one with unpriced materials would pull the average down.
  const costs = analysed.filter(({ a }) => !a.unpriced).map(({ a }) => a.costPerGCompound).filter((v) => v > 0);
  const avgCost = costs.length ? costs.reduce((s, v) => s + v, 0) / costs.length : 0;

  // The middle cost, so one dear formula cannot pull it.
  const mid = [...costs].sort((x, y) => x - y);
  const median = mid.length ? (mid[(mid.length - 1) >> 1] + mid[mid.length >> 1]) / 2 : 0;

  return (
    <BenchOverview
      onHand={shelf.filter(isOnHand).length}
      lowCount={seesShelf ? low.length : 0}
      outCount={seesShelf ? outCount : 0}
      over={flagged}
      near={nearLimit}
      retests={retests}
      readyLots={lots.filter((b) => b.days <= 0).length}
      events={events}
      alerts={alerts}
      ledger={[
        ...(!seesFormulas ? [] : [["Within IFRA", `${analysed.filter(({ a }) => a.ifra.length > 0 && a.ifra.every((x) => x.ratio <= 1)).length} / ${live.length}`],
        ["Median cost", median ? `${money(median)}/g` : "—"]] satisfies [string, string][]),
        ...(!seesShelf ? [] : [["Shelf value", costMoney(shelfValue, shelfUnpriced, { decimals: 0 })],
        ["Restock", costMoney(restock.cost, restock.unpriced, { decimals: 0 })]] satisfies [string, string][]),
      ]}
      formulas={analysed.map(({ f, a }) => {
        const used = [...new Map(a.lines.map((l) => [l.ingredient.id, l.ingredient])).values()];
        return {
          id: f.id, name: f.name, version: f.version, concentration: f.concentration, status: f.status,
          cost: `${costMoney(a.costPerGCompound, a.unpriced)}/g`, costPerG: a.costPerGCompound,
          lines: used.length, inStock: used.filter(isOnHand).length,
          ifra: a.ifra.length ? Math.max(...a.ifra.map((x) => x.ratio)) : null,
        };
      })}
      materials={(seesMaterials ? shelf : []).map((i) => ({
        id: i.id, name: i.name, cas: i.cas, maker: i.maker, family: i.family, note: i.note, dilution: i.dilution,
        stockG: i.stockG, levelG: levelOf(i, lowStockFloorG), low: lowIds.has(i.id), pricePerG: i.pricePerG,
      }))}
      aside={
        <>
          {seesShelf && <section className="ov-card min-w-0 p-5 sm:p-6" aria-labelledby="shelf-map">
            <CardHead id="shelf-map" title="The shelf, by family" sub={shelfLine} right={<span className="num rounded-[8px] border border-ink-700 bg-ink-850 px-2 py-0.5 text-[11px] text-dim">{shelf.length} materials</span>} />
            <ul className="space-y-[3px]">
              {rows.map((r, k) => (
                <li key={r.family} className="grid grid-cols-[80px_minmax(0,1fr)_28px] items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-bright">{cap(r.family)}</span>
                  <span
                    className="atlas-in flex flex-wrap gap-px"
                    style={{ "--c": famColor(r.family), animationDelay: `${120 + k * 45}ms` } as CSSProperties}
                    role="img"
                    aria-label={`${cap(r.family)}: ${r.items.length} materials, ${r.low} below reorder`}
                  >
                    {r.items.map((i) => (
                      <span key={i.id} className="atlas-cell" data-s={stateOf(i)} title={`${i.name} · ${n1(i.stockG)} g`} />
                    ))}
                  </span>
                  <span className="num text-right text-[11px] text-mute">{r.items.length}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-dim" style={{ "--c": "var(--color-bright)" } as CSSProperties}>
              <span className="flex items-center gap-1.5"><span className="atlas-swatch !h-2.5 !w-2.5" /> stocked</span>
              <span className="flex items-center gap-1.5"><span className="atlas-swatch !h-2.5 !w-2.5" data-s="low" /> below reorder</span>
              <span className="flex items-center gap-1.5"><span className="atlas-swatch !h-2.5 !w-2.5" data-s="out" /> out of stock</span>
            </div>
          </section>}

          {seesFormulas && <section className="ov-card min-w-0 p-5 sm:p-6" aria-labelledby="jump-back">
            <CardHead
              id="jump-back"
              title="Jump back in"
              sub={avgCost > 0 && <>Average fully priced: <span className="num text-bright">{money(avgCost)}/g</span></>}
              right={<ShowCount list="recent"><LinkButton href="/formulas">All formulas →</LinkButton></ShowCount>}
            />
            <ShownItems list="recent">
              {recent.map(({ f, a }) => (
                <li key={f.id} className="border-b border-ink-700 last:border-0">
                  <Link href={`/formulas/${f.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_120px_auto]">
                    <span className="truncate text-[14px] font-medium text-bright transition-colors group-hover:text-jade-dim">{f.name}</span>
                    <span className="order-3 col-span-2 sm:order-none sm:col-span-1"><PyramidBar pyramid={a.perceivedPyramid} height={7} /></span>
                    <span className="num whitespace-nowrap text-right text-[12.5px] text-dim">{costMoney(a.costPerGCompound, a.unpriced, { decimals: 2 })}</span>
                  </Link>
                </li>
              ))}
            </ShownItems>
          </section>}
        </>
      }
    />
  );
}

/* ── Pieces ────────────────────────────────────────────────────────── */

type CellState = "ok" | "low" | "out";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const famColor = (family: string) => `var(--color-fam-${family}, var(--color-mute))`;
