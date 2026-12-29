"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { FamilyTile, Icon } from "@/components/icons";
import { Button, IfraChip, LinkButton, MaybeLink, NoteTag, PageHeader, SearchInput, Segmented, SortTh, TableWrap, Td, Tr } from "@/components/ui";
import { PinBar } from "./PinBar";
import { useShowCount } from "./show-count";
import { useLastView } from "./compact-rows-store";
import { bucketActivity, PERIODS, type ActivityEvent, type Period } from "@/lib/activity";
import { shownAmount, shownCode } from "@/lib/currency";
import { useCan, type Can } from "@/components/bench-prefs";
import { n1, n2 } from "@/lib/format";

export type BenchAlert = {
  kind: "order" | "review" | "fix" | "batch";
  /** What sort of thing it is: IFRA, Stock, Retest, Batch, Broken line. */
  tag: string;
  /** Lower is worse: over a limit, broken line, near a limit, out, low. */
  rank: number;
  name: string;
  sub: string;
  figure: string;
  tone: "danger" | "warn";
  href: string;
  /** For stock: the level it is held against. */
  need?: string;
  /** For stock: another entry on the shelf that may be the same material. */
  twin?: { name: string; stock: string; by: "name" | "cas"; /** Left out for somebody who may not open Materials. */ href?: string };
};
export type BenchFormula = {
  id: string; name: string; version: number; concentration: number; status: string;
  cost: string; costPerG: number; lines: number; inStock: number;
  /** Highest share of any IFRA limit; null when no material in it has one. */
  ifra: number | null;
};
export type BenchMaterial = {
  id: string; name: string; cas: string | null; maker: string | null; family: string; note: string;
  dilution: number; stockG: number; levelG: number; low: boolean; pricePerG: number;
};

const ACTION = { order: "Order", review: "Review", fix: "Fix", batch: "Open batch" } as const;

/** The shelf goes with Materials and with Shopping. */
const seesShelf = (can: Can) => can("materials", "view") || can("shopping", "view");
/** What it means that nothing needs this person, as far as they can see. */
const allWell = (can: Can) =>
  !seesShelf(can) && !can("formulas", "view") ? "No batch is waiting to be bottled." : !seesShelf(can) ? "Every live formula is within its IFRA limits." : can("formulas", "view") ? "Everything in live use is in stock and within IFRA limits." : "Everything on the shelf is above its reorder level.";
/** Without Shopping, a low material opens as a material. */
const actionOf = (can: Can, a: BenchAlert) => (a.kind === "order" && !can("shopping", "view") ? "Open" : ACTION[a.kind]);

/** The viewer's own clock, to the minute. Null on the server, which cannot know it. */
const tick = (notify: () => void) => {
  const id = setInterval(notify, 15_000);
  return () => clearInterval(id);
};
const useNow = () => useSyncExternalStore<number | null>(tick, () => Math.floor(Date.now() / 60_000) * 60_000, () => null);

/**
 * The Bench: the shelf and recent activity in one card, then formulas and
 * materials beside what needs attention. `aside` is the shelf map and recent
 * work, drawn on the server.
 */
