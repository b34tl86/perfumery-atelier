"use client";

import { useState, useId, useMemo } from "react";
import { n1 } from "@/lib/format";

/* ─────────── palette ─────────── */

const WAVE_COLOURS = [
  { stroke: "#38bdf8", fill: "#38bdf8" }, // sky-400
  { stroke: "#60a5fa", fill: "#60a5fa" }, // blue-400
  { stroke: "#22d3ee", fill: "#22d3ee" }, // cyan-400
  { stroke: "#818cf8", fill: "#818cf8" }, // indigo-400
  { stroke: "#a78bfa", fill: "#a78bfa" }, // violet-400
  { stroke: "#f472b6", fill: "#f472b6" }, // pink-400
];

/* ─────────── types ─────────── */

export interface WaveSeries {
  key: string;
  label: string;
  value: number;
  color?: string;
}

interface HoverState {
  x: number;
  y: number;
  series: WaveSeries & { color: string };
}

/* ─────────── math helpers ─────────── */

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

const NUM_STEPS = 25;

function computeSeriesPoints(
  sorted: (WaveSeries & { color: string })[],
  W: number,
  H: number,
  PAD: { t: number; b: number },
  emphasisCount?: number,
) {
  const plotH = H - PAD.t - PAD.b;
  const maxVal = Math.max(...sorted.map((s) => s.value), 1);
  const emph = emphasisCount ?? sorted.length;

  return sorted.map((s, si) => {
    const isEmph = si < emph;
    const phase = ((si * 37 + 13) % 11) / 11;
    const freq1 = 2.0 + (si % 3) * 0.4;
    const freq2 = 3.2 + ((si + 1) % 3) * 0.5;

    const valRatio = Math.max(0.12, s.value / maxVal);
    const ampMul = isEmph ? 1.0 : 0.45;

    const pts: { x: number; y: number }[] = [];
    for (let j = 0; j < NUM_STEPS; j++) {
      const u = j / (NUM_STEPS - 1);
      const baselineY =
        PAD.t + plotH - (valRatio * (plotH * 0.68) + plotH * 0.12);
      const wave1 =
        Math.sin(u * Math.PI * freq1 + phase * Math.PI * 2) *
        (plotH * 0.14 * Math.sqrt(valRatio) * ampMul);
      const wave2 =
        Math.cos(u * Math.PI * freq2 + phase * Math.PI) *
        (plotH * 0.07 * Math.sqrt(valRatio) * ampMul);

      const y = Math.max(
        PAD.t + 4,
        Math.min(PAD.t + plotH - 2, baselineY + wave1 + wave2),
      );
      pts.push({ x: u * W, y });
    }

    const linePath = getSmoothPath(pts);
    const areaPath = `${linePath} L ${W},${H} L 0,${H} Z`;

    return {
      series: s,
      isEmph,
      pts,
      linePath,
      areaPath,
    };
  });
}

function findClosestPoint(
  curves: ReturnType<typeof computeSeriesPoints>,
  mx: number,
  my: number,
  W: number,
): HoverState | null {
  const u = Math.max(0, Math.min(1, mx / W));
  const step = u * (NUM_STEPS - 1);
  const i0 = Math.floor(step);
  const i1 = Math.min(NUM_STEPS - 1, i0 + 1);
  const frac = step - i0;

  let bestDist = Infinity;
  let bestCurve: (typeof curves)[0] | null = null;
  let bestY = 0;

  for (const c of curves) {
    const yAtX = c.pts[i0].y + (c.pts[i1].y - c.pts[i0].y) * frac;
    const dist = Math.abs(my - yAtX);
    if (dist < bestDist) {
      bestDist = dist;
      bestCurve = c;
      bestY = yAtX;
    }
  }

  if (!bestCurve || bestDist > 55) return null;

  return {
    x: mx,
    y: bestY,
    series: bestCurve.series,
  };
}

/* ─────────── single hover badge ─────────── */

function SingleLineTooltip({
  hover,
  total,
  W,
  H,
}: {
  hover: HoverState;
  total: number;
  W: number;
  H: number;
}) {
  const leftPct = Math.max(12, Math.min(88, (hover.x / W) * 100));
  const topPct = (hover.y / H) * 100;

  return (
    <div
      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full transform rounded-md border border-ink-600 bg-ink-900/95 px-2.5 py-1 text-xs shadow-xl backdrop-blur-sm transition-all duration-75"
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        marginTop: "-10px",
      }}
    >
      <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px]">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: hover.series.color }}
        />
        <span className="font-medium text-bright">{hover.series.label}</span>
        <span className="num font-mono text-mute">
          {total > 0 ? `${n1((hover.series.value / total) * 100)}%` : ""}
          {hover.series.label.includes("more")
            ? ""
            : ` · ${hover.series.value}`}
        </span>
      </div>
    </div>
  );
}

/* ─────────── main chart (FormulaVisuals) ─────────── */

