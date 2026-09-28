"use client";

import { useMemo, useState, useId } from "react";
import type { FormulaAnalysis } from "@/lib/calc";
import { temporalArc } from "@/lib/calc";
import { Panel } from "./ui";
import { WaveChart } from "./WaveChart";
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
  citrus: { stroke: "#f59e0b", fill: "#f59e0b" }, // bright warm amber-citron
  floral: { stroke: "#fb7185", fill: "#fb7185" }, // rose damascena
  woody: { stroke: "#d97706", fill: "#d97706" }, // warm cedar / sandalwood
  amber: { stroke: "#e0a96d", fill: "#e0a96d" }, // golden labdanum resin
  oriental: { stroke: "#e0a96d", fill: "#e0a96d" },
  aromatic: { stroke: "#14b8a6", fill: "#14b8a6" }, // fresh sage / tea
  herbal: { stroke: "#10b981", fill: "#10b981" }, // mint / rosemary
  green: { stroke: "#22c55e", fill: "#22c55e" }, // violet leaf / galbanum
  fruity: { stroke: "#f43f5e", fill: "#f43f5e" }, // cassis / peach / plum
  musk: { stroke: "#a855f7", fill: "#a855f7" }, // soft violet cashmeran
  animalic: { stroke: "#9333ea", fill: "#9333ea" }, // civet / costus
  marine: { stroke: "#06b6d4", fill: "#06b6d4" }, // calone / aquatic
  aquatic: { stroke: "#06b6d4", fill: "#06b6d4" },
  ozonic: { stroke: "#38bdf8", fill: "#38bdf8" }, // airy fresh breeze
  spicy: { stroke: "#ea580c", fill: "#ea580c" }, // clove / pink pepper / nutmeg
  gourmand: { stroke: "#d946ef", fill: "#d946ef" }, // vanilla / praline / roasted bean
  leather: { stroke: "#b45309", fill: "#b45309" }, // birch tar / aged leather
  balsamic: { stroke: "#c2410c", fill: "#c2410c" }, // peru balsam / opoponax
  mossy: { stroke: "#84cc16", fill: "#84cc16" }, // evernyl / oakmoss
  earthy: { stroke: "#78716c", fill: "#78716c" }, // patchouli / vetiver roots
  aldehyde: { stroke: "#67e8f9", fill: "#67e8f9" }, // sparkling champagne fizz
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
  const [viewMode, setViewMode] = useState<"donut" | "wave">("donut");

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
    <div className="flex h-full flex-col p-2">
      {/* View Switcher Header */}
      <div className="mb-1 flex items-center justify-end px-1">
        <div className="inline-flex rounded-md border border-ink-800 bg-ink-900/60 p-0.5 text-[9px]">
          <button
            type="button"
            onClick={() => setViewMode("donut")}
            className={`rounded px-1.5 py-0.5 transition-colors ${
              viewMode === "donut"
                ? "bg-ink-700 font-medium text-bright"
                : "text-mute hover:text-dim"
            }`}
          >
            Donut
          </button>
          <button
            type="button"
            onClick={() => setViewMode("wave")}
            className={`rounded px-1.5 py-0.5 transition-colors ${
              viewMode === "wave"
                ? "bg-ink-700 font-medium text-bright"
                : "text-mute hover:text-dim"
            }`}
          >
            Wave
          </button>
        </div>
      </div>

      {viewMode === "wave" ? (
        <WaveChart slices={data} height={140} />
      ) : (
        <div className="flex flex-1 items-center gap-2">
          {/* Donut Ring with Entry Animations */}
          <div className="relative h-[140px] w-1/2">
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
                <span className="text-[11px] font-medium text-bright">{data[0].name}</span>
                <span className="num font-mono text-[9px] text-mute">{n1(data[0].value)}%</span>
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
      )}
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
  x: number;
  y: number;
  intensity: number;
  share: number;
  color: string;
}

