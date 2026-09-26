"use client";

import { useState } from "react";

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/**
 * A ring for a genuine part-to-whole split of a few categories.
 *
 * Deliberately limited: arc length is harder to compare than bar length, so
 * this is only worth using where the slices are few and the whole is the
 * point — note structure, not a long tail of odour families.
 */
export function Donut({
  slices,
  size = 148,
  thickness = 18,
  centreLabel,
  centreValue,
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  centreLabel?: string;
  centreValue?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);

  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  // A 2px gap on the surface keeps adjacent fills legible.
  const GAP = 2;

  if (total <= 0) {
    return (
      <div
        className="grid place-items-center text-[11px] text-mute"
        style={{ height: size }}
      >
        nothing to show
      </div>
    );
  }

  // Prefix sums rather than a running variable: a closure reassigned during
  // render is not safe across re-renders.
  const visible = slices.filter((s) => s.value > 0);
  const starts = visible.reduce<number[]>(
    (acc, s, i) => [...acc, (acc[i] ?? 0) + (s.value / total) * circumference],
    [0],
  );
  const arcs = visible.map((s, i) => {
    const frac = s.value / total;
    return {
      ...s,
      frac,
      len: Math.max(0, frac * circumference - GAP),
      offset: starts[i],
    };
  });

  const active = hover ? arcs.find((a) => a.key === hover) : null;

  return (
    <div className="flex items-center gap-4">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={slices.map((s) => `${s.label} ${((s.value / total) * 100).toFixed(1)}%`).join(", ")}
        className="shrink-0"
      >
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--color-ink-800)" strokeWidth={thickness} />
        <g transform={`rotate(-90 ${c} ${c})`}>
          {arcs.map((a) => (
            <circle
              key={a.key}
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke={a.color}
              strokeWidth={hover === a.key ? thickness + 3 : thickness}
              strokeDasharray={`${a.len} ${circumference - a.len}`}
              strokeDashoffset={-a.offset}
              className="transition-[stroke-width] duration-150"
              onMouseEnter={() => setHover(a.key)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </g>
        <text
          x={c}
          y={c - 2}
          textAnchor="middle"
          className="fill-[var(--color-bright)] text-[15px]"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {active ? `${((active.value / total) * 100).toFixed(1)}%` : (centreValue ?? "")}
        </text>
        <text
          x={c}
          y={c + 13}
          textAnchor="middle"
          className="fill-[var(--color-mute)] text-[9px] uppercase"
          style={{ letterSpacing: "0.08em" }}
        >
          {active ? active.label : (centreLabel ?? "")}
        </text>
      </svg>

      {/* Every slice is also named and valued, so identity is never colour alone. */}
      <ul className="min-w-0 flex-1 space-y-1">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setHover(s.key)}
            onMouseLeave={() => setHover(null)}
            className={`flex items-baseline gap-2 text-[11px] transition-opacity ${
              hover && hover !== s.key ? "opacity-50" : ""
            }`}
          >
            <i
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: s.color }}
              aria-hidden
            />
            <span className="flex-1 truncate text-dim">{s.label}</span>
            <span className="num text-mute">
              {total > 0 ? ((s.value / total) * 100).toFixed(1) : "0.0"}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
