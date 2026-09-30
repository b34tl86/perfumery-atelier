"use client";

import { useState, useId } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { n1 } from "@/lib/format";

/* ─────────── palette ─────────── */

const WAVE_COLOURS = [
  { stroke: "#3b82f6", fill: "#3b82f6" },   // blue-500
  { stroke: "#60a5fa", fill: "#60a5fa" },   // blue-400
  { stroke: "#22d3ee", fill: "#22d3ee" },   // cyan-400
  { stroke: "#818cf8", fill: "#818cf8" },   // indigo-400
  { stroke: "#a78bfa", fill: "#a78bfa" },   // violet-400
  { stroke: "#f472b6", fill: "#f472b6" },   // pink-400
];

/* ─────────── types ─────────── */

export interface WaveSeries {
  key: string;
  label: string;
  value: number;
  color?: string;
}

/* ─────────── tooltip ─────────── */

type TooltipItem = {
  dataKey?: string;
  color?: string;
  name?: string;
  value?: number;
};

type WaveTooltipProps = {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string | number;
};

function WaveTooltip({ active, payload, label }: WaveTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-ink-700 bg-ink-900 px-2 py-1.5 text-[11px] shadow-lg">
      <p className="mb-1 font-medium text-bright">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-dim">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: p.color }}
          />
          <span className="flex-1">{p.name}</span>
          <span className="num text-bright">{n1(p.value ?? 0)}%</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Tooltip for WaveChartCompact — shows each family's name, count and share.
 * Uses the original slice data (not the synthetic wave values) for accuracy.
 */
type CompactTooltipProps = {
  active?: boolean;
  payload?: TooltipItem[];
  sortedSlices?: WaveSeries[];
  total?: number;
};

function CompactTooltip({
  active,
  payload,
  sortedSlices,
  total = 0,
}: CompactTooltipProps) {
  if (!active || !payload?.length || !sortedSlices) return null;
  return (
    <div className="rounded border border-ink-700 bg-ink-900 px-2.5 py-2 text-[11px] shadow-lg min-w-[140px]">
      <p className="mb-1.5 text-[9px] uppercase tracking-wide text-mute">Odour families</p>
      {sortedSlices.map((s: WaveSeries, i: number) => {
        const pct = total > 0 ? (s.value / total) * 100 : 0;
        return (
          <div key={s.key} className="flex items-center gap-2 py-0.5 text-dim">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke }}
            />
            <span className="flex-1 truncate">{s.label}</span>
            <span className="num text-mute">{s.value}</span>
            <span className="num text-bright">{n1(pct)}%</span>
          </div>
        );
      })}
    </div>
  );
}

/* ─────────── main chart ─────────── */

/**
 * Smooth wavy area chart with dark-blue gradient fills.
 *
 * Accepts the same data shape as the old OdourProfile donut:
 *   { key, label, value (percent) }
 *
 * The chart fans the series across synthetic x-axis points to create the
 * characteristic "wave" look. Each series gets a gradient fill that fades
 * from opaque at the line to transparent at the baseline.
 */
