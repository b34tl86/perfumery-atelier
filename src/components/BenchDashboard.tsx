import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { InspectorTabs, MetricStrip, PyramidBar, Stat } from "@/components/ui";
import { analyseFormula } from "@/lib/calc";
import { isRetestDue, restockCost, toBuyList } from "@/lib/benchCounts";
import { costMoney, money } from "@/lib/currency";
import { n1 } from "@/lib/format";
import { isPriced } from "@/lib/material-costing";
import type { Accord, FormulaSummary, Ingredient } from "@/db/schema";

/**
 * The top of the bench, drawn as an atlas of the shelf. One sentence says what
 * is wrong; four figures say how things stand; "Needs you" ranks what to act on,
 * one action per row, with the first row primed; the shelf map shows every
 * material in its family's colour, its state drawn in the cell's form; and
 * "Jump back in" returns to recent work.
 * `ingredients`, `accords` and `formulas` include deleted rows so lines still
 * resolve; `low` is the shared reorder list, so "low" means the same here as
 * on Shopping.
 */
export function BenchDashboard({ ingredients, accords, formulas, alcoholPricePerG, low, lowStockFloorG, retestWindowDays }: {
  ingredients: Ingredient[]; accords: Accord[]; formulas: FormulaSummary[]; alcoholPricePerG: number; low: Ingredient[];
  /** From Settings: the level for a material with none of its own. */
  lowStockFloorG: number;
  /** From Settings: a retest date this close counts as due. */
  retestWindowDays: number;
}) {
  const shelf = ingredients.filter((i) => !i.deletedAt && !i.archived && i.owned);
  const live = formulas.filter((f) => !f.deletedAt && f.status !== "archived");
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const analysed = live.map((f) => ({
    f,
    a: analyseFormula(f.components, ingredients, accords, { concentration: f.concentration, alcoholPricePerG }),
  }));

  const lowIds = new Set(low.map((i) => i.id));
  const stateOf = (i: Ingredient): CellState => (!lowIds.has(i.id) ? "ok" : i.stockG <= 0 ? "out" : "low");
  const shelfValue = shelf.reduce((s, i) => s + i.stockG * i.pricePerG, 0);
  const shelfUnpriced = shelf.filter((i) => i.stockG > 0 && !isPriced(i)).length;
  // The same list and the same sum Shopping opens on.
  const toBuy = toBuyList(ingredients, lowStockFloorG).length;
  const restock = restockCost(ingredients, lowStockFloorG);
  const outCount = low.filter((i) => i.stockG <= 0).length;

  const flagged = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio > 1)).length;
  const nearLimit = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio >= 0.8 && x.ratio <= 1)).length;

  // ── What needs you, worst first ──────────────────────────────────
  const alerts: Alert[] = [];
  const inLiveUse = new Map<string, string[]>();
  for (const { f, a } of analysed) {
    for (const x of a.ifra) {
      if (x.ratio < 0.8) continue;
      const ing = byId.get(x.ingredientId);
      alerts.push({
        kind: "review",
        rank: x.ratio > 1 ? 0 : 2,
        name: x.name,
        sub: `${f.name} · ${x.inProduct.toFixed(2)}% in product, limit ${x.limit}%`,
        family: ing?.family,
        state: "ok",
        figure: `${Math.round(x.ratio * 100)}%`,
        figureLabel: x.ratio > 1 ? "over limit" : "of limit",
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
        figure: String(a.unresolved.length),
        figureLabel: a.unresolved.length === 1 ? "line" : "lines",
        tone: "danger",
        href: `/formulas/${f.id}`,
      });
    for (const l of a.lines) {
      const users = inLiveUse.get(l.ingredient.id) ?? [];
      if (!users.includes(f.name)) inLiveUse.set(l.ingredient.id, [...users, f.name]);
    }
  }
  for (const i of low) {
    const users = inLiveUse.get(i.id);
    if (!users) continue;
    const out = i.stockG <= 0;
    alerts.push({
      kind: "order",
      rank: out ? 3 : 4,
      name: i.name,
      sub: `${cap(i.family)} · used in ${users.length === 1 ? users[0] : `${users.length} live formulas`}`,
      family: i.family,
      state: out ? "out" : "low",
      figure: out ? "0 g" : `${n1(i.stockG)} g`,
      figureLabel: out ? "out of stock" : "left",
      tone: out ? "danger" : "warn",
      href: `/shopping?material=${i.id}`,
    });
  }
  // A bottle past or near its retest date: smell it before trusting it in a batch.
  const now = Date.now();
  let retests = 0;
  for (const i of shelf) {
    if (!isRetestDue(i, retestWindowDays, now)) continue;
    retests++;
    const days = Math.ceil((new Date(i.expiryDate!).getTime() - now) / 86_400_000);
    const past = days <= 0;
    alerts.push({
      kind: "review",
      rank: past ? 2 : 5,
      name: i.name,
      sub: `${cap(i.family)} · retest ${past ? "was due" : "due"} ${i.expiryDate}${i.lotNumber ? ` · lot ${i.lotNumber}` : ""}`,
      family: i.family,
      state: stateOf(i),
      figure: past ? `${-days} d` : `${days} d`,
      figureLabel: past ? "past retest" : "to retest",
      tone: past ? "danger" : "warn",
      href: `/ingredients?open=${i.id}`,
    });
  }
  alerts.sort((x, y) => x.rank - y.rank || x.name.localeCompare(y.name));
  const of = (k: Alert["kind"]) => alerts.filter((x) => x.kind === k);
  const toOrder = of("order"), toReview = of("review"), toFix = of("fix");

  // ── One sentence for the page, one for the queue ─────────────────
  const outInUse = toOrder.filter((x) => x.state === "out").length;
  const headline = [
    flagged && `${flagged} live ${plural(flagged, "formula")} over an IFRA limit`,
    nearLimit && `${nearLimit} near a limit`,
    outInUse && `${outInUse} ${plural(outInUse, "material")} used in live formulas out of stock`,
  ].filter(Boolean).join("; ");
  const queueLine = [
    toReview.length - retests && `${toReview.length - retests} to review against IFRA`,
    retests && `${retests} to retest`,
    toFix.length && `${toFix.length} to fix`,
    toOrder.length && `${toOrder.length} to order for live formulas`,
  ].filter(Boolean).join(", ");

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
  const recent = [...analysed].sort((x, y) => +new Date(y.f.updatedAt) - +new Date(x.f.updatedAt)).slice(0, 5);
  // Only formulas priced in full: one with unpriced materials would pull the average down.
  const costs = analysed.filter(({ a }) => !a.unpriced).map(({ a }) => a.costPerGCompound).filter((v) => v > 0);
  const avgCost = costs.length ? costs.reduce((s, v) => s + v, 0) / costs.length : 0;

  const tab = (label: string, list: Alert[]) => ({
    id: label,
    label: <>{label} <span className="num text-mute">{list.length}</span></>,
    content: list.length ? <Queue alerts={list} /> : <p className="py-8 text-center text-dim">Nothing here.</p>,
  });

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-dim">{headline ? `${headline}.` : "Everything in live use is in stock and within IFRA limits."}</p>

      <MetricStrip label="How the bench stands">
        <Stat variant="cell" label="Above reorder" value={`${shelf.length - low.length} / ${shelf.length}`} sub={`${low.length} below · ${outCount} out`} />
        <Stat variant="cell" label="Restock estimate" value={costMoney(restock.cost, restock.unpriced, { decimals: 0 })} sub={`${toBuy} to buy${restock.unpriced ? ` · ${restock.unpriced} unpriced` : ""}`} />
        <Stat variant="cell" label="Shelf value" value={costMoney(shelfValue, shelfUnpriced, { decimals: 0 })} sub={shelfUnpriced ? `at purchase price · ${shelfUnpriced} unpriced` : "at purchase price"} />
        <Stat
          variant="cell"
          label="Live formulas within IFRA"
          value={`${live.length - flagged} / ${live.length}`}
          sub={`${flagged} over · ${nearLimit} near limit`}
          tone={flagged ? "danger" : "default"}
        />
      </MetricStrip>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_520px]">
        <section className="ov-card min-w-0 px-5 pb-4 pt-5 sm:px-6 sm:pt-6" aria-labelledby="needs-you">
          <Head
            id="needs-you"
            title={
              <span className="inline-flex items-center gap-2.5">
                <span>Needs you</span>
                <span className="m-glow-badge num inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium">
                  {alerts.length}
                </span>
              </span>
            }
            right="worst first"
          />
          {alerts.length === 0 ? (
            <p className="py-10 text-center text-dim">Everything in live use is in stock and within IFRA limits.</p>
          ) : (
            <>
              <p className="mb-3 mt-1 text-dim">{cap(queueLine)}.</p>
              <InspectorTabs
                label="Filter what needs you"
                tabs={[tab("All", alerts), tab("Order", toOrder), tab("Review", toReview), tab("Fix", toFix)]}
              />
            </>
          )}
        </section>

        <div className="grid min-w-0 content-start gap-4">
          <section className="ov-card min-w-0 p-5 sm:p-6" aria-labelledby="shelf-map">
            <Head id="shelf-map" title="The shelf, by family" right={`${shelf.length} materials · one cell each`} />
            <p className="mb-3 mt-1 text-dim">{shelfLine}</p>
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
          </section>

          <section className="ov-card min-w-0 p-5 sm:p-6" aria-labelledby="jump-back">
            <Head
              id="jump-back"
              title="Jump back in"
              right={<Link href="/formulas" className="hover:text-jade">All formulas</Link>}
            />
            <p className="mb-1 mt-1 text-dim">
              Recently changed. {costs.length
                ? <>The average fully priced formula costs <span className="num text-bright">{money(avgCost, { decimals: 2 })}</span> a gram.</>
                : "No live formula has a price for every material yet."}
            </p>
            <ul>
              {recent.map(({ f, a }) => (
                <li key={f.id} className="border-b border-ink-700 last:border-0">
                  <Link href={`/formulas/${f.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_120px_auto]">
                    <span className="truncate text-[14px] font-medium text-bright transition-colors group-hover:text-jade-dim">{f.name}</span>
                    <span className="order-3 col-span-2 sm:order-none sm:col-span-1"><PyramidBar pyramid={a.perceivedPyramid} height={7} /></span>
                    <span className="num whitespace-nowrap text-right text-[12.5px] text-dim">{costMoney(a.costPerGCompound, a.unpriced, { decimals: 2 })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ── Pieces ────────────────────────────────────────────────────────── */

type CellState = "ok" | "low" | "out";
type Alert = {
  kind: "order" | "review" | "fix";
  /** Lower is worse: over a limit, broken line, near a limit, out, low. */
  rank: number;
  name: string;
  sub: string;
  family?: string;
  state?: CellState;
  figure: string;
  figureLabel: string;
  tone: "danger" | "warn";
  href: string;
};

/** How many open items a list shows before "Show all". */
const QUEUE_SHOWN = 10;

const ACTION = { order: "Order", review: "Review", fix: "Fix" } as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, word: string) => (n === 1 ? word : `${word}s`);
const famColor = (family?: string) => (family ? `var(--color-fam-${family}, var(--color-mute))` : "var(--color-danger)");

function Head({ id, title, right }: { id: string; title: ReactNode; right: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="font-display text-[18px] font-medium tracking-[-0.01em] text-bright">{title}</h2>
      <span className="num text-[11px] text-mute">{right}</span>
    </div>
  );
}

function Queue({ alerts }: { alerts: Alert[] }) {
  return (
    <>
      <QueueRows alerts={alerts.slice(0, QUEUE_SHOWN)} primeFirst />
      {alerts.length > QUEUE_SHOWN && (
        <details className="group">
          <summary className="tap cursor-pointer list-none py-3 text-[12px] font-medium text-dim hover:text-bright [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show all {alerts.length}</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <QueueRows alerts={alerts.slice(QUEUE_SHOWN)} />
        </details>
      )}
    </>
  );
}

/** Each row is one link: the family swatch, what is wrong, how much, and the one thing to do. */
function QueueRows({ alerts, primeFirst = false }: { alerts: Alert[]; primeFirst?: boolean }) {
  return (
    <ol>
      {alerts.map((al, k) => {
        const primed = primeFirst && k === 0;
        return (
          <li key={`${al.kind}-${al.name}-${al.sub}`} className={primed ? "my-1.5" : "border-b border-ink-700/70 last:border-0"}>
            <Link
              href={al.href}
              className={`group grid grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-3 transition-all sm:grid-cols-[14px_minmax(0,1fr)_112px_80px] ${
                primed ? "m-bevel-raised rounded-[18px] px-3.5 py-3" : "py-2.5"
              }`}
            >
              <span className="atlas-swatch rounded-[3px]" data-s={al.state} style={{ "--c": famColor(al.family) } as CSSProperties} aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-medium leading-snug text-bright group-hover:text-jade-dim">{al.name}</span>
                <span className="block truncate text-[12px] text-mute">{al.sub}</span>
              </span>
              <span className="hidden text-right sm:block">
                <span className={`block text-[11px] ${al.tone === "danger" ? "text-danger" : "text-warn"}`}>{al.figureLabel}</span>
                <span className="num block text-bright">{al.figure}</span>
              </span>
              <span
                className={`justify-self-end rounded-full border px-3.5 py-1 text-[12px] font-medium transition-all active:scale-[0.98] ${
                  primed
                    ? "m-btn-pill-primary border-transparent"
                    : "m-bevel-raised border-transparent text-bright group-hover:brightness-105"
                }`}
              >
                {ACTION[al.kind]}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