export function BenchOverview({ onHand, lowCount, outCount, ledger, near, over, retests, readyLots, events, alerts, formulas, materials, aside }: {
  onHand: number; lowCount: number; outCount: number; ledger: [string, string][];
  near: number; over: number; retests: number; readyLots: number;
  events: ActivityEvent[]; alerts: BenchAlert[]; formulas: BenchFormula[]; materials: BenchMaterial[]; aside: ReactNode;
}) {
  const now = useNow();
  const can = useCan();
  const seesFormulas = can("formulas", "view");
  const shelf = seesShelf(can);
  const needs = seesFormulas || shelf || can("production", "view");
  const [picked, setPeriod] = useState<Period | null>(null);
  // Opens on the shortest period with something in it, so the chart is not blank first thing.
  const period = picked ?? ((now && (Object.keys(PERIODS) as Period[]).find((p) => bucketActivity(events, p, now).total > 0)) || "today");
  const review = alerts.find((a) => a.kind === "review");
  const order = alerts.find((a) => a.kind === "order");
  const fix = alerts.some((a) => a.kind === "fix");
  const batch = !review && !order && !fix ? alerts.find((a) => a.kind === "batch") : undefined;
  const clock = now && new Date(now);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bench"
        // A long date, unseen, keeps the room until the browser knows the day, so nothing moves when it appears.
        middle={clock ? clock.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : <span className="invisible">Wednesday 30 September</span>}
        actions={
          <>
            {/* None is lit until the browser knows which one opens. */}
            <Segmented label="Activity period" options={PERIODS} value={now || picked ? period : null} onChange={setPeriod} />
            {needs && <a href="#needs-you" aria-label={`${alerts.length} things need you`} className="m-bevel-raised relative inline-grid h-9 w-9 place-items-center rounded-full text-bright">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {alerts.length > 0 && <span className="m-ember-dot absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full" />}
            </a>}
            {can("formulas", "edit") && <LinkButton href="/formulas?new=1" variant="primary">+ New formula</LinkButton>}
          </>
        }
      />

      <section className="ov-card space-y-3.5 px-5 py-4" aria-labelledby="activity">
        <Activity
          events={events} period={period} now={now}
          figures={shelf && (
            <div>
              <p className="text-[76px] font-extralight leading-[0.88] tracking-[-0.055em] text-bright">{onHand}</p>
              <p className="mt-3 text-[13px] leading-snug text-dim">
                materials in stock, {lowCount} below reorder{outCount ? `, ${outCount} of them out` : ""}
              </p>
            </div>
          )}
          ledger={ledger}
          side={
            <>
              <div className="grid grid-cols-2 gap-2 empty:hidden [&>:only-child]:col-span-2">
                {shelf && <Tile href={can("shopping", "view") ? "/shopping" : "/ingredients"} label="Out of stock" value={outCount} tone={outCount ? "text-danger" : ""} />}
                {seesFormulas && (over > 0
                  ? <Tile href="#needs-you" label="Over IFRA" value={over} tone="text-danger" />
                  : <Tile href="#needs-you" label="Near IFRA" value={near} tone={near ? "text-warn" : ""} />)}
                {can("materials", "view") && <Tile href="/ingredients" label="Retest due" value={retests} />}
                {can("production", "view") && <Tile href="/production" label="Ready lots" value={readyLots} />}
              </div>
              <QuickDilution />
            </>
          }
        />
        {needs && <div className="m-insight flex flex-wrap items-center gap-3.5 px-3.5 py-3">
          <span className="m-rail-capsule grid h-9 w-9 shrink-0 place-items-center !rounded-[12px] text-white" aria-hidden>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.5 5.2 4.8 9.5 10 10-5.2.5-9.5 4.8-10 10-.5-5.2-4.8-9.5-10-10 5.2-.5 9.5-4.8 10-10z" /></svg>
          </span>
          <p className="min-w-60 flex-1 text-[14px] leading-snug text-bright">
            {review && <><strong className="font-medium">{review.name}</strong> is at {review.figure}{review.tag === "IFRA" ? " of its IFRA limit" : " from its retest date"}: {review.sub}. </>}
            {order && <><strong className="font-medium">{order.name}</strong>: {order.figure} left, {seesFormulas || !order.need ? order.sub : `needs ${order.need}`}.</>}
            {!review && !order && (fix ? "A formula has a line to fix." : batch ? <><strong className="font-medium">{batch.name}</strong>: {batch.sub}.</> : allWell(can))}
          </p>
          <div className="flex gap-2">
            {review && <LinkButton href={review.href}>Review</LinkButton>}
            {order && <LinkButton href={order.href}>{actionOf(can, order)} →</LinkButton>}
            {batch && <LinkButton href={batch.href}>{actionOf(can, batch)} →</LinkButton>}
          </div>
        </div>}
      </section>

      {needs && (seesFormulas || can("materials", "view") ? (
        <div className="bench-split">
          <div className="grid min-w-0 gap-4">
            {seesFormulas && <Formulas rows={formulas} />}
            {can("materials", "view") && <Materials rows={materials} />}
          </div>
          <div className="grid min-w-0 gap-4">
            <NeedsYou alerts={alerts} />
            {aside}
          </div>
        </div>
      ) : (
        // Shopping alone: two cards, side by side.
        <div className="bench-split">
          <NeedsYou alerts={alerts} />
          {aside}
        </div>
      ))}
    </div>
  );
}

