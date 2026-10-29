import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { StatusTag } from "@/components/ui";
import { BalanceBar, Card, Figure, Gauge, ThinBars, Tile } from "@/components/glass";
import { analyseFormula } from "@/lib/calc";
import { money } from "@/lib/currency";
import type { Accord, Formula, Ingredient } from "@/db/schema";

/**
 * The top of the bench: figures, what needs doing first, stock and IFRA
 * gauges, cost spread, families, recent formulas and an attention list.
 * `ingredients`, `accords` and `formulas` include deleted rows so lines still
 * resolve; `low` is the shared reorder list, so "low" means the same here as
 * on Shopping.
 */
export function BenchDashboard({ ingredients, accords, formulas, alcoholPricePerG, low }: {
  ingredients: Ingredient[]; accords: Accord[]; formulas: Omit<Formula, "imageUrl">[]; alcoholPricePerG: number; low: Ingredient[];
}) {
  const shelf = ingredients.filter((i) => !i.deletedAt && !i.archived && i.owned);
  const live = formulas.filter((f) => !f.deletedAt && f.status !== "archived");
  const liveAccords = accords.filter((a) => !a.deletedAt);
  const analysed = live.map((f) => ({
    f,
    a: analyseFormula(f.components, ingredients, accords, {
      concentration: f.concentration,
      alcoholPricePerG,
    }),
  }));

  const shelfValue = shelf.reduce((s, i) => s + i.stockG * i.pricePerG, 0);
  const restock = low.reduce((s, i) => s + Math.max(i.reorderG * 2 - i.stockG, 0) * i.pricePerG, 0);
  const stockHealth = shelf.length ? ((shelf.length - low.length) / shelf.length) * 100 : 0;

  const flagged = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio > 1)).length;
  const nearLimit = analysed.filter(({ a }) => a.ifra.some((x) => x.ratio >= 0.8 && x.ratio <= 1)).length;
  const compliance = live.length ? ((live.length - flagged) / live.length) * 100 : 100;

  // ── Attention timeline ───────────────────────────────────────────
  type Alert = { tone: "danger" | "warn"; icon: IconName; title: string; sub: string; href: string };
  const alerts: Alert[] = [];
  const inLiveUse = new Map<string, string>();
  for (const { f, a } of analysed) {
    for (const x of a.ifra) {
      if (x.ratio >= 0.8)
        alerts.push({
          tone: x.ratio > 1 ? "danger" : "warn",
          icon: "evaluations",
          title: `${x.name} at ${Math.round(x.ratio * 100)}% of IFRA limit`,
          sub: f.name,
          href: `/formulas/${f.id}`,
        });
    }
    if (a.unresolved.length)
      alerts.push({ tone: "danger", icon: "formulas", title: "Line points at a deleted material", sub: f.name, href: `/formulas/${f.id}` });
    for (const l of a.lines) if (!inLiveUse.has(l.ingredient.id)) inLiveUse.set(l.ingredient.id, f.name);
  }
  for (const i of low) {
    const usedBy = inLiveUse.get(i.id);
    if (usedBy)
      alerts.push({
        tone: i.stockG <= 0 ? "danger" : "warn",
        icon: "shopping",
        title: `${i.name} ${i.stockG <= 0 ? "out of stock" : `down to ${i.stockG.toFixed(1)} g`}`,
        sub: `Used in ${usedBy}`,
        href: "/shopping",
      });
  }
  alerts.sort((x, y) => (x.tone === y.tone ? 0 : x.tone === "danger" ? -1 : 1));

  // ── Cost spread: every live formula, cheapest to dearest ─────────
  const costs = analysed
    .map(({ f, a }) => ({ id: f.id, name: f.name, v: a.costPerGCompound }))
    .filter((c) => c.v > 0)
    .sort((x, y) => x.v - y.v);
  const avgCost = costs.length ? costs.reduce((s, c) => s + c.v, 0) / costs.length : 0;

  // ── Families ─────────────────────────────────────────────────────
  const familyCount = new Map<string, number>();
  for (const i of shelf) familyCount.set(i.family, (familyCount.get(i.family) ?? 0) + 1);
  const families = [...familyCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);

  const recent = [...analysed]
    .sort((x, y) => +new Date(y.f.updatedAt) - +new Date(x.f.updatedAt))
    .slice(0, 7);
  const noteCount = (n: string) => shelf.filter((i) => i.note === n).length;

  return (
    <div className="space-y-5">

      {/* ── Figures ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Figure label="Materials on the shelf" value={String(shelf.length)} note={`${low.length} below reorder`} tone="warn" icon="materials" href="/ingredients" />
        <Figure label="Live formulas" value={String(live.length)} note={`${liveAccords.length} accords`} icon="formulas" href="/formulas" />
        <Figure label="Shelf value" value={money(shelfValue, { decimals: 0 })} note="at purchase price" icon="production" href="/ingredients" />
        <Figure label="Restock estimate" value={money(restock, { decimals: 0 })} note={`${low.length} materials`} tone="warn" icon="shopping" href="/shopping" />
      </div>

      {/* ── Welcome, stock health, compliance ───────────────────── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="ov-hero relative min-h-[260px] overflow-hidden xl:col-span-6">
          <FlaskArt />
          <div className="relative flex h-full flex-col p-7 sm:max-w-[66%]">
            <p className="text-dim">Welcome back</p>
            <h2 className="mt-1 font-display text-[34px] leading-tight text-bright">The atelier today</h2>
            <p className="mt-3 text-[14px] leading-relaxed text-dim">
              {alerts.length
                ? `${alerts.length} things need you, starting with ${alerts[0].title.toLowerCase()}.`
                : "Everything is in stock and within IFRA limits."}
            </p>
            <Link href={alerts.length ? alerts[0].href : "/formulas"} className="mt-auto pt-6 font-medium text-jade hover:underline">
              {alerts.length ? "Start with the first one" : "Open formulas"}
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col p-6 xl:col-span-3">
          <h2 className="text-[17px] font-semibold text-bright">Stock health</h2>
          <p className="text-dim">Materials above reorder point</p>
          <div className="relative mx-auto mt-4 w-[190px]">
            <Gauge value={stockHealth} color="var(--color-jade)" />
            <div className="absolute inset-x-0 top-[38%] text-center">
              <div className="num text-[34px] font-medium leading-none text-bright">{Math.round(stockHealth)}%</div>
              <div className="mt-1 text-[12px] text-mute">{shelf.length - low.length} of {shelf.length}</div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col p-6 xl:col-span-3">
          <h2 className="text-[17px] font-semibold text-bright">IFRA compliance</h2>
          <p className="text-dim">Live formulas within limits</p>
          <div className="mt-4 grid flex-1 grid-cols-[auto_1fr] items-center gap-4">
            <div className="space-y-3">
              <Tile label="Over limit" value={flagged} tone={flagged ? "danger" : undefined} />
              <Tile label="Near limit" value={nearLimit} tone={nearLimit ? "warn" : undefined} />
            </div>
            <div className="relative">
              <Gauge value={compliance} color={flagged ? "var(--color-danger)" : "var(--color-jade)"} />
              <div className="absolute inset-x-0 top-[36%] text-center">
                <div className="num text-[26px] font-medium leading-none text-bright">{Math.round(compliance)}%</div>
                <div className="mt-1 text-[11px] text-mute">compliant</div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* ── Growth and families ─────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="p-6 xl:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-semibold text-bright">Cost per gram</h2>
              <p className="text-dim">
                {costs.length} formulas, cheapest to dearest. Average{" "}
                <span className="num font-medium text-jade">{money(avgCost, { decimals: 2 })}</span>
              </p>
            </div>
            {costs.length > 0 && (
              <Link href={`/formulas/${costs[costs.length - 1].id}`} className="text-[12px] text-dim hover:text-jade">
                Dearest: <span className="text-bright">{costs[costs.length - 1].name}</span>
              </Link>
            )}
          </div>
          <CostCurve costs={costs} avg={avgCost} />
        </Card>

        <Card className="flex flex-col p-5 xl:col-span-5">
          <div className="ov-inset rounded-2xl px-4 pb-3 pt-5">
            <ThinBars data={families} />
          </div>
          <h2 className="mt-5 text-[17px] font-semibold text-bright">Odour families</h2>
          <p className="text-dim">{familyCount.size} families across the shelf</p>
          <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Mini icon="materials" label="Top" value={noteCount("top")} of={shelf.length} color="var(--color-top)" />
            <Mini icon="materials" label="Heart" value={noteCount("heart")} of={shelf.length} color="var(--color-heart)" />
            <Mini icon="materials" label="Base" value={noteCount("base")} of={shelf.length} color="var(--color-base)" />
            <Mini icon="accords" label="Accords" value={liveAccords.length} of={Math.max(liveAccords.length, 20)} color="var(--color-jade)" />
          </div>
        </Card>
      </div>

      {/* ── Formulas table and attention timeline ───────────────── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="min-w-0 p-6 xl:col-span-8">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-bright">Formulas</h2>
              <p className="text-dim">Most recently changed</p>
            </div>
            <Link href="/formulas" className="text-[12px] text-dim hover:text-jade">All formulas</Link>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead>
                <tr className="border-b border-white/5 text-left text-[11px] text-mute">
                  <th className="py-2 font-medium">Formula</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Lines</th>
                  <th className="py-2 text-right font-medium">Cost per g</th>
                  <th className="w-[160px] py-2 pl-6 font-medium">Top, heart, base</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(({ f, a }, ri) => (
                  <tr key={f.id} className="border-b border-white/5 last:border-0">
                    <td className="max-w-[260px] py-3">
                      <Link href={`/formulas/${f.id}`} className="block truncate font-medium text-bright hover:text-jade">{f.name}</Link>
                    </td>
                    <td className="py-3"><StatusTag status={f.status} /></td>
                    <td className="num py-3 text-right text-dim">{a.lines.length}</td>
                    <td className="num py-3 text-right text-bright">{money(a.costPerGCompound, { decimals: 2 })}</td>
                    <td className="py-3 pl-6"><BalanceBar pyramid={a.perceivedPyramid} delay={600 + ri * 70} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="min-w-0 p-6 xl:col-span-4">
          <h2 className="text-[17px] font-semibold text-bright">Needs attention</h2>
          <p className="text-dim">
            <span className={alerts.length ? "font-medium text-warn" : "font-medium text-ok"}>{alerts.length}</span>{" "}
            {alerts.length === 1 ? "item" : "items"} open
          </p>
          {alerts.length === 0 ? (
            <p className="mt-6 text-dim">Nothing pressing right now.</p>
          ) : (
            <ol className="relative mt-5 max-h-[340px] space-y-4 overflow-y-auto pr-1">
              {alerts.slice(0, 20).map((al, k) => (
                <li key={k} className="relative flex gap-3">
                  {k < Math.min(alerts.length, 20) - 1 && (
                    <span aria-hidden className="absolute left-[13px] top-8 h-[calc(100%-12px)] w-px bg-white/10" />
                  )}
                  <span
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                    style={{
                      color: al.tone === "danger" ? "var(--color-danger)" : "var(--color-warn)",
                      background: al.tone === "danger" ? "rgb(248 81 73 / 0.12)" : "rgb(210 153 34 / 0.12)",
                    }}
                  >
                    <Icon name={al.icon} width={14} height={14} />
                  </span>
                  <Link href={al.href} className="min-w-0 group">
                    <div className="truncate font-medium text-bright group-hover:text-jade">{al.title}</div>
                    <div className="truncate text-[11px] text-mute">{al.sub}</div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ── Pieces ────────────────────────────────────────────────────────── */





function CostCurve({ costs, avg }: { costs: { name: string; v: number }[]; avg: number }) {
  if (costs.length < 2) return <p className="mt-6 text-dim">Cost a couple of formulas to see the spread.</p>;
  const W = 640, H = 240, L = 44, R = 8, T = 12, B = 20;
  const max = Math.max(...costs.map((c) => c.v)) * 1.1;
  const x = (k: number) => L + (k / (costs.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  // Smooth curve: each segment bends through the horizontal midpoint.
  const line = costs.reduce((d, c, k) => {
    if (k === 0) return `M${x(0)},${y(c.v)}`;
    const cx = (x(k - 1) + x(k)) / 2;
    return `${d} C${cx},${y(costs[k - 1].v)} ${cx},${y(c.v)} ${x(k)},${y(c.v)}`;
  }, "");
  const area = `${line} L${x(costs.length - 1)},${H - B} L${x(0)},${H - B} Z`;
  const ticks = [0, max / 2, max].map((t) => Math.round(t * 100) / 100);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label="Cost per gram of each formula, sorted">
      <defs>
        <linearGradient id="ov-g1" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-jade)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--color-jade)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="rgb(255 255 255 / 0.06)" strokeDasharray="4 6" />
          <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-mute)">{t.toFixed(2)}</text>
        </g>
      ))}
      <g className="bar-in">
        <path d={area} fill="url(#ov-g1)" />
        <path d={line} fill="none" stroke="var(--color-jade)" strokeWidth="2.5" />
        {costs.map((c, k) => (
          <circle key={k} cx={x(k)} cy={y(c.v)} r="9" fill="transparent">
            <title>{`${c.name}: AED ${c.v.toFixed(2)}/g`}</title>
          </circle>
        ))}
      </g>
      <line x1={L} x2={W - R} y1={y(avg)} y2={y(avg)} stroke="var(--color-dim)" strokeDasharray="2 4" />
      <text x={W - R} y={y(avg) - 6} textAnchor="end" fontSize="11" fill="var(--color-dim)">average</text>
    </svg>
  );
}


