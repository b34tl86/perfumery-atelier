"use client";

import { useMemo, useState, useId, useEffect } from "react";
import { createPortal } from "react-dom";
import type { FormulaAnalysis } from "@/lib/calc";
import { temporalArc } from "@/lib/calc";
import { Panel } from "./ui";
import {
  ResponsiveContainer,
  PieChart, Pie, Cell,
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Tooltip as RechartsTooltip,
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
          className={`flex items-center gap-1.5 text-[11px] uppercase tracking-wide transition-opacity ${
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



export function BalanceDonut({
  label,
  values,
}: {
  label: string;
  values: Record<Position, number>;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const data = POSITIONS.map((p) => ({
    name: labelize(p),
    value: values[p],
    fill: MARK[p],
  }));

  return (
    <div className="flex flex-1 flex-col items-center">
      <div className="relative h-36 w-36">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                innerRadius="65%"
                outerRadius="90%"
                paddingAngle={3}
                dataKey="value"
                stroke="none"
                isAnimationActive={true}
                animationDuration={800}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.fill} />
                ))}
              </Pie>
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: "var(--color-ink-900)",
                  border: "1px solid var(--color-ink-700)",
                  borderRadius: "4px",
                  fontSize: "11px",
                  color: "var(--color-bright)",
                  padding: "4px 8px",
                }}
                itemStyle={{ color: "var(--color-bright)", padding: 0 }}
                formatter={(value: number | string | readonly (number | string)[] | undefined) => {
                  const raw = Array.isArray(value) ? value[0] : value;
                  return [`${n1(Number(raw ?? 0))}%`, ""];
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-full border border-ink-800 bg-ink-950/40" />
        )}
      </div>
      <div className="mt-2 text-center text-[11px] font-medium text-mute hidden">
        {label}
      </div>
    </div>
  );
}


const OTHER_COLOUR = "var(--color-ink-600)";
const TOP_SLICES = 6;

export function OdourProfile({

  families,
}: {
  families: { family: string; pct: number }[];
}) {
  if (families.length === 0)
    return <div className="px-3 py-8 text-center text-[11px] text-mute">No materials dosed.</div>;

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
        value: f.pct,
        color: col.stroke,
      };
    }),
    ...(tailPct > 0
      ? [
          {
            key: "_other",
            name: `Other`,
            value: tailPct,
            color: OTHER_COLOUR,
          },
        ]
      : []),
  ];

  // Radar charts need at least 3 points to form a polygon.
  if (data.length === 1) {
    data.push({ key: "d1", name: "", value: 0, color: "transparent" });
    data.push({ key: "d2", name: "", value: 0, color: "transparent" });
  } else if (data.length === 2) {
    data.push({ key: "d1", name: "", value: 0, color: "transparent" });
  }

  return (
    <div className="w-full h-full p-2 flex items-center justify-center">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="65%" data={data}>
          <PolarGrid stroke="var(--color-ink-800)" strokeDasharray="3 3" />
          <PolarAngleAxis 
            dataKey="name" 
            tick={{ fill: "var(--color-mute)", fontSize: 10, fontWeight: 500 }} 
          />
          <PolarRadiusAxis angle={90} domain={[0, 'dataMax']} tick={false} axisLine={false} />
          <Radar 
            name="Odour Profile" 
            dataKey="value" 
            stroke="var(--color-jade)" 
            strokeWidth={1.5}
            fill="var(--color-jade)" 
            fillOpacity={0.2} 
          />
          <RechartsTooltip 
            content={({ active, payload }) => {
              if (active && payload && payload.length && payload[0].payload.name) {
                const data = payload[0].payload;
                return (
                  <div className="rounded border border-ink-700 bg-ink-900 px-2 py-1 text-[11px] shadow-lg flex items-center justify-between gap-3 min-w-[100px]">
                    <span className="font-medium text-bright">{data.name}</span>
                    <span className="num text-mute">{n1(data.value)}%</span>
                  </div>
                );
              }
              return null;
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------ pyramid balance */

export function BalanceFlask({
  label,
  values,
}: {
  label: string;
  values: Record<Position, number>;
}) {
  const uid = useId();
  const { top, heart, base } = values;
  const total = top + heart + base || 100;
  
  // Linear heights representing percentages (filling from bottom y=98 to top y=5 -> total height 93)
  const totalH = 93;
  const hBase = totalH * (base / total);
  const hHeart = totalH * (heart / total);
  const hTop = totalH * (top / total);
  
  const yBase = 98 - hBase;
  const yHeart = yBase - hHeart;
  const yTop = yHeart - hTop;

  // Erlenmeyer Flask silhouette path
  const flaskPath = "M 42 5 L 58 5 L 58 40 L 85 85 Q 90 95 80 98 L 20 98 Q 10 95 15 85 L 42 40 Z";

  return (
    <div className="flex flex-1 flex-col items-center justify-center pt-2">
      <div className="relative h-32 w-32 group cursor-crosshair">
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md overflow-visible">
          <defs>
            <clipPath id={`${uid}-flask-clip`}>
              <path d={flaskPath} />
            </clipPath>
          </defs>
          
          {/* Empty Flask Background */}
          <path d={flaskPath} fill="var(--color-ink-950)" />

          {/* Liquid Layers Masked to Flask Shape */}
          <g clipPath={`url(#${uid}-flask-clip)`}>
            {/* Top Layer */}
            <rect x="0" y={yTop} width="100" height={hTop} fill={MARK.top} className="transition-all duration-700" />
            {/* Heart Layer */}
            <rect x="0" y={yHeart} width="100" height={hHeart} fill={MARK.heart} className="transition-all duration-700" />
            {/* Base Layer */}
            <rect x="0" y={yBase} width="100" height={hBase} fill={MARK.base} className="transition-all duration-700" />
            
            {/* Internal Volumetric Glass Shading */}
            <path d={flaskPath} fill="transparent" stroke="rgba(0,0,0,0.5)" strokeWidth="6" />
            
            {/* Glass Highlights (Left & Right curves) */}
            <path d="M 45 10 L 45 38 L 23 75" stroke="rgba(255,255,255,0.25)" strokeWidth="3" strokeLinecap="round" fill="none" className="blur-[1px]" />
            <path d="M 55 15 L 55 38 L 77 75" stroke="rgba(255,255,255,0.08)" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
          
          {/* Crisp Outer Glass Edge */}
          <path d={flaskPath} fill="none" stroke="var(--color-ink-700)" strokeWidth="1.5" />
          {/* Flask Rim / Lip */}
          <path d="M 38 5 L 62 5" stroke="var(--color-ink-400)" strokeWidth="3" strokeLinecap="round" />
        </svg>

        {/* Hover Tooltips Overlay */}
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none flex flex-col items-center justify-center text-center backdrop-blur-[1px] bg-ink-900/40 rounded-md">
          <div className="text-[11px] text-bright font-medium">{n1(top)}% Top</div>
          <div className="text-[11px] text-bright font-medium">{n1(heart)}% Heart</div>
          <div className="text-[11px] text-bright font-medium">{n1(base)}% Base</div>
        </div>
      </div>
      <div className="mt-2 text-center text-[11px] font-medium text-mute hidden">
        {label}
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
  clientX: number;
  clientY: number;

}

type ParticlePoint = {
  id: number;
  x: number;
  y: number;
  size: number;
  dur: number;
  del: number;
  op: number;
};

/**
 * A deterministic PRNG. The particle field is laid out during render, so it
 * has to come out identical on the server and on the client — Math.random()
 * here produced a different field on each side and a hydration mismatch on
 * every formula page.
 */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARTICLE_COUNT = 40;
const PARTICLE_SEED = 0x5eed;

const createParticles = () => {
  const rand = mulberry32(PARTICLE_SEED);
  return Array.from({ length: PARTICLE_COUNT }, (_, i): ParticlePoint => ({
    id: i,
    x: rand() * 100,
    y: 10 + rand() * 90,
    size: rand() * 3 + 1,
    dur: rand() * 20 + 10,
    del: rand() * 20,
    op: rand() * 0.3 + 0.05,
  }));
};

function ScentParticles() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const [particles] = useState<ParticlePoint[]>(() => createParticles());

  if (!mounted) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-50 mix-blend-screen">
      <style dangerouslySetInnerHTML={{
        __html: `
          @keyframes drift-up {
            0% { transform: translateY(20px) translateX(0) scale(0.8); opacity: 0; }
            30% { opacity: 1; }
            70% { opacity: 1; }
            100% { transform: translateY(-120px) translateX(30px) scale(1.5); opacity: 0; }
          }
          .particle {
            animation: drift-up linear infinite;
          }
        `
      }} />
      {particles.map((p) => (
        <div
          key={p.id}
          className="particle absolute rounded-full bg-jade"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            opacity: p.op,
            animationDuration: `${p.dur}s`,
            animationDelay: `-${p.del}s`,
            boxShadow: `0 0 ${p.size * 2.5}px var(--color-jade)`,
            filter: "blur(0.5px)",
          }}
        />
      ))}
    </div>
  );
}