export function CardHead({ id, title, sub, right }: { id: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="text-[18px] font-medium tracking-[-0.01em] text-bright">{title}</h2>
        {sub && <p className="mt-1 text-[13px] text-dim">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

const CARD = "ov-card min-w-0 px-5 py-5 sm:px-6";

function Tile({ href, label, value, tone = "" }: { href: string; label: string; value: number; tone?: string }) {
  return (
    <Link href={href} className="m-tile block px-2.5 py-2 transition-colors">
      <span className="m-cap block !text-[11px] !tracking-[0.02em] text-mute">{label}</span>
      <span className={`mt-0.5 block text-[18px] leading-tight ${tone || "text-bright"}`}>{value}</span>
    </Link>
  );
}

function QuickDilution() {
  const [total, setTotal] = useState("10");
  const [pct, setPct] = useState("10");
  const t = Math.max(0, Number(total) || 0);
  const neat = (t * Math.min(100, Math.max(0, Number(pct) || 0))) / 100;
  return (
    <div className="border-t border-ink-700 pt-2.5">
      <p className="m-cap mb-2 text-[11px] text-mute">Quick dilution</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="!mb-0">Total (g)<input type="number" min="0" step="any" value={total} onChange={(e) => setTotal(e.target.value)} className="num mt-1" /></label>
        <label className="!mb-0">Target %<input type="number" min="0" max="100" step="any" value={pct} onChange={(e) => setPct(e.target.value)} className="num mt-1" /></label>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-[12px]" aria-live="polite">
        {([["Neat", neat], ["Solvent", t - neat]] as const).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 rounded-[10px] bg-(--m-well) px-2 py-1.5"><dt className="text-dim">{k}</dt><dd className="num text-bright">{n2(v)} g</dd></div>
        ))}
      </dl>
    </div>
  );
}

/* ── Activity ──────────────────────────────────────────────────────── */

const VIEWS = {
  dots: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Dots"><circle cx="6" cy="17" r="1.8" /><circle cx="12" cy="17" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="18" cy="17" r="1.8" /><circle cx="18" cy="12" r="1.8" /><circle cx="18" cy="7" r="1.8" /></svg>,
  line: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" role="img" aria-label="Line"><path d="M3 18c3 0 4-8 7-8s4 5 7 5 3-7 4-7" /></svg>,
  bars: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Bars"><rect x="4" y="12" width="4" height="8" rx="1" /><rect x="10" y="6" width="4" height="14" rx="1" /><rect x="16" y="10" width="4" height="10" rx="1" /></svg>,
};
const CHARTS = Object.keys(VIEWS) as (keyof typeof VIEWS)[];
const KINDS = { stock: "Stock moves", formula: "Formula edits", work: "Batches and evaluations" } as const;
const ROWS = 11;

function Activity({ events, period, now, figures, ledger, side }: {
  events: ActivityEvent[]; period: Period; now: number | null; figures: ReactNode; ledger: [string, string][]; side: ReactNode;
}) {
  const [view, setView] = useLastView("bench", CHARTS, "dots");
  const can = useCan();
  const work = [can("production", "view") && "batches", can("evaluations", "view") && "evaluations"].filter(Boolean).join(" and ");
  const kinds = { stock: seesShelf(can) && KINDS.stock, formula: can("formulas", "view") && KINDS.formula, work: work && work[0].toUpperCase() + work.slice(1) };
  const data = useMemo(() => (now ? bucketActivity(events, period, now) : null), [events, period, now]);
  const name = (t: number) => {
    const d = new Date(t);
    const hour = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return period === "today" ? hour : period === "7d" ? `${day} ${hour}` : day;
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <h2 id="activity" className="text-[18px] font-medium tracking-[-0.01em] text-bright">{seesShelf(can) ? "Shelf and activity" : "Activity"}</h2>
          <ul className="m-cap flex flex-wrap gap-x-3 gap-y-1 !tracking-[0.05em] text-[11px] text-mute">
            {(Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((k) => kinds[k]).map((k) => <li key={k} className="flex items-center gap-1.5"><i className="bench-key" data-k={k} />{kinds[k]}</li>)}
          </ul>
        </div>
        <div className="flex items-center gap-2.5">
          <Segmented label="Chart style" options={VIEWS} value={view} onChange={setView} />
          {can("materials", "view") && <LinkButton href="/ingredients">Open shelf →</LinkButton>}
        </div>
      </div>
      <div className="bench-hero">
        <div className="flex flex-col justify-between gap-4">
          <div>
            {figures}
            {/* Its room is kept until the browser has counted, so the card does not grow while loading. */}
            <p className={`mt-3 ${data ? "" : "invisible"}`}>
              <span className="m-glow-badge num inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium">
                {data?.total ?? 0} {data?.total === 1 ? "change" : "changes"} {period === "today" ? "today" : `in ${PERIODS[period]}`}
              </span>
            </p>
          </div>
          <dl>
            {[...ledger, ["Busiest", data?.peak ? name(data.peak.start) : "—"] as const].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2 border-t border-ink-700 py-1.5 text-[12.5px]"><dt className="text-dim">{k}</dt><dd className="num text-[12px] text-bright">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="m-inset relative flex min-h-[250px] flex-col overflow-hidden px-0 pb-2 pt-9">
          {data && <Chart data={data} view={view} name={name} />}
          {data && data.total === 0 && <p className="absolute inset-0 grid place-items-center text-[13px] text-dim">Nothing recorded {period === "today" ? "yet today" : "in this period"}.</p>}
        </div>
        <aside className="m-inset flex flex-col justify-between gap-3 p-3.5" aria-label="Bench at a glance">{side}</aside>
      </div>
    </>
  );
}

function Chart({ data, view, name }: { data: ReturnType<typeof bucketActivity>; view: keyof typeof VIEWS; name: (t: number) => string }) {
  const { buckets, max, nowIndex, total } = data;
  // Plays once, as the chart arrives; another period or style is simply shown, also while it plays.
  const shape = `${view} ${buckets.length}`;
  const [arriving, setArriving] = useState<string | null>(shape);
  if (arriving && arriving !== shape) setArriving(null);
  // One dot is one change until a column would pass the top.
  const per = Math.max(1, Math.ceil(max / ROWS));
  const n = buckets.length;
  // A label every 4 hours, every day (four buckets), or every 5 days.
  const step = n === 30 ? 5 : 4;
  const centre = (i: number) => ((i + 0.5) / n) * 100;
  // When the Now line passes a column: the inverse of its cubic ease-out.
  const passed = (i: number) => 1 - Math.cbrt(1 - Math.min(1, centre(i) / centre(nowIndex)));
  /** How tall a column's marks stand, so a short one takes as long to rise as a tall one. */
  const rise = (b: (typeof buckets)[number]) => {
    const marks = dots(b.counts, per).length;
    if (!b.total) return "0px";
    return view === "bars" ? `${100 - y(b.total)}%` : `calc(${marks * 8}px + ${(marks - 1) * 3}%)`;
  };
  const y = (v: number) => 100 - (v / Math.max(max, 1)) * 94;
  const pts = buckets.map((b, i) => [view === "line" ? (i / Math.max(n - 1, 1)) * 100 : centre(i), y(b.total)] as const);
  const line = pts
    .map((p, i) => {
      if (i === 0) return `M${p[0]} ${p[1]}`;
      const prev = pts[i - 1];
      const mx = (prev[0] + p[0]) / 2;
      return `C${mx} ${prev[1]}, ${mx} ${p[1]}, ${p[0]} ${p[1]}`;
    })
    .join("");
  const about = (b: (typeof buckets)[number]) =>
    `${name(b.start)}: ${b.total ? (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((k) => b.counts[k]).map((k) => `${b.counts[k]} ${KINDS[k].toLowerCase()}`).join(", ") : "nothing"}`;
  return (
    <>
      <div
        className={`bench-plot relative min-h-0 flex-1 ${arriving ? "is-arriving" : ""}`}
        style={{ "--now": `${centre(nowIndex)}%` } as CSSProperties}
        onAnimationEnd={(e) => e.animationName === "bench-now" && setArriving(null)}
        role="img" aria-label={total ? `${total} changes. ${buckets.filter((b) => b.total).map(about).join(". ")}` : "No changes recorded"}>
        <span className="bench-now pointer-events-none absolute inset-0">
          <span className="absolute inset-y-0 left-(--now) w-px bg-mute/60">
            <span className="m-btn-pill-primary num absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px]" style={{ left: 0 }}>Now</span>
            <span className="m-glow-pip absolute -bottom-1 -left-1 h-2 w-2 rounded-full" />
          </span>
        </span>
        {view === "line" && (
          <svg className="bench-ridge absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="benchRidgeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--m-accent)" stopOpacity="0.42" />
                <stop offset="100%" stopColor="var(--m-accent)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={`${line}L100 100L0 100Z`} fill="url(#benchRidgeGrad)" />
            <path d={line} fill="none" stroke="var(--color-bright)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
        )}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {buckets.map((b, i) => (
            <span key={b.start} title={about(b)} style={{ "--at": passed(i).toFixed(3), "--rise": rise(b) } as CSSProperties} className="bench-col flex h-full flex-col-reverse items-center gap-[3%] hover:bg-bright/5">
              {view === "dots" && dots(b.counts, per).map((k, i) => <i key={i} className="bench-key bench-dot" data-k={k} />)}
              {view === "bars" && b.total > 0 && <i className="w-3/5 max-w-4 rounded-t-[3px] bg-bright" style={{ height: `${100 - y(b.total)}%` } as CSSProperties} />}
            </span>
          ))}
        </div>
      </div>
      <div className="num mt-2 grid px-2.5 text-[11px] text-mute" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden>
        {buckets.map((b, i) => <span key={b.start} className={`flex overflow-visible whitespace-nowrap ${i ? "justify-center" : "justify-start"}`}>{i % step === 0 ? name(b.start).replace(/ \d\d:\d\d$/, "") : ""}</span>)}
      </div>
      {view === "dots" && per > 1 && <p className="num absolute right-3 top-2 text-[11px] text-mute">1 dot = up to {per}</p>}
    </>
  );
}

const dots = (c: Record<keyof typeof KINDS, number>, per: number) =>
  (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((k) => Array<keyof typeof KINDS>(Math.ceil(c[k] / per)).fill(k));

/* ── Lists ─────────────────────────────────────────────────────────── */

const compare = (a: string | number, b: string | number) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)));

const STAGES = { active: "Active", trial: "Trials", concept: "Concepts" } as const;
const stageOf = (status: string): keyof typeof STAGES => (status === "trial" || status === "concept" ? status : "active");

function Formulas({ rows }: { rows: BenchFormula[] }) {
  const count = (s: keyof typeof STAGES) => rows.filter((f) => stageOf(f.status) === s).length;
  const most = useShowCount("formulas");
  const keys = Object.keys(STAGES) as (keyof typeof STAGES)[];
  const [stage, setStage] = useState(() => keys.find((s) => count(s) > 0) ?? "active");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: "name" | "cost" | "stock" | "ifra"; desc: boolean }>({ key: "name", desc: false });
  const onSort = (k: typeof sort.key) => setSort((s) => ({ key: k, desc: s.key === k && !s.desc }));
  const value = (f: BenchFormula) => ({ name: f.name, cost: f.costPerG, stock: f.inStock / Math.max(f.lines, 1), ifra: f.ifra ?? -1 })[sort.key];
  const found = rows
    .filter((f) => stageOf(f.status) === stage && f.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => compare(value(a), value(b)) * (sort.desc ? -1 : 1));
  return (
    <section className={`${CARD} bench-formulas`} aria-labelledby="bench-formulas">
      <CardHead id="bench-formulas" title="Formulas" right={<LinkButton href="/formulas">All {rows.length} →</LinkButton>} />
      <div className="mb-3 flex gap-5 border-b border-ink-700" role="group" aria-label="Formula stage">
        {keys.map((s) => (
          <button key={s} type="button" aria-pressed={s === stage} onClick={() => setStage(s)} className={`-mb-px border-b-2 py-2 text-[14px] ${s === stage ? "border-bright font-medium text-bright" : "border-transparent text-dim hover:text-bright"}`}>
            {STAGES[s]} <span className="num text-[12px] text-mute">{count(s)}</span>
          </button>
        ))}
      </div>
      <div className="m-toolbar mb-2" style={{ padding: "8px 10px" }}>
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search formulas…" aria-label="Search formulas" containerClassName="min-w-40 flex-1" />
        <select aria-label="Sort formulas" value={sort.key} onChange={(e) => setSort({ key: e.target.value as typeof sort.key, desc: false })} className="!w-auto">
          <option value="name">Sort: Name</option><option value="cost">Sort: Cost / g</option><option value="stock">Sort: In stock</option><option value="ifra">Sort: IFRA</option>
        </select>
      </div>
      <PinBar title="Formulas" search={q} onSearch={setQ} placeholder="Search formulas…">
      <TableWrap fit>
        <thead><tr>
          <SortTh k="name" sort={sort.key} desc={sort.desc} onSort={onSort}>Formula</SortTh>
          <SortTh k="stock" sort={sort.key} desc={sort.desc} onSort={onSort}>In stock</SortTh>
          <SortTh k="ifra" sort={sort.key} desc={sort.desc} onSort={onSort} align="right">IFRA</SortTh>
        </tr></thead>
        <tbody>
          {found.slice(0, most).map((f) => (
            <Tr key={f.id}>
              <Td dense className="w-full max-w-0 !py-2.5">
                <Link href={`/formulas/${f.id}`} className="flex items-center gap-3">
                  <span className="m-bevel-raised grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-dim"><Icon name="formulas" /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium text-bright">{f.name}</span>
                    <span className="num block truncate text-[11.5px] text-mute">v{f.version} · {n1(f.concentration)}% · {f.cost}</span>
                  </span>
                </Link>
              </Td>
              <Td dense><StockTicks have={f.inStock} of={f.lines} /></Td>
              <Td dense align="right"><IfraChip ratio={f.ifra} /></Td>
            </Tr>
          ))}
        </tbody>
      </TableWrap>
      {found.length === 0 && <p className="py-6 text-center text-dim">{q ? "No matching formulas." : "None at this stage."}</p>}
      </PinBar>
    </section>
  );
}