function Mini({ icon, label, value, of, color }: { icon: IconName; label: string; value: number; of: number; color: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[12px] text-dim">
        <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: color, color: "var(--color-ink-950)" }}>
          <Icon name={icon} width={13} height={13} />
        </span>
        {label}
      </div>
      <div className="num mt-1.5 text-lg font-medium text-bright">{value}</div>
      <div className="mt-1 h-[3px] rounded-full bg-white/10">
        <div className="bar-in h-full rounded-full" style={{ width: `${of ? Math.min(100, (value / of) * 100) : 0}%`, background: color }} />
      </div>
    </div>
  );
}


/** Decorative glowing flask for the welcome card. */
function FlaskArt() {
  return (
    <svg aria-hidden viewBox="0 0 300 300" className="ov-flask pointer-events-none absolute -right-4 top-0 hidden h-full sm:block">
      <defs>
        <radialGradient id="ov-glow" cx="50%" cy="62%" r="50%">
          <stop offset="0" stopColor="var(--color-base)" stopOpacity="0.35" />
          <stop offset="0.6" stopColor="var(--color-base)" stopOpacity="0.1" />
          <stop offset="1" stopColor="var(--color-base)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ov-liquid" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-base)" stopOpacity="0.85" />
          <stop offset="1" stopColor="var(--color-jade)" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle cx="150" cy="180" r="150" fill="url(#ov-glow)" />
      <path d="M128 40h44M134 40v70L80 220a22 22 0 0 0 20 32h100a22 22 0 0 0 20-32l-54-110V40"
        fill="none" stroke="rgb(255 255 255 / 0.55)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M104 172h92l26 50a20 20 0 0 1-18 28H96a20 20 0 0 1-18-28z" fill="url(#ov-liquid)" opacity="0.8" />
      <circle cx="132" cy="205" r="5" fill="white" opacity="0.5" />
      <circle cx="160" cy="190" r="3" fill="white" opacity="0.4" />
      <circle cx="170" cy="220" r="4" fill="white" opacity="0.35" />
    </svg>
  );
}
