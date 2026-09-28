"use client";

import { useMemo, useState } from "react";
import type { FormulaAnalysis } from "@/lib/calc";
import { temporalArc } from "@/lib/calc";
import { Panel } from "./ui";
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip } from 'recharts';
import { Tooltip } from "./Tooltip";
import { labelize, n1 } from "@/lib/format";

/** Validated categorical steps — see --color-mark-* in globals.css. */
const MARK = {
  top: "var(--color-mark-top)",
  heart: "var(--color-mark-heart)",
  base: "var(--color-mark-base)",
} as const;

const POSITIONS = ["top", "heart", "base"] as const;
type Position = (typeof POSITIONS)[number];

function Legend({ active }: { active?: Position | null }) {
  return (
    <div className="flex flex-wrap gap-3">
      {POSITIONS.map((p) => (
        <span
          key={p}
          className={`flex items-center gap-1.5 text-[10px] uppercase tracking-wide transition-opacity ${
            active && active !== p ? "opacity-40" : ""
          } text-dim`}
        >
          <i
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: MARK[p] }}
            aria-hidden
          />
          {p}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ pyramid balance */


export function BalanceBar({
  label,
  values,
}: {
  label: string;
  values: Record<Position, number>;
}) {
  const data = [{
    name: 'Balance',
    top: values.top,
    heart: values.heart,
    base: values.base,
  }];

  return (
    <div className="mb-2">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-wide text-mute">{label}</span>
        <span className="num text-[10px] text-mute">
          {POSITIONS.map((p) => n1(values[p])).join(" / ")}
        </span>
      </div>
      <div className="h-6 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={data}
            stackOffset="expand"
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          >
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" hide />
            <RechartsTooltip 
              cursor={{fill: 'transparent'}}
              contentStyle={{ backgroundColor: 'var(--color-ink-900)', border: '1px solid var(--color-ink-700)', borderRadius: '4px', fontSize: '11px', color: 'var(--color-bright)', padding: '4px 8px' }}
              itemStyle={{ color: 'var(--color-bright)', padding: 0 }}
              formatter={(value: any, name: any) => [`${n1(value)}%`, labelize(name)]}
            />
            {POSITIONS.map((p) => (
              <Bar key={p} dataKey={p} stackId="a" fill={MARK[p]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function verdict(mass: Record<Position, number>) {
  const { top, base } = mass;
  if (top > 55) return "Top-heavy — bright opening, but it may collapse early.";
  if (base > 55) return "Base-heavy — slow to open, long on the skin.";
  if (Math.abs(top - base) < 12) return "Evenly balanced across the arc.";
  return top > base ? "Leans fresh." : "Leans deep.";
}

/* -------------------------------------------------------------- odour profile */

/**
 * Families as a ring.
 *
 * A donut wants few slices, and a formula can touch a dozen families, so the
 * tail is gathered into one "other" slice and the legend carries the figures.
 * The ring answers "what is this built from"; the legend answers "how much".
 */
const SLICE_COLOURS = [
  "var(--color-mark-heart)",
  "var(--color-mark-top)",
  "var(--color-mark-base)",
  "var(--color-gold)",
  "color-mix(in oklab, var(--color-mark-top) 55%, var(--color-mark-base))",
  "color-mix(in oklab, var(--color-mark-heart) 50%, var(--color-mark-base))",
];
const OTHER_COLOUR = "var(--color-ink-600)";
const TOP_SLICES = 6;


export function OdourProfile({ families }: { families: { family: string; pct: number }[] }) {
  if (families.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

  const ranked = [...families].sort((a, b) => b.pct - a.pct);
  const head = ranked.slice(0, TOP_SLICES);
  const tail = ranked.slice(TOP_SLICES);
  const tailPct = tail.reduce((sum, f) => sum + f.pct, 0);

  const data = [
    ...head.map((f, i) => ({
      name: labelize(f.family),
      value: f.pct,
      color: SLICE_COLOURS[i % SLICE_COLOURS.length],
    })),
    ...(tailPct > 0
      ? [{ name: `${tail.length} more`, value: tailPct, color: OTHER_COLOUR }]
      : []),
  ];

  return (
    <div className="flex items-center h-[160px] p-2">
      <div className="w-1/2 h-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              innerRadius="65%"
              outerRadius="90%"
              paddingAngle={2}
              dataKey="value"
              stroke="none"
              isAnimationActive={true}
              animationDuration={800}
              animationEasing="ease-out"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <RechartsTooltip 
              contentStyle={{ backgroundColor: 'var(--color-ink-900)', border: '1px solid var(--color-ink-700)', borderRadius: '4px', fontSize: '11px', color: 'var(--color-bright)' }}
              itemStyle={{ color: 'var(--color-bright)' }}
              formatter={(value: any) => [`${n1(value)}%`, 'Share']}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
           <span className="text-[12px] font-medium text-bright">{data[0]?.name}</span>
           <span className="text-[10px] font-mono text-mute">{n1(data[0]?.value)}%</span>
        </div>
      </div>
      <div className="w-1/2 flex flex-col justify-center gap-1.5 pl-2 overflow-y-auto">
        {data.map((entry, i) => (
          <div key={entry.name} className="flex items-center gap-2 text-[10px]">
             <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: entry.color }} />
             <span className="text-bright truncate flex-1">{entry.name}</span>
             <span className="text-mute font-mono">{n1(entry.value)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}


/* ---------------------------------------------------------------- temporal arc */

const FAMILY_COLORS: Record<string, string> = {
  citrus: "#facc15",
  floral: "#f43f5e",
  green: "#22c55e",
  herbal: "#10b981",
  spicy: "#f97316",
  woody: "#bb8639",
  resinous: "#b45309",
  balsamic: "#d97706",
  amber: "#eab308",
  musk: "#a855f7",
  animalic: "#78350f",
  gourmand: "#fb923c",
  aldehydic: "#38bdf8",
  marine: "#06b6d4",
  earthy: "#854d0e",
  fruity: "#ec4899",
  leather: "#92400e",
  tobacco: "#ca8a04",
  other: "#64748b",
};

const FAMILY_PALETTE = [
  "#38bdf8", "#f43f5e", "#bb8639", "#22c55e", "#a855f7", "#f97316", "#facc15", "#06b6d4"
];

function TemporalArcChart({ analysis }: { analysis: FormulaAnalysis }) {
  const arc = useMemo(() => temporalArc(analysis), [analysis]);
  const [hover, setHover] = useState<number | null>(null);
  const [hoverFamily, setHoverFamily] = useState<string | null>(null);

  const W = 560;
  const H = 190;
  const PAD = { l: 30, r: 12, t: 10, b: 24 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  if (arc.points.length === 0 || analysis.lines.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

  const lo = Math.log(arc.tMin);
  const span = Math.log(arc.horizon) - lo;
  const x = (h: number) => PAD.l + ((Math.log(Math.max(h, arc.tMin)) - lo) / span) * plotW;
  const y = (v: number) => PAD.t + plotH - (v / 100) * plotH;

  const families = arc.topFamilies && arc.topFamilies.length > 0 ? arc.topFamilies : [];

  const familyPath = (fam: string) =>
    arc.points
      .map((p, i) => {
        const v = p.families?.[fam] ?? 0;
        return `${i === 0 ? "M" : "L"}${x(p.hour).toFixed(1)},${y(v).toFixed(1)}`;
      })
      .join(" ");

  const totalPath = arc.points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.hour).toFixed(1)},${y(p.total).toFixed(1)}`)
    .join(" ");

  const TICKS: { h: number; label: string }[] = [
    { h: 0.25, label: "15m" },
    { h: 1, label: "1h" },
    { h: 4, label: "4h" },
    { h: 12, label: "12h" },
    { h: 24, label: "1d" },
    { h: 72, label: "3d" },
    { h: 168, label: "7d" },
    { h: 336, label: "14d" },
  ];
  const ticks = TICKS.filter((t) => t.h >= arc.tMin && t.h <= arc.horizon);

  const active = hover != null ? arc.points[hover] : null;

  return (
    <div className="flex h-full flex-col px-3 py-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="min-h-0 w-full flex-1 cursor-crosshair"
        role="img"
        aria-label="Perceived intensity of each material family over time"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const frac = Math.min(1, Math.max(0, (px - PAD.l) / plotW));
          setHover(Math.round(frac * (arc.points.length - 1)));
        }}
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <line
            key={v}
            x1={PAD.l}
            x2={W - PAD.r}
            y1={y(v)}
            y2={y(v)}
            stroke="var(--color-ink-800)"
            strokeWidth="1"
          />
        ))}
        {ticks.map((t) => (
          <g key={t.h}>
            <line
              x1={x(t.h)}
              x2={x(t.h)}
              y1={PAD.t}
              y2={PAD.t + plotH}
              stroke="var(--color-ink-800)"
              strokeWidth="1"
            />
            <text
              x={x(t.h)}
              y={H - 8}
              textAnchor="middle"
              className="fill-[var(--color-mute)] text-[9px] font-mono"
            >
              {t.label}
            </text>
          </g>
        ))}
        <text x={2} y={y(100) + 3} className="fill-[var(--color-mute)] text-[9px] font-mono">
          100
        </text>
        <text x={8} y={y(0) + 3} className="fill-[var(--color-mute)] text-[9px] font-mono">
          0
        </text>

        {/* Total context curve */}
        <path d={totalPath} fill="none" stroke="var(--color-ink-600)" strokeWidth="1.5" strokeDasharray="3 3" />

        {/* Family curves */}
        {families.map((fam, idx) => {
          const color = FAMILY_COLORS[fam.toLowerCase()] ?? FAMILY_PALETTE[idx % FAMILY_PALETTE.length];
          const isFamActive = hoverFamily === fam;
          return (
            <path
              key={fam}
              d={familyPath(fam)}
              fill="none"
              stroke={color}
              strokeWidth={isFamActive ? 3 : hoverFamily ? 1.2 : 2}
              opacity={hoverFamily ? (isFamActive ? 1 : 0.2) : 0.88}
              className="transition-all duration-150"
            />
          );
        })}

        {active && (
          <>
            <line
              x1={x(active.hour)}
              x2={x(active.hour)}
              y1={PAD.t}
              y2={PAD.t + plotH}
              stroke="var(--color-ink-500)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            {families.map((fam, idx) => {
              const val = active.families?.[fam] ?? 0;
              if (val < 0.5) return null;
              const color = FAMILY_COLORS[fam.toLowerCase()] ?? FAMILY_PALETTE[idx % FAMILY_PALETTE.length];
              const isFamActive = hoverFamily === fam;
              return (
                <circle
                  key={fam}
                  cx={x(active.hour)}
                  cy={y(val)}
                  r={isFamActive ? 4.5 : 3}
                  fill={color}
                  stroke="var(--color-ink-900)"
                  strokeWidth={2}
                />
              );
            })}
          </>
        )}
      </svg>

      {/* Legend & Hover readout */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-ink-800 pt-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {families.map((fam, idx) => {
            const color = FAMILY_COLORS[fam.toLowerCase()] ?? FAMILY_PALETTE[idx % FAMILY_PALETTE.length];
            const isFamActive = hoverFamily === fam;
            return (
              <span
                key={fam}
                onMouseEnter={() => setHoverFamily(fam)}
                onMouseLeave={() => setHoverFamily(null)}
                className={`flex items-center gap-1 text-[10px] uppercase tracking-wide cursor-pointer transition-opacity ${
                  hoverFamily && !isFamActive ? "opacity-30" : "opacity-100"
                } text-dim hover:text-bright`}
              >
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
                {labelize(fam)}
              </span>
            );
          })}
        </div>

        <div className="num text-[10px] text-mute flex items-center gap-2 flex-wrap font-mono">
          {active ? (
            <>
              <span className="font-semibold text-bright">
                {active.hour < 1 ? `${Math.round(active.hour * 60)}m` : `${n1(active.hour)}h`}:
              </span>
              {families.map((fam) => {
                const val = active.families?.[fam] ?? 0;
                if (val < 0.5) return null;
                const color = FAMILY_COLORS[fam.toLowerCase()] ?? FAMILY_PALETTE[families.indexOf(fam) % FAMILY_PALETTE.length];
                return (
                  <span key={fam} className="flex items-center gap-1 text-dim">
                    <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                    {labelize(fam)} <span className="text-bright">{n1(val)}</span>
                  </span>
                );
              })}
            </>
          ) : (
            <span>hover timeline to inspect</span>
          )}
        </div>
      </div>

      <dl className="mt-1.5 grid shrink-0 grid-cols-3 gap-2 border-t border-ink-800 pt-1.5 text-[10px]">
        <div>
          <dt className="uppercase tracking-wide text-mute">Opening leader</dt>
          <dd className="num text-dim font-medium">
            {families[0] ? labelize(families[0]) : "—"}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">Tenacity horizon</dt>
          <dd className="num text-dim font-medium">
            {n1(arc.horizon)} h
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">Down to 10%</dt>
          <dd className="num text-dim font-medium">{n1(arc.fadeHour)} h</dd>
        </div>
      </dl>
    </div>
  );
}

/* --------------------------------------------------------------------- export */

/**
 * One height for the three. They are read against each other, and panels of
 * different heights make the row look like a list of unrelated things.
 */
const BODY = "h-[192px] overflow-y-auto";
/** The arc fills its box; the others sit inside it. */
const CHART_BODY = "h-[192px]";

export function FormulaVisuals({ analysis }: { analysis: FormulaAnalysis }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
      <Panel
        title="Temporal arc"
        className="xl:col-span-2"
        right={
          <Tooltip label="Each material decays exponentially to 5% of its strength at its recorded tenacity, weighted by odour impact and dose. Good for comparing two drafts of one formula, not for predicting wear time.">
            <span className="cursor-help text-[10px] text-mute underline decoration-dotted underline-offset-2">
              how this is modelled
            </span>
          </Tooltip>
        }
      >
        <div className={CHART_BODY}>
          <TemporalArcChart analysis={analysis} />
        </div>
      </Panel>

      <Panel title="Pyramid balance" className="xl:col-span-1">
        <div className={`${BODY} space-y-2.5 p-3`}>
          <BalanceBar label="By mass" values={analysis.pyramid} />
          <BalanceBar label="Impact weighted" values={analysis.perceivedPyramid} />
          <Legend />
          <p className="border-t border-ink-700 pt-2 text-[11px] text-dim">
            {verdict(analysis.pyramid)}
          </p>
        </div>
      </Panel>

      <Panel title="Odour profile" className="lg:col-span-2 xl:col-span-1">
        <div className={BODY}>
          <OdourProfile families={analysis.families} />
        </div>
      </Panel>
    </div>
  );
}