function TemporalArcChart({ analysis }: { analysis: FormulaAnalysis }) {
  const uid = useId();
  const arc = useMemo(() => temporalArc(analysis), [analysis]);
  const [hoverPoint, setHoverPoint] = useState<TemporalHoverState | null>(null);
  const [hoverLegendFam, setHoverLegendFam] = useState<string | null>(null);

  const W = 560;
  const H = 190;
  const PAD = { l: 30, r: 16, t: 14, b: 24 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const bottomY = PAD.t + plotH;

  const topFamilies = arc.topFamilies ?? [];

  // Log time scale: from 3min (0.05h) up to horizon
  const lo = Math.log(arc.tMin);
  const span = Math.max(0.001, Math.log(arc.horizon) - lo);
  const x = (h: number) => PAD.l + ((Math.log(Math.max(h, arc.tMin)) - lo) / span) * plotW;
  const y = (v: number) => PAD.t + plotH - (Math.min(100, Math.max(0, v)) / 100) * plotH;

  // Precompute smooth paths and areas for each family
  const familyCurves = useMemo(() => {
    return topFamilies.map((fam, idx) => {
      const color = getFamilyColor(fam, idx);
      const pts = arc.points.map((p) => {
        const val = p.families[fam] ?? 0;
        return {
          x: x(p.hour),
          y: y(val),
          hour: p.hour,
          intensity: val,
          share: p.familyShare?.[fam] ?? 0,
        };
      });
      const linePath = getSmoothPath(pts);
      const areaPath =
        pts.length > 0
          ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)},${bottomY.toFixed(1)} L ${pts[0].x.toFixed(1)},${bottomY.toFixed(1)} Z`
          : "";

      return {
        fam,
        color,
        pts,
        linePath,
        areaPath,
      };
    });
  }, [topFamilies, arc.points, lo, span, plotW, plotH, bottomY]);

  // Overall formula total decay curve
  const totalCurve = useMemo(() => {
    const pts = arc.points.map((p) => ({ x: x(p.hour), y: y(p.total) }));
    return getSmoothPath(pts);
  }, [arc.points, lo, span, plotW, plotH]);

  if (arc.points.length === 0 || analysis.lines.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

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

  const activeFam = hoverPoint?.fam ?? hoverLegendFam;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    const my = ((e.clientY - r.top) / r.height) * H;

    if (mx < PAD.l || mx > W - PAD.r) {
      setHoverPoint(null);
      return;
    }

    const frac = Math.max(0, Math.min(1, (mx - PAD.l) / plotW));
    const pIdx = Math.round(frac * (arc.points.length - 1));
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
      const curveY = y(val);
      const dist = Math.abs(my - curveY);
      if (dist < bestDist) {
        bestDist = dist;
        bestFam = fam;
        bestY = curveY;
        bestIntensity = val;
        bestShare = p.familyShare?.[fam] ?? 0;
      }
    }

    if (bestFam && bestDist < 55) {
      const famColor = getFamilyColor(bestFam, topFamilies.indexOf(bestFam));
      setHoverPoint({
        fam: bestFam,
        hour: p.hour,
        x: x(p.hour),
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

  // Find opening dominant family (hour = 0.05)
  const openingPoint = arc.points[0];
  const openingLeader = topFamilies.reduce<{ fam: string; share: number; val: number } | null>(
    (best, fam) => {
      const val = openingPoint?.families[fam] ?? 0;
      const share = openingPoint?.familyShare?.[fam] ?? 0;
      if (!best || val > best.val) return { fam, share, val };
      return best;
    },
    null,
  );

  return (
    <div className="flex h-full flex-col px-3 py-2">
      {/* Chart container with absolute overlay tooltip */}
      <div className="relative min-h-0 w-full flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full cursor-crosshair overflow-visible"
          role="img"
          aria-label="Temporal arc wave chart of material families over time"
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
                <stop offset="0%" stopColor={c.color.fill} stopOpacity={0.5} />
                <stop offset="100%" stopColor={c.color.fill} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal gridlines */}
          {[25, 50, 75, 100].map((v) => (
            <line
              key={v}
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--color-ink-800)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          ))}

          {/* Time axis vertical gridlines & ticks */}
          {ticks.map((t) => (
            <g key={t.h}>
              <line
                x1={x(t.h)}
                x2={x(t.h)}
                y1={PAD.t}
                y2={bottomY}
                stroke="var(--color-ink-800)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={x(t.h)}
                y={H - 8}
                textAnchor="middle"
                className="fill-[var(--color-mute)] text-[9px] font-mono select-none"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Y-axis indicators */}
          <text x={2} y={y(100) + 3} className="fill-[var(--color-mute)] text-[9px] font-mono">
            100
          </text>
          <text x={8} y={y(0) + 3} className="fill-[var(--color-mute)] text-[9px] font-mono">
            0
          </text>

          {/* Overall total curve (faint dotted reference) */}
          <path
            d={totalCurve}
            fill="none"
            stroke="var(--color-ink-600)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
            opacity={activeFam ? 0.2 : 0.45}
          />

          {/* Translucent Wave Gradient Area Fills */}
          {familyCurves.map((c) => {
            const isActive = activeFam === c.fam;
            return (
              <path
                key={`area-${c.fam}`}
                d={c.areaPath}
                fill={`url(#${uid}-grad-${c.fam})`}
                opacity={activeFam ? (isActive ? 0.8 : 0.08) : 0.4}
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
                strokeWidth={isActive ? 2.8 : activeFam ? 0.9 : 1.7}
                opacity={activeFam ? (isActive ? 1 : 0.22) : 0.85}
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
                y2={bottomY}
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

        {/* Single hover tooltip badge tracking the active curve */}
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
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: hoverPoint.color }}
              />
              <span className="font-medium text-bright">{labelize(hoverPoint.fam)}</span>
              <span className="num font-mono text-mute">
                {n1(hoverPoint.share)}% share
                <span className="text-dim"> · {n1(hoverPoint.intensity)} rel</span>
                <span className="text-ink-400">
                  {" "}
                  @ {hoverPoint.hour < 1
                    ? `${Math.round(hoverPoint.hour * 60)}m`
                    : `${n1(hoverPoint.hour)}h`}
                </span>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Family Legend */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-ink-800 pt-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {topFamilies.map((fam, idx) => {
            const color = getFamilyColor(fam, idx);
            const isFamActive = activeFam === fam;
            const initShare = arc.points[0]?.familyShare?.[fam] ?? 0;
            return (
              <button
                key={fam}
                type="button"
                onMouseEnter={() => setHoverLegendFam(fam)}
                onMouseLeave={() => setHoverLegendFam(null)}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide cursor-pointer transition-all ${
                  activeFam && !isFamActive ? "opacity-35" : "opacity-100"
                } ${
                  isFamActive
                    ? "bg-ink-800 text-bright font-medium shadow-sm"
                    : "text-dim hover:text-bright"
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: color.stroke }}
                />
                <span>{labelize(fam)}</span>
                <span className="num font-mono text-mute">{n1(initShare)}%</span>
              </button>
            );
          })}
        </div>

        <div className="num text-[10px] text-mute flex items-center gap-2 font-mono">
          {hoverPoint ? (
            <span className="text-dim">
              <strong className="text-bright font-medium">{labelize(hoverPoint.fam)}</strong>
              {" "}@ {hoverPoint.hour < 1 ? `${Math.round(hoverPoint.hour * 60)}m` : `${n1(hoverPoint.hour)}h`}
            </span>
          ) : (
            <span>hover curve to inspect</span>
          )}
        </div>
      </div>

      {/* Perfumery Milestones */}
      <dl className="mt-1.5 grid shrink-0 grid-cols-3 gap-2 border-t border-ink-800 pt-1.5 text-[10px]">
        <div>
          <dt className="uppercase tracking-wide text-mute">Opening dominant</dt>
          <dd className="num text-dim font-medium">
            {openingLeader ? `${labelize(openingLeader.fam)} (${n1(openingLeader.share)}%)` : "—"}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">Tenacity horizon</dt>
          <dd className="num text-dim font-medium">
            {arc.horizon >= 24
              ? `${n1(arc.horizon / 24)} d (${n1(arc.horizon)} h)`
              : `${n1(arc.horizon)} h`}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">10% fade threshold</dt>
          <dd className="num text-dim font-medium">
            {arc.fadeHour >= 24
              ? `${n1(arc.fadeHour / 24)} d (${n1(arc.fadeHour)} h)`
              : `${n1(arc.fadeHour)} h`}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/* --------------------------------------------------------------------- export */

/**
 * One height for the three panels so the analytical bench displays as a coherent unit.
 */
const BODY = "h-[192px] overflow-y-auto";
const CHART_BODY = "h-[192px]";

export function FormulaVisuals({ analysis }: { analysis: FormulaAnalysis }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
      <Panel
        title="Temporal arc"
        className="xl:col-span-2"
        right={
          <Tooltip label="Each material family decays exponentially to 5% of its strength at its recorded tenacity, weighted by odour impact and neat dose. Good for comparing drafts of a formula, tracking family handovers, and evaluating longevity.">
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