export function TemporalArcCard({ analysis }: { analysis: FormulaAnalysis }) {
  const uid = useId();
  const [collapsed, setCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState<"chart" | "data">("chart");
  const arc = useMemo(() => temporalArc(analysis), [analysis]);
  const [hoverPoint, setHoverPoint] = useState<TemporalHoverState | null>(null);
  const [hoverLegendFam, setHoverLegendFam] = useState<string | null>(null);

  // Scaled to 70% height
  const W = 640;
  const H = 140;
  const PAD = useMemo(() => ({ l: 24, r: 24, t: 16, b: 32 }), []);
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const baselineY = PAD.t + plotH;

  // Strict Top 5 family limit so legend stays strictly on a single line
  const topFamilies = useMemo(() => {
    return (arc.topFamilies ?? []).slice(0, 5);
  }, [arc.topFamilies]);

  // Compute smooth paths and areas for the top 5 families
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
    // so strokes and fills of all lower curves remain crisp and visible
    return curves.sort((a, b) => b.maxIntensity - a.maxIntensity);
  }, [topFamilies, arc.points, plotW, plotH, baselineY, PAD]);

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

    if (bestFam && bestDist < 70) {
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
        clientX: e.clientX,
        clientY: e.clientY,
      });
    } else {
      setHoverPoint(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverPoint(null);
  };

  // Find opening dominant family (hour = 0.05 / first sampled point)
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
    <section className="min-w-0 rounded-md border border-ink-700 bg-ink-900 shadow-sm flex flex-col overflow-visible h-full">
      {/* Header: ⌵ TEMPORAL ARC ⓘ with collapsible toggle */}
      <header className="flex items-center justify-between border-b border-ink-800 px-4 py-2.5 bg-ink-850/50 rounded-t-md">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-2 text-xs font-medium text-bright transition-colors hover:text-jade cursor-pointer select-none group"
        >
          <svg
            className={`h-3 w-3 text-mute transition-transform duration-200 group-hover:text-jade ${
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
          <span>Temporal arc</span>
          <Tooltip label="Simulates the olfactory evolution and evaporation profile of each fragrance family from the opening Top notes, through the Heart blend, into the deep Base dry-down.">
            <span
              className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink-600 font-serif text-[11px] text-mute hover:border-ink-400 hover:text-bright"
              onClick={(e) => e.stopPropagation()}
            >
              i
            </span>
          </Tooltip>
        </button>

        <div className="flex items-center gap-3">
          <div className="flex bg-ink-950 border border-ink-800 rounded overflow-hidden">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setViewMode("chart"); setCollapsed(false); }}
              className={`pointer-coarse:min-h-11 px-2.5 py-0.5 text-[11px] uppercase tracking-wider font-medium transition-colors ${
                viewMode === "chart" ? "bg-ink-700 text-bright" : "text-mute hover:text-bright"
              }`}
            >
              Chart
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setViewMode("data"); setCollapsed(false); }}
              className={`pointer-coarse:min-h-11 px-2.5 py-0.5 text-[11px] uppercase tracking-wider font-medium transition-colors ${
                viewMode === "data" ? "bg-ink-700 text-bright" : "text-mute hover:text-bright"
              }`}
            >
              Data
            </button>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[11px] text-mute font-mono">
            <span>Top {topFamilies.length} families</span>
            <span className="text-ink-600">·</span>
            <span>{analysis.lines.length} materials</span>
          </div>
        </div>
      </header>

      {/* Main Container: Chart & Vertical Milestones */}
      {!collapsed && (
        analysis.lines.length === 0 ? (
          <div className="px-4 py-16 text-center text-xs text-mute">
            No materials dosed yet. Add materials to see the temporal arc.
          </div>
        ) : (
          <div className="flex flex-col relative flex-1 min-h-0">
            {/* Scent Particles Background Effect */}
            <ScentParticles />
            
            {/* Left: Wave Chart Canvas + Single-line Legend */}
            {viewMode === "chart" && (<div className="flex flex-1 flex-col h-full min-w-0 z-10">
              <div className="relative flex-1 w-full p-1.5 min-h-0">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  preserveAspectRatio="none"
                  className="h-full w-full cursor-crosshair overflow-visible"
                  role="img"
                  aria-label="Temporal arc wave chart of top 5 material families across Top, Heart, Base, and Dry-down stages"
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
                        <stop offset="0%" stopColor={c.color.fill} stopOpacity={0.48} />
                        <stop offset="100%" stopColor={c.color.fill} stopOpacity={0.03} />
                      </linearGradient>
                    ))}
                  </defs>

                  {/* 3 subtle horizontal gridlines across the plot */}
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

                  {/* Vertical subtle stage guidelines */}
                  {[
                    { label: "Top", u: 0.13 },
                    { label: "Heart", u: 0.3 },
                    { label: "Base", u: 0.58 },
                    { label: "Dry-down", u: 0.88 },
                  ].map((s) => {
                    const sx = PAD.l + plotW * s.u;
                    return (
                      <g key={s.label}>
                        <line
                          x1={sx}
                          x2={sx}
                          y1={PAD.t}
                          y2={baselineY}
                          stroke="var(--color-ink-800)"
                          strokeDasharray="2 3"
                          strokeWidth="1"
                          opacity={0.5}
                        />
                        <text
                          x={sx}
                          y={H - 10}
                          textAnchor="middle"
                          className="fill-zinc-400 font-sans text-[11px] font-medium select-none"
                        >
                          {s.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Translucent Area Fills */}
                  {familyCurves.map((c) => {
                    const isActive = activeFam === c.fam;
                    return (
                      <path
                        key={`area-${c.fam}`}
                        d={c.areaPath}
                        fill={`url(#${uid}-grad-${c.fam})`}
                        opacity={activeFam ? (isActive ? 0.78 : 0.08) : 0.44}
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
                        strokeWidth={isActive ? 3.0 : activeFam ? 1.0 : 2.0}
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
                        r={5}
                        fill={hoverPoint.color}
                        stroke="var(--color-ink-950)"
                        strokeWidth={2}
                      />
                    </>
                  )}
                </svg>

                {/* Floating hover tooltip badge tracking active curve */}
                {hoverPoint && typeof document !== 'undefined' && createPortal(
                  <div
                    className="pointer-events-none fixed z-[9999] -translate-y-full transform rounded-md border border-ink-600 bg-ink-900/95 px-2.5 py-1 text-xs shadow-xl backdrop-blur-sm transition-opacity duration-75"
                    style={{
                      left: hoverPoint.clientX < window.innerWidth / 2 ? `${hoverPoint.clientX}px` : 'auto',
                      right: hoverPoint.clientX >= window.innerWidth / 2 ? `${window.innerWidth - hoverPoint.clientX}px` : 'auto',
                      top: `${hoverPoint.clientY - 15}px`,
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
                  </div>,
                  document.body
                )}
              </div>

              {/* Single-line Centered Legend for Top 5 Families (never wraps to 2 lines) */}
              <div className="flex shrink-0 items-center justify-center gap-4 sm:gap-6 border-t border-ink-800/80 px-4 py-2 flex-nowrap overflow-x-auto no-scrollbar">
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
                      className={`tap flex items-center gap-1.5 text-xs whitespace-nowrap transition-all cursor-pointer ${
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
                            ? "text-bright font-semibold"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        {labelize(fam)}
                      </span>
                      {initShare > 0 && (
                        <span className="text-[11px] font-mono text-mute">
                          {n1(initShare)}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* Right: Vertically Stacked Perfumery Milestones */}
            {viewMode === "data" && (
            <div className="w-full flex-1 flex flex-col justify-evenly px-4 py-2 z-10 overflow-hidden">
              {/* 1. Opening Dominant */}
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-mute">
                  Opening Dominant
                </div>
                {openingLeader ? (
                  <div className="flex items-center gap-2 pt-0.5">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0 shadow-sm"
                      style={{ backgroundColor: getFamilyColor(openingLeader.fam).stroke }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-bright capitalize truncate">
                        {labelize(openingLeader.fam)}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        {n1(openingLeader.share)}% opening share
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="text-sm text-mute">—</span>
                )}
                <div className="text-[11px] text-zinc-500">
                  Loudest note at 0–15m
                </div>
              </div>

              {/* 2. Tenacity Horizon */}
              <div className="border-t border-ink-800/80 pt-2 space-y-0.5">
                <div className="text-[11px] font-medium text-mute">
                  Tenacity Horizon
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-bold text-bright font-mono leading-none">
                    {arc.horizon >= 24 ? `${n1(arc.horizon / 24)}` : `${n1(arc.horizon)}`}
                  </span>
                  <span className="text-xs text-mute font-mono leading-none">
                    {arc.horizon >= 24 ? `days (${n1(arc.horizon)}h)` : "hours"}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  Substantivity limit of formula
                </div>
              </div>

              {/* 3. 10% Fade Threshold */}
              <div className="border-t border-ink-800/80 pt-2 space-y-0.5">
                <div className="text-[11px] font-medium text-mute">
                  10% Fade Threshold
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-bold text-jade font-mono leading-none">
                    {arc.fadeHour >= 24 ? `${n1(arc.fadeHour / 24)}` : `${n1(arc.fadeHour)}`}
                  </span>
                  <span className="text-xs text-mute font-mono leading-none">
                    {arc.fadeHour >= 24 ? `days (${n1(arc.fadeHour)}h)` : "hours"}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  Projection life on skin/blotter
                </div>
              </div>
            </div>
            )}
          </div>
        )
      )}
    </section>
  );
}

/* --------------------------------------------------------------------- export */

export function FormulaVisuals({
  analysis,
  meta,
}: {
  analysis: FormulaAnalysis;
  meta?: React.ReactNode;
}) {
  const [balanceMode, setBalanceMode] = useState<"mass" | "impact">("mass");
  const [rightPanel, setRightPanel] = useState<"pyramid" | "odour">("pyramid");

  return (
    <div className={`grid gap-3.5 items-stretch ${
      meta 
        ? "grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,1.1fr)]" 
        : "grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
    }`}>
      
      {/* 1. Brief & Lineage */}
      {meta && (
        <div className="flex flex-col min-w-0 h-[300px]">
          {meta}
        </div>
      )}

      {/* 2. Temporal Arc */}
      <div className="flex flex-col min-w-0 h-[300px]">
        <TemporalArcCard analysis={analysis} />
      </div>

      {/* 3. Combined Analysis Panel */}
      <div className="flex flex-col min-w-0 h-[300px]">
        <Panel 
          title={
            <span className="flex items-center gap-4 text-[13px] tracking-[-0.01em]">
              <button
                type="button"
                onClick={() => setRightPanel("pyramid")}
                className={`transition-colors ${
                  rightPanel === "pyramid" ? "text-bright font-semibold" : "text-mute hover:text-bright"
                }`}
              >
                Pyramid
              </button>
              <button
                type="button"
                onClick={() => setRightPanel("odour")}
                className={`transition-colors ${
                  rightPanel === "odour" ? "text-bright font-semibold" : "text-mute hover:text-bright"
                }`}
              >
                Odour profile
              </button>
            </span>
          }
          className="flex flex-col min-w-0 h-full"
          right={
            rightPanel === "pyramid" && (
              <div className="inline-flex rounded-md border border-ink-800 bg-ink-900/60 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBalanceMode("mass")}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    balanceMode === "mass"
                      ? "bg-ink-700 font-medium text-bright"
                      : "text-mute hover:text-dim"
                  }`}
                >
                  By mass
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceMode("impact")}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    balanceMode === "impact"
                      ? "bg-ink-700 font-medium text-bright"
                      : "text-mute hover:text-dim"
                  }`}
                >
                  Impact
                </button>
              </div>
            )
          }
        >
          <div className="flex flex-col justify-between flex-1 p-2.5 h-full min-h-0">
            {rightPanel === "pyramid" ? (
              <>
                <div className="flex justify-center items-center py-1 flex-1 min-h-0">
                  <BalanceDonut 
                    label={balanceMode === "mass" ? "By mass" : "Impact weighted"} 
                    values={balanceMode === "mass" ? analysis.pyramid : analysis.perceivedPyramid} 
                  />
                </div>
                <div className="flex justify-center pt-1 shrink-0">
                  <Legend />
                </div>
                <p className="border-t border-ink-700 pt-1.5 mt-1 text-[11px] text-dim leading-relaxed shrink-0 line-clamp-2">
                  {verdict(analysis.pyramid)}
                </p>
              </>
            ) : (
              <div className="h-full flex-1 min-h-0 -m-1">
                <OdourProfile families={analysis.families} />
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
