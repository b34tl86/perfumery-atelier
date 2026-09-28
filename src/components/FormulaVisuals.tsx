"use client";

import { useMemo, useState, useId } from "react";
import type { FormulaAnalysis } from "@/lib/calc";
import { temporalArc } from "@/lib/calc";
import { Panel } from "./ui";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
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

/* ─────────── fragrance family color palette ─────────── */

export const FRAGRANCE_FAMILY_PALETTE: Record<string, { stroke: string; fill: string }> = {
  amber: { stroke: "#f59e0b", fill: "#f59e0b" }, // bright golden amber
  musk: { stroke: "#78716c", fill: "#78716c" }, // warm taupe / stone grey
  woody: { stroke: "#c2410c", fill: "#c2410c" }, // rich warm terracotta cedar
  balsamic: { stroke: "#ea580c", fill: "#ea580c" }, // rich warm burnt orange
  floral: { stroke: "#f472b6", fill: "#f472b6" }, // rose damascena pink
  mossy: { stroke: "#16a34a", fill: "#16a34a" }, // deep oakmoss green
  aquatic: { stroke: "#22d3ee", fill: "#22d3ee" }, // clear bright turquoise cyan
  marine: { stroke: "#22d3ee", fill: "#22d3ee" },
  fruity: { stroke: "#fba863", fill: "#fba863" }, // soft peach / apricot orange
  citrus: { stroke: "#fbbf24", fill: "#fbbf24" }, // bright citron
  green: { stroke: "#22c55e", fill: "#22c55e" }, // fresh galbanum
  aromatic: { stroke: "#14b8a6", fill: "#14b8a6" }, // fresh sage / tea
  herbal: { stroke: "#10b981", fill: "#10b981" }, // mint / rosemary
  spicy: { stroke: "#f97316", fill: "#f97316" }, // warm clove / pink pepper
  gourmand: { stroke: "#e879f9", fill: "#e879f9" }, // vanilla / praline
  leather: { stroke: "#92400e", fill: "#92400e" }, // aged leather
  animalic: { stroke: "#a855f7", fill: "#a855f7" }, // civet / costus
  ozonic: { stroke: "#38bdf8", fill: "#38bdf8" }, // airy fresh breeze
  aldehyde: { stroke: "#67e8f9", fill: "#67e8f9" }, // sparkling champagne fizz
  earthy: { stroke: "#57534e", fill: "#57534e" }, // patchouli / vetiver roots
  other: { stroke: "#94a3b8", fill: "#94a3b8" }, // neutral slate
};

const DEFAULT_CYCLE_COLORS = [
  { stroke: "#f59e0b", fill: "#f59e0b" },
  { stroke: "#fb7185", fill: "#fb7185" },
  { stroke: "#38bdf8", fill: "#38bdf8" },
  { stroke: "#10b981", fill: "#10b981" },
  { stroke: "#a855f7", fill: "#a855f7" },
  { stroke: "#f97316", fill: "#f97316" },
  { stroke: "#06b6d4", fill: "#06b6d4" },
  { stroke: "#d946ef", fill: "#d946ef" },
];

export function getFamilyColor(family: string, index: number = 0) {
  const norm = family.toLowerCase().trim();
  if (FRAGRANCE_FAMILY_PALETTE[norm]) return FRAGRANCE_FAMILY_PALETTE[norm];
  return DEFAULT_CYCLE_COLORS[index % DEFAULT_CYCLE_COLORS.length];
}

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
  const data = [
    {
      name: "Balance",
      top: values.top,
      heart: values.heart,
      base: values.base,
    },
  ];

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
              cursor={{ fill: "transparent" }}
              contentStyle={{
                backgroundColor: "var(--color-ink-900)",
                border: "1px solid var(--color-ink-700)",
                borderRadius: "4px",
                fontSize: "11px",
                color: "var(--color-bright)",
                padding: "4px 8px",
              }}
              itemStyle={{ color: "var(--color-bright)", padding: 0 }}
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