/** Twenty ticks: the share of a formula's materials that are on the shelf. Any missing leaves at least one hollow. */
function StockTicks({ have, of }: { have: number; of: number }) {
  const full = of ? Math.floor((have / of) * 20) : 0;
  return (
    <span className="inline-flex items-center gap-[2px]" role="img" aria-label={`${have} of ${of} materials in stock`} title={`${have} of ${of} materials in stock`}>
      {Array.from({ length: 20 }, (_, i) => <i key={i} className={`h-[13px] w-[3px] rounded-[1px] ${i < full ? "bg-bright/80" : "border border-mute/60"}`} />)}
    </span>
  );
}

const NOTES = { all: "All", top: "Top", heart: "Heart", base: "Base" } as const;

function Materials({ rows }: { rows: BenchMaterial[] }) {
  const [q, setQ] = useState("");
  const [note, setNote] = useState<keyof typeof NOTES>("all");
  const [sort, setSort] = useState<{ key: "name" | "note" | "stockG" | "pricePerG"; desc: boolean }>({ key: "name", desc: false });
  const onSort = (k: typeof sort.key) => setSort((s) => ({ key: k, desc: s.key === k && !s.desc }));
  const needle = q.trim().toLowerCase();
  const found = rows
    .filter((m) => (note === "all" || m.note === note) && `${m.name} ${m.cas ?? ""} ${m.maker ?? ""} ${m.family}`.toLowerCase().includes(needle))
    .sort((a, b) => compare(a[sort.key], b[sort.key]) * (sort.desc ? -1 : 1));
  const shown = found.slice(0, useShowCount("materials"));
  return (
    <section className={`${CARD} bench-materials`} aria-labelledby="bench-materials">
      <CardHead
        id="bench-materials"
        title={<span className="inline-flex items-center gap-2.5">Materials <span className="num rounded-[8px] border border-ink-700 bg-ink-850 px-2 py-0.5 text-[11px] font-normal text-dim">{shown.length} of {found.length}</span></span>}
        right={<LinkButton href="/ingredients">All {rows.length} →</LinkButton>}
      />
      <div className="m-toolbar mb-2" style={{ padding: "8px 10px" }}>
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search materials, CAS, maker…" aria-label="Search materials" containerClassName="min-w-40 flex-1" />
        <Segmented label="Note" options={NOTES} value={note} onChange={setNote} />
      </div>
      <PinBar title="Materials" search={q} onSearch={setQ} placeholder="Search materials, CAS, maker…">
      <TableWrap fit>
        <thead><tr>
          <SortTh k="name" sort={sort.key} desc={sort.desc} onSort={onSort}>Material</SortTh>
          <SortTh k="note" sort={sort.key} desc={sort.desc} onSort={onSort}>Note</SortTh>
          <SortTh k="stockG" sort={sort.key} desc={sort.desc} onSort={onSort}>Stock</SortTh>
          <SortTh k="pricePerG" sort={sort.key} desc={sort.desc} onSort={onSort} align="right">{shownCode()}/g</SortTh>
        </tr></thead>
        <tbody>
          {shown.map((m) => (
            <Tr key={m.id}>
              <Td dense className="w-full max-w-0 !py-2.5">
                <Link href={`/ingredients?open=${m.id}`} className="flex items-center gap-3">
                  <FamilyTile family={m.family} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium text-bright">{m.name}</span>
                    <span className="num block truncate text-[11.5px] text-mute">{[m.cas, m.family, m.dilution >= 100 ? "Neat" : `${m.dilution}%`].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </Td>
              <Td dense><NoteTag note={m.note} /></Td>
              <Td dense className="min-w-[120px]">
                <span className={`num mb-1 block text-[11.5px] ${m.stockG <= 0 ? "text-danger" : "text-bright"}`}>{n1(m.stockG)} g</span>
                <span className="m-bar block h-1.5 overflow-hidden rounded-full bg-ink-800">
                  <span className={`block h-full rounded-full ${m.low ? "bg-accent" : "bg-dim"}`} style={{ width: `${Math.min(100, (m.stockG / Math.max(m.levelG * 2, 1)) * 100)}%` }} />
                </span>
              </Td>
              <Td dense align="right" mono>{m.pricePerG > 0 ? <span data-money>{shownAmount(m.pricePerG)}</span> : "—"}</Td>
            </Tr>
          ))}
        </tbody>
      </TableWrap>
      {found.length === 0 && <p className="py-6 text-center text-dim">No matching materials.</p>}
      </PinBar>
    </section>
  );
}

/* ── Needs you ─────────────────────────────────────────────────────── */

const keyOf = (a: BenchAlert) => `${a.kind}-${a.name}-${a.sub}-${a.href}`;

function NeedsYou({ alerts }: { alerts: BenchAlert[] }) {
  // Put off for this visit only: the item goes to the back and is still counted.
  const [later, setLater] = useState<string[]>([]);
  const [picked, setPage] = useState(1);
  const perPage = useShowCount("needs");
  const can = useCan();
  const queue = [...alerts.filter((a) => !later.includes(keyOf(a))), ...later.flatMap((k) => alerts.filter((a) => keyOf(a) === k))];
  const pages = Math.max(1, Math.ceil(queue.length / perPage));
  // The list can get shorter while a later page is open.
  const page = Math.min(picked, pages);
  const shown = queue.slice((page - 1) * perPage, page * perPage);
  return (
    <section className={`${CARD} scroll-mt-20`} aria-labelledby="needs-you">
      <CardHead
        id="needs-you"
        title={<span className="inline-flex items-center gap-2.5">Needs you <span className="m-glow-badge num inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11px]">{alerts.length}</span></span>}
        right={can("shopping", "view") && <LinkButton href="/shopping">Open shopping →</LinkButton>}
      />
      {alerts.length === 0 && <p className="py-8 text-center text-dim">{allWell(can)}</p>}
      {/* One height for every page, so the buttons stay put. A rare longer page scrolls.
          The first item has buttons, so one or two items need a little more each. */}
      <ol className={`flex flex-col gap-3 ${pages > 1 ? "overflow-y-auto" : ""}`} style={pages > 1 ? { height: `${Math.max(perPage * 9, perPage * 6 + 7)}rem` } : undefined}>
        {shown.map((a, i) => (
          <li key={keyOf(a)} className={`shrink-0 ${shown.length === perPage ? "grow" : ""} ${i === 0 ? "m-bevel-raised rounded-[20px]" : "m-queued m-hatch"}`}>
            <div className="px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="num rounded-[8px] border border-ink-700 bg-ink-850 px-2 py-0.5 text-[11px] text-dim">{a.tag}</span>
                <span className={`num text-[11.5px] ${a.tone === "danger" ? "text-danger" : "text-warn"}`}>{a.figure}{a.need && ` left, needs ${a.need}`}</span>
              </div>
              <h3 className="mt-2 text-[15px] font-medium leading-snug text-bright">
                {i === 0 ? a.name : <Link href={a.href} className="hover:text-jade-dim">{a.name}</Link>}
              </h3>
              <p className="mt-1 text-[13px] text-dim">{a.sub}</p>
              {a.twin && (
                <p className="mt-1 text-[13px] text-dim">
                  You have {a.twin.stock} of <MaybeLink href={a.twin.href} className={`font-medium text-bright ${a.twin.href ? "underline underline-offset-2" : ""}`}>{a.twin.name}</MaybeLink>{a.twin.by === "cas" && ", with the same CAS number"}. Is it the same material?
                </p>
              )}
              {i === 0 && (
                <div className="mt-3 flex gap-2">
                  <LinkButton href={a.href}>{actionOf(can, a)}</LinkButton>
                  {queue.length > 1 && (
                    <button type="button" onClick={() => setLater((l) => [...l.filter((k) => k !== keyOf(a)), keyOf(a)])} className="m-btn-sec m-bevel-raised rounded-full px-3.5 py-1.5 text-[12px] font-medium text-bright">Later</button>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      {pages > 1 && (
        <nav aria-label="Needs you pages" className="mt-3 flex items-center justify-center gap-3 text-xs">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
          <span aria-live="polite" className="text-bright">Page {page} of {pages}</span>
          <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </section>
  );
}