export function WaveChart({
  slices,
  height = 160,
}: {
  slices: WaveSeries[];
  height?: number;
}) {
  const uid = useId();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoverPoint, setHoverPoint] = useState<HoverState | null>(null);

  const total = useMemo(
    () => slices.reduce((s, x) => s + x.value, 0),
    [slices],
  );

  const sorted = useMemo(() => {
    return [...slices]
      .sort((a, b) => b.value - a.value)
      .map((s, i) => ({
        ...s,
        color: s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke,
      }));
  }, [slices]);

  const W = 500;
  const H = height;
  const PAD = { t: 16, b: 12 };

  const curves = useMemo(
    () => computeSeriesPoints(sorted, W, H, PAD),
    [sorted, W, H],
  );

  if (!slices.length || slices.every((s) => s.value === 0)) {
    return (
      <div
        className="grid place-items-center text-[11px] text-mute"
        style={{ height }}
      >
        nothing to show
      </div>
    );
  }

  const activeKey = hoverPoint?.series.key ?? hoveredKey;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    const my = ((e.clientY - r.top) / r.height) * H;
    const closest = findClosestPoint(curves, mx, my, W);
    setHoverPoint(closest);
    if (closest) setHoveredKey(closest.series.key);
    else setHoveredKey(null);
  };

  const handleMouseLeave = () => {
    setHoverPoint(null);
    setHoveredKey(null);
  };

  return (
    <div className="flex h-full items-center gap-3 p-2">
      {/* Chart container */}
      <div className="relative min-w-0 flex-1" style={{ height }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full cursor-crosshair overflow-visible"
          role="img"
          aria-label="Odour profile wave chart"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <defs>
            {sorted.map((s) => (
              <linearGradient
                key={s.key}
                id={`${uid}-grad-${s.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={s.color} stopOpacity={0.45} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>

          {/* Subtle gridlines */}
          {[0.25, 0.5, 0.75].map((frac) => (
            <line
              key={frac}
              x1={0}
              x2={W}
              y1={PAD.t + (H - PAD.t - PAD.b) * frac}
              y2={PAD.t + (H - PAD.t - PAD.b) * frac}
              stroke="var(--color-ink-800)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          ))}

          {/* Area fills */}
          {curves.map((c) => {
            const isActive = activeKey === c.series.key;
            return (
              <path
                key={`area-${c.series.key}`}
                d={c.areaPath}
                fill={`url(#${uid}-grad-${c.series.key})`}
                opacity={activeKey ? (isActive ? 0.8 : 0.12) : 0.45}
                className="transition-opacity duration-150"
              />
            );
          })}

          {/* Stroke curves */}
          {curves.map((c) => {
            const isActive = activeKey === c.series.key;
            return (
              <path
                key={`line-${c.series.key}`}
                d={c.linePath}
                fill="none"
                stroke={c.series.color}
                strokeWidth={isActive ? 2.8 : activeKey ? 1 : 1.6}
                opacity={activeKey ? (isActive ? 1 : 0.25) : 0.85}
                strokeLinecap="round"
                className="transition-all duration-150"
              />
            );
          })}

          {/* Indicator dot on active line */}
          {hoverPoint && (
            <>
              <line
                x1={hoverPoint.x}
                x2={hoverPoint.x}
                y1={0}
                y2={H}
                stroke="var(--color-ink-600)"
                strokeDasharray="3 3"
                strokeWidth="1"
                opacity={0.6}
              />
              <circle
                cx={hoverPoint.x}
                cy={hoverPoint.y}
                r={4}
                fill={hoverPoint.series.color}
                stroke="var(--color-ink-900)"
                strokeWidth={2}
              />
            </>
          )}
        </svg>

        {/* Hover label for ONLY the hovered line */}
        {hoverPoint && (
          <SingleLineTooltip
            hover={hoverPoint}
            total={total}
            W={W}
            H={H}
          />
        )}
      </div>

      {/* Legend */}
      <ul className="shrink-0 space-y-1.5">
        {sorted.map((s) => {
          const isActive = activeKey === s.key;
          return (
            <li
              key={s.key}
              onMouseEnter={() => setHoveredKey(s.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex cursor-pointer items-center gap-2 text-[10px] transition-opacity ${
                activeKey && !isActive ? "opacity-30" : "opacity-100"
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-sm"
                style={{ background: s.color }}
              />
              <span className={`truncate ${isActive ? "font-semibold text-bright" : "text-dim"}`}>
                {s.label}
              </span>
              <span className="num text-mute">
                {total > 0 ? n1((s.value / total) * 100) : "0.0"}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ─────────── compact variant for BenchHero ─────────── */

export function WaveChartCompact({
  slices,
  centreLabel,
  centreValue,
  height = 120,
  emphasisCount,
}: {
  slices: WaveSeries[];
  centreLabel?: string;
  centreValue?: string;
  height?: number;
  emphasisCount?: number;
}) {
  const uid = useId();
  const [hoverPoint, setHoverPoint] = useState<HoverState | null>(null);

  const total = useMemo(
    () => slices.reduce((s, x) => s + x.value, 0),
    [slices],
  );

  const sorted = useMemo(() => {
    return [...slices]
      .sort((a, b) => b.value - a.value)
      .map((s, i) => ({
        ...s,
        color: s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke,
      }));
  }, [slices]);

  const W = 500;
  const H = height;
  const PAD = { t: 16, b: 12 };

  const curves = useMemo(
    () => computeSeriesPoints(sorted, W, H, PAD, emphasisCount),
    [sorted, W, H, emphasisCount],
  );

  if (!slices.length || slices.every((s) => s.value === 0)) {
    return (
      <div
        className="grid place-items-center text-[11px] text-mute"
        style={{ height }}
      >
        nothing to show
      </div>
    );
  }

  const activeKey = hoverPoint?.series.key ?? null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * W;
    const my = ((e.clientY - r.top) / r.height) * H;
    const closest = findClosestPoint(curves, mx, my, W);
    setHoverPoint(closest);
  };

  const handleMouseLeave = () => {
    setHoverPoint(null);
  };

  return (
    <div className="relative overflow-visible" style={{ height }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full cursor-crosshair overflow-visible"
        role="img"
        aria-label="Bench materials family wave chart"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          {sorted.map((s, i) => {
            const isEmph = i < (emphasisCount ?? sorted.length);
            return (
              <linearGradient
                key={s.key}
                id={`${uid}-cgrad-${s.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={s.color}
                  stopOpacity={isEmph ? 0.6 : 0.15}
                />
                <stop
                  offset="100%"
                  stopColor={s.color}
                  stopOpacity={isEmph ? 0.05 : 0.01}
                />
              </linearGradient>
            );
          })}
        </defs>

        {/* Subtle background gridlines */}
        {[0.3, 0.6, 0.85].map((frac) => (
          <line
            key={frac}
            x1={0}
            x2={W}
            y1={PAD.t + (H - PAD.t - PAD.b) * frac}
            y2={PAD.t + (H - PAD.t - PAD.b) * frac}
            stroke="var(--color-ink-800)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        ))}

        {/* Area fills */}
        {curves.map((c) => {
          const isActive = activeKey === c.series.key;
          return (
            <path
              key={`area-${c.series.key}`}
              d={c.areaPath}
              fill={`url(#${uid}-cgrad-${c.series.key})`}
              opacity={
                activeKey
                  ? isActive
                    ? 0.85
                    : 0.1
                  : c.isEmph
                    ? 0.55
                    : 0.2
              }
              className="transition-opacity duration-150"
            />
          );
        })}

        {/* Lines */}
        {curves.map((c) => {
          const isActive = activeKey === c.series.key;
          return (
            <path
              key={`line-${c.series.key}`}
              d={c.linePath}
              fill="none"
              stroke={c.series.color}
              strokeWidth={
                isActive ? 2.8 : activeKey ? 0.8 : c.isEmph ? 2 : 1
              }
              opacity={
                activeKey
                  ? isActive
                    ? 1
                    : 0.2
                  : c.isEmph
                    ? 0.95
                    : 0.4
              }
              strokeLinecap="round"
              className="transition-all duration-150"
            />
          );
        })}

        {/* Dot on active line */}
        {hoverPoint && (
          <>
            <line
              x1={hoverPoint.x}
              x2={hoverPoint.x}
              y1={0}
              y2={H}
              stroke="var(--color-ink-600)"
              strokeDasharray="3 3"
              strokeWidth="1"
              opacity={0.6}
            />
            <circle
              cx={hoverPoint.x}
              cy={hoverPoint.y}
              r={4.5}
              fill={hoverPoint.series.color}
              stroke="var(--color-ink-900)"
              strokeWidth={2}
            />
          </>
        )}
      </svg>

      {/* Floating tooltip for ONLY the hovered line */}
      {hoverPoint && (
        <SingleLineTooltip
          hover={hoverPoint}
          total={total}
          W={W}
          H={H}
        />
      )}

      {/* Centre overlay */}
      {(centreLabel || centreValue) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center transition-all duration-150">
          {hoverPoint ? (
            <>
              <span
                className="text-base font-semibold drop-shadow-md"
                style={{ color: hoverPoint.series.color }}
              >
                {hoverPoint.series.label}
              </span>
              <span className="num font-mono text-[10px] uppercase tracking-wide text-bright drop-shadow-md">
                {hoverPoint.series.value} materials
                {total > 0
                  ? ` (${n1((hoverPoint.series.value / total) * 100)}%)`
                  : ""}
              </span>
            </>
          ) : (
            <>
              {centreValue && (
                <span className="text-lg font-medium text-bright drop-shadow-md">
                  {centreValue}
                </span>
              )}
              {centreLabel && (
                <span className="text-[9px] uppercase tracking-wide text-mute drop-shadow-md">
                  {centreLabel}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