export function OdourProfile({
  families,
}: {
  families: { family: string; pct: number }[];
}) {
  if (families.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

  const ranked = [...families].sort((a, b) => b.pct - a.pct);
  const head = ranked.slice(0, TOP_SLICES);
  const tail = ranked.slice(TOP_SLICES);
  const tailPct = tail.reduce((sum, f) => sum + f.pct, 0);

  const data = [
    ...head.map((f, i) => {
      const col = getFamilyColor(f.family, i);
      return {
        key: f.family,
        name: labelize(f.family),
        label: labelize(f.family),
        value: f.pct,
        color: col.stroke,
      };
    }),
    ...(tailPct > 0
      ? [
          {
            key: "_other",
            name: `${tail.length} more`,
            label: `${tail.length} more`,
            value: tailPct,
            color: OTHER_COLOUR,
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-full items-center gap-2 p-2">
      {/* Donut Ring with Entry Animations */}
      <div className="relative h-[160px] w-1/2">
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
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <RechartsTooltip
              contentStyle={{
                backgroundColor: "var(--color-ink-900)",
                border: "1px solid var(--color-ink-700)",
                borderRadius: "4px",
                fontSize: "11px",
                color: "var(--color-bright)",
              }}
              itemStyle={{ color: "var(--color-bright)" }}
              formatter={(value: any) => [`${n1(value)}%`, "Share"]}
            />
          </PieChart>
        </ResponsiveContainer>
        {data[0] && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[12px] font-medium text-bright">{data[0].name}</span>
            <span className="num font-mono text-[10px] text-mute">{n1(data[0].value)}%</span>
          </div>
        )}
      </div>

      {/* Slices legend */}
      <div className="flex w-1/2 flex-col justify-center gap-1.5 overflow-y-auto pl-1">
        {data.map((entry) => (
          <div key={entry.name} className="flex items-center gap-1.5 text-[10px]">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: entry.color }}
            />
            <span className="truncate flex-1 text-dim hover:text-bright">{entry.name}</span>
            <span className="num font-mono text-mute">{n1(entry.value)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- temporal arc */

function getSmoothPath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return "";
  let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

interface TemporalHoverState {
  fam: string;
  hour: number;
  stage: string;
  x: number;
  y: number;
  intensity: number;
  share: number;
  color: string;
}

export function TemporalArcCard({ analysis }: { analysis: FormulaAnalysis }) {
  const uid = useId();
  const [collapsed, setCollapsed] = useState(false);
  const arc = useMemo(() => temporalArc(analysis), [analysis]);
  const [hoverPoint, setHoverPoint] = useState<TemporalHoverState | null>(null);
  const [hoverLegendFam, setHoverLegendFam] = useState<string | null>(null);

  const W = 600;
  const H = 200;
  const PAD = { l: 24, r: 24, t: 18, b: 36 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const baselineY = PAD.t + plotH;

  const topFamilies = arc.topFamilies ?? [];

  // Compute smooth paths and areas for each family
  const familyCurves = useMemo(() => {
    const curves = topFamilies.map((fam, idx) => {
      const color = getFamilyColor(fam, idx);
      const pts = arc.points.map((p) => {
        const val = p.families[fam] ?? 0;
        return {
          x: PAD.l + p.u * plotW,
          y: baselineY - (Math.min(100, Math.max(0, val)) / 100) * plotH,
          u: p.u,
          stage: p.stage,
          hour: p.hour,
          intensity: val,
          share: p.familyShare?.[fam] ?? 0,
        };
      });

      const maxIntensity = Math.max(...pts.map((pt) => pt.intensity), 0);
      const linePath = getSmoothPath(pts);
      const areaPath =
        pts.length > 0
          ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)},${baselineY.toFixed(1)} L ${pts[0].x.toFixed(1)},${baselineY.toFixed(1)} Z`
          : "";

      return {
        fam,
        color,
        maxIntensity,
        pts,
        linePath,
        areaPath,
      };
    });

    // Render highest curves in background (first) and smaller curves in foreground (later)
    // so strokes and fills of all lower curves remain crisp and visible on top!
    return curves.sort((a, b) => b.maxIntensity - a.maxIntensity);
  }, [topFamilies, arc.points, plotW, plotH, baselineY]);

  const activeFam = hoverPoint?.fam ?? hoverLegendFam;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    const my = ((e.clientY - r.top) / r.height) * H;

    if (mx < PAD.l || mx > W - PAD.r) {
      setHoverPoint(null);
      return;
    }

    const u = Math.max(0, Math.min(1, (mx - PAD.l) / plotW));
    const pIdx = Math.round(u * (arc.points.length - 1));
    const p = arc.points[pIdx];
    if (!p) return;

    let bestFam: string | null = null;
    let bestDist = Infinity;
    let bestY = 0;
    let bestIntensity = 0;
    let bestShare = 0;

    for (let i = 0; i < topFamilies.length; i++) {
      const fam = topFamilies[i];
      const val = p.families[fam] ?? 0;
      const curveY = baselineY - (Math.min(100, Math.max(0, val)) / 100) * plotH;
      const dist = Math.abs(my - curveY);
      if (dist < bestDist) {
        bestDist = dist;
        bestFam = fam;
        bestY = curveY;
        bestIntensity = val;
        bestShare = p.familyShare?.[fam] ?? 0;
      }
    }

    if (bestFam && bestDist < 60) {
      const famColor = getFamilyColor(bestFam, topFamilies.indexOf(bestFam));
      setHoverPoint({
        fam: bestFam,
        hour: p.hour,
        stage: p.stage,
        x: PAD.l + p.u * plotW,
        y: bestY,
        intensity: bestIntensity,
        share: bestShare,
        color: famColor.stroke,
      });
    } else {
      setHoverPoint(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverPoint(null);
  };

  return (
    <section className="min-w-0 rounded-md border border-ink-700 bg-ink-900 shadow-sm flex flex-col">
      {/* Header: ⌵ TEMPORAL ARC ⓘ matching screenshot */}
      <header className="flex items-center justify-between border-b border-ink-800 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-bright transition-colors hover:text-gold cursor-pointer select-none group"
        >
          <svg
            className={`h-3 w-3 text-mute transition-transform duration-200 group-hover:text-gold ${
              collapsed ? "-rotate-90" : "rotate-0"
            }`}
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 4.5L6 8L9.5 4.5" />
          </svg>
          <span>TEMPORAL ARC</span>
          <Tooltip label="Simulates the olfactory evolution and evaporation profile of each fragrance family from the opening Top notes, through the Heart blend, into the deep Base dry-down.">
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink-600 font-serif text-[10px] text-mute hover:border-ink-400 hover:text-bright"
              onClick={(e) => e.stopPropagation()}
            >
              i
            </span>
          </Tooltip>
        </button>

        <div className="flex items-center gap-2 text-[10px] text-mute font-mono">
          <span>{topFamilies.length} families dosed</span>
        </div>
      </header>

      {/* Main Plot Area (collapsible) */}
      {!collapsed && (
        <div className="flex flex-col">
          {analysis.lines.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-mute">
              No materials dosed yet. Add materials to see the temporal arc.
            </div>
          ) : (
            <>
              {/* SVG Chart with subtle gridlines, stage labels and smooth family curves */}
              <div className="relative min-h-[190px] w-full">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  preserveAspectRatio="none"
                  className="h-full w-full cursor-crosshair overflow-visible"
                  role="img"
                  aria-label="Temporal arc wave chart of material families across Top, Heart, Base, and Dry-down stages"
                  onMouseMove={handleMouseMove}
                  onMouseLeave={handleMouseLeave}
                >
                  <defs>
                    {familyCurves.map((c) => (
                      <linearGradient
                        key={c.fam}
                        id={`${uid}-grad-${c.fam}`}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor={c.color.fill} stopOpacity={0.45} />
                        <stop offset="100%" stopColor={c.color.fill} stopOpacity={0.03} />
                      </linearGradient>
                    ))}
                  </defs>

                  {/* 3 subtle horizontal gridlines across the plot + baseline */}
                  {[0.25, 0.5, 0.75].map((frac) => (
                    <line
                      key={frac}
                      x1={PAD.l}
                      x2={W - PAD.r}
                      y1={PAD.t + plotH * frac}
                      y2={PAD.t + plotH * frac}
                      stroke="var(--color-ink-800)"
                      strokeWidth="1"
                    />
                  ))}

                  {/* Baseline line */}
                  <line
                    x1={PAD.l}
                    x2={W - PAD.r}
                    y1={baselineY}
                    y2={baselineY}
                    stroke="var(--color-ink-700)"
                    strokeWidth="1.2"
                  />

                  {/* X-axis stage labels matching screenshot: Top, Heart, Base, Dry-down */}
                  {[
                    { label: "Top", u: 0.13 },
                    { label: "Heart", u: 0.3 },
                    { label: "Base", u: 0.58 },
                    { label: "Dry-down", u: 0.88 },
                  ].map((s) => (
                    <text
                      key={s.label}
                      x={PAD.l + plotW * s.u}
                      y={H - 12}
                      textAnchor="middle"
                      className="fill-zinc-400 font-sans text-[12px] font-medium select-none"
                    >
                      {s.label}
                    </text>
                  ))}

                  {/* Translucent Wave Gradient Area Fills */}
                  {familyCurves.map((c) => {
                    const isActive = activeFam === c.fam;
                    return (
                      <path
                        key={`area-${c.fam}`}
                        d={c.areaPath}
                        fill={`url(#${uid}-grad-${c.fam})`}
                        opacity={activeFam ? (isActive ? 0.75 : 0.08) : 0.45}
                        className="transition-opacity duration-150 pointer-events-none"
                      />
                    );
                  })}

                  {/* Flowing Wave Stroke Curves */}
                  {familyCurves.map((c) => {
                    const isActive = activeFam === c.fam;
                    return (
                      <path
                        key={`line-${c.fam}`}
                        d={c.linePath}
                        fill="none"
                        stroke={c.color.stroke}
                        strokeWidth={isActive ? 2.8 : activeFam ? 1.0 : 1.9}
                        opacity={activeFam ? (isActive ? 1 : 0.22) : 0.88}
                        strokeLinecap="round"
                        className="transition-all duration-150"
                      />
                    );
                  })}

                  {/* Vertical timeline guide line & active family glowing indicator */}
                  {hoverPoint && (
                    <>
                      <line
                        x1={hoverPoint.x}
                        x2={hoverPoint.x}
                        y1={PAD.t}
                        y2={baselineY}
                        stroke="var(--color-ink-500)"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                      />
                      <circle
                        cx={hoverPoint.x}
                        cy={hoverPoint.y}
                        r={4.5}
                        fill={hoverPoint.color}
                        stroke="var(--color-ink-950)"
                        strokeWidth={2}
                      />
                    </>
                  )}
                </svg>

                {/* Floating hover tooltip badge tracking active curve */}
                {hoverPoint && (
                  <div
                    className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full transform rounded-md border border-ink-600 bg-ink-900/95 px-2.5 py-1 text-xs shadow-xl backdrop-blur-sm transition-all duration-75"
                    style={{
                      left: `${Math.max(12, Math.min(88, (hoverPoint.x / W) * 100))}%`,
                      top: `${(hoverPoint.y / H) * 100}%`,
                      marginTop: "-10px",
                    }}
                  >
                    <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-sm"
                        style={{ backgroundColor: hoverPoint.color }}
                      />
                      <span className="font-semibold text-bright capitalize">
                        {labelize(hoverPoint.fam)}
                      </span>
                      <span className="num font-mono text-zinc-300">
                        {n1(hoverPoint.share)}% share · {hoverPoint.stage}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Centered Legend matching screenshot */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-ink-800/80 px-4 py-3">
                {topFamilies.map((fam, idx) => {
                  const color = getFamilyColor(fam, idx);
                  const isFamActive = activeFam === fam;
                  return (
                    <button
                      key={fam}
                      type="button"
                      onMouseEnter={() => setHoverLegendFam(fam)}
                      onMouseLeave={() => setHoverLegendFam(null)}
                      className={`flex items-center gap-2 text-xs transition-all cursor-pointer ${
                        activeFam && !isFamActive ? "opacity-30" : "opacity-100"
                      }`}
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm shrink-0 shadow-sm"
                        style={{ backgroundColor: color.stroke }}
                      />
                      <span
                        className={`capitalize select-none ${
                          isFamActive
                            ? "text-bright font-medium"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        {labelize(fam)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* --------------------------------------------------------------------- export */

export function FormulaVisuals({ analysis }: { analysis: FormulaAnalysis }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
      <div className="xl:col-span-2">
        <TemporalArcCard analysis={analysis} />
      </div>

      <Panel title="Pyramid balance" className="xl:col-span-1">
        <div className="space-y-2.5 p-3">
          <BalanceBar label="By mass" values={analysis.pyramid} />
          <BalanceBar label="Impact weighted" values={analysis.perceivedPyramid} />
          <Legend />
          <p className="border-t border-ink-700 pt-2 text-[11px] text-dim">
            {verdict(analysis.pyramid)}
          </p>
        </div>
      </Panel>

      <Panel title="Odour profile" className="lg:col-span-2 xl:col-span-1">
        <div className="h-full">
          <OdourProfile families={analysis.families} />
        </div>
      </Panel>
    </div>
  );
}