export function WaveChart({
  slices,
  height = 160,
}: {
  slices: WaveSeries[];
  height?: number;
}) {
  const uid = useId();
  const [hover, setHover] = useState<string | null>(null);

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

  const total = slices.reduce((s, x) => s + x.value, 0);
  const sorted = [...slices].sort((a, b) => b.value - a.value);

  // Create smooth wave data: 7 synthetic time points with gentle variations
  // so the area chart has a flowing wave appearance.
  const POINTS = 7;
  const labels = ["", "", "", "", "", "", ""];
  const seed = sorted.reduce((h, s) => h + s.value * 17, 0); // deterministic

  const data = Array.from({ length: POINTS }, (_, i) => {
    const row: Record<string, number | string> = { name: labels[i] };
    sorted.forEach((s, si) => {
      // Create gentle wave motion: base value ± variation
      const base = s.value;
      // Use a deterministic wave pattern per series
      const phase = ((seed + si * 37) % 11) / 11;
      const wave =
        Math.sin((i / (POINTS - 1)) * Math.PI * 2 + phase * Math.PI * 2) *
        (base * 0.25);
      const wave2 =
        Math.cos((i / (POINTS - 1)) * Math.PI * 3 + phase * Math.PI) *
        (base * 0.12);
      row[s.key] = Math.max(0, base + wave + wave2);
    });
    return row;
  });

  return (
    <div className="flex h-full items-center gap-3 p-2">
      {/* Chart area */}
      <div className="min-w-0 flex-1" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
          >
            <defs>
              {sorted.map((s, i) => {
                const c =
                  s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].fill;
                return (
                  <linearGradient
                    key={s.key}
                    id={`${uid}-grad-${s.key}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={c} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={c} stopOpacity={0.03} />
                  </linearGradient>
                );
              })}
            </defs>

            <XAxis dataKey="name" hide />
            <YAxis hide domain={[0, "auto"]} />

            <RechartsTooltip
              content={<WaveTooltip />}
              cursor={{
                stroke: "var(--color-ink-500)",
                strokeWidth: 1,
                strokeDasharray: "4 4",
              }}
            />

            {sorted.map((s, i) => {
              const c =
                s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke;
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={c}
                  strokeWidth={hover === s.key ? 2.5 : 1.5}
                  fill={`url(#${uid}-grad-${s.key})`}
                  fillOpacity={hover && hover !== s.key ? 0.15 : 1}
                  strokeOpacity={hover && hover !== s.key ? 0.3 : 1}
                  isAnimationActive={true}
                  animationDuration={800}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                />
              );
            })}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <ul className="shrink-0 space-y-1.5">
        {sorted.map((s, i) => {
          const c = s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke;
          return (
            <li
              key={s.key}
              onMouseEnter={() => setHover(s.key)}
              onMouseLeave={() => setHover(null)}
              className={`flex items-center gap-2 text-[10px] transition-opacity ${
                hover && hover !== s.key ? "opacity-40" : ""
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-sm"
                style={{ background: c }}
              />
              <span className="text-dim">{s.label}</span>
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

/**
 * A smaller wave chart for the BenchHero card, replacing the Donut.
 * Same smooth wave look, but more compact with a centre stat overlay.
 *
 * `emphasisCount` — how many of the top-ranked slices to emphasise.
 * Those get thicker strokes, stronger gradient fills, and more wave amplitude.
 * The rest are rendered as subtle background waves.
 */
export function WaveChartCompact({
  slices,
  centreLabel,
  centreValue,
  height = 100,
  emphasisCount,
}: {
  slices: WaveSeries[];
  centreLabel?: string;
  centreValue?: string;
  height?: number;
  /** How many top slices to visually emphasise (thicker stroke, stronger fill). */
  emphasisCount?: number;
}) {
  const uid = useId();
  const [hover, setHover] = useState<string | null>(null);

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

  const total = slices.reduce((s, x) => s + x.value, 0);
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  const emph = emphasisCount ?? sorted.length; // default: all emphasised

  const POINTS = 9;
  const seed = sorted.reduce((h, s) => h + s.value * 17, 0);

  const data = Array.from({ length: POINTS }, (_, i) => {
    const row: Record<string, number | string> = { name: "" };
    sorted.forEach((s, si) => {
      const base = s.value;
      const isEmph = si < emph;
      // Emphasised series get bigger, more expressive waves
      const ampMul = isEmph ? 0.35 : 0.15;
      const amp2Mul = isEmph ? 0.18 : 0.06;
      const phase = ((seed + si * 37) % 11) / 11;
      const wave =
        Math.sin((i / (POINTS - 1)) * Math.PI * 2 + phase * Math.PI * 2) *
        (base * ampMul);
      const wave2 =
        Math.cos((i / (POINTS - 1)) * Math.PI * 3 + phase * Math.PI) *
        (base * amp2Mul);
      row[s.key] = Math.max(0, base + wave + wave2);
    });
    return row;
  });

  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <defs>
            {sorted.map((s, i) => {
              const c =
                s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].fill;
              const isEmph = i < emph;
              return (
                <linearGradient
                  key={s.key}
                  id={`${uid}-cgrad-${s.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={c} stopOpacity={isEmph ? 0.6 : 0.15} />
                  <stop offset="100%" stopColor={c} stopOpacity={isEmph ? 0.05 : 0.01} />
                </linearGradient>
              );
            })}
          </defs>
          <XAxis dataKey="name" hide />
          <YAxis hide domain={[0, "auto"]} />
          <RechartsTooltip
            content={<CompactTooltip sortedSlices={sorted} total={total} />}
            cursor={{
              stroke: "var(--color-ink-500)",
              strokeWidth: 1,
              strokeDasharray: "4 4",
            }}
          />
          {/* Render non-emphasised (background) series first */}
          {sorted.map((s, i) => {
            if (i < emph) return null;
            const c =
              s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke;
            return (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={c}
                strokeWidth={0.8}
                strokeOpacity={0.4}
                fill={`url(#${uid}-cgrad-${s.key})`}
                fillOpacity={0.5}
                isAnimationActive={true}
                animationDuration={800}
              />
            );
          })}
          {/* Render emphasised (top N) series on top */}
          {sorted.map((s, i) => {
            if (i >= emph) return null;
            const c =
              s.color ?? WAVE_COLOURS[i % WAVE_COLOURS.length].stroke;
            return (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={c}
                strokeWidth={hover === s.key ? 3 : 2}
                strokeOpacity={hover && hover !== s.key ? 0.4 : 1}
                fill={`url(#${uid}-cgrad-${s.key})`}
                fillOpacity={hover && hover !== s.key ? 0.3 : 1}
                isAnimationActive={true}
                animationDuration={800}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>

      {/* Centre overlay */}
      {(centreLabel || centreValue) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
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
        </div>
      )}
    </div>
  );
}
