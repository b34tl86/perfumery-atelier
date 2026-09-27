"use client";

import { useMemo, useState } from "react";
import type { FormulaAnalysis } from "@/lib/calc";
import { temporalArc } from "@/lib/calc";
import { Panel } from "./ui";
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

function BalanceBar({
  label,
  values,
}: {
  label: string;
  values: Record<Position, number>;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-wide text-mute">{label}</span>
        <span className="num text-[10px] text-mute">
          {POSITIONS.map((p) => n1(values[p])).join(" / ")}
        </span>
      </div>
      {/* 2px surface gaps between segments keep adjacent fills readable. */}
      <div className="flex h-6 w-full gap-[2px] overflow-hidden rounded">
        {POSITIONS.map((p) => {
          const v = values[p];
          if (v <= 0) return null;
          return (
            <div
              key={p}
              className="relative grid place-items-center overflow-hidden first:rounded-l last:rounded-r"
              style={{ width: `${v}%`, background: MARK[p] }}
              title={`${labelize(p)} ${n1(v)}%`}
            >
              {/* Direct-label only where the segment can actually hold it. */}
              {v >= 12 && (
                <span className="num text-[10px] font-semibold text-ink-950">{n1(v)}%</span>
              )}
            </div>
          );
        })}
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

function OdourProfile({ families }: { families: { family: string; pct: number }[] }) {
  const max = Math.max(...families.map((f) => f.pct), 1);
  if (families.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

  return (
    <div className="space-y-1 p-3">
      {families.map((f) => (
        <div key={f.family} className="group flex items-center gap-2">
          <span className="w-20 shrink-0 truncate text-[11px] text-dim" title={labelize(f.family)}>
            {labelize(f.family)}
          </span>
          <div className="relative h-4 flex-1 rounded bg-ink-800">
            <div
              className="h-full rounded transition-[width]"
              style={{
                width: `${(f.pct / max) * 100}%`,
                // Sequential: one hue, more is stronger.
                background: `color-mix(in oklab, var(--color-gold) ${Math.round(
                  45 + (f.pct / max) * 55,
                )}%, var(--color-ink-700))`,
              }}
            />
          </div>
          <span className="num w-12 shrink-0 text-right text-[11px] text-mute">
            {n1(f.pct)}%
          </span>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- temporal arc */

function TemporalArcChart({ analysis }: { analysis: FormulaAnalysis }) {
  const arc = useMemo(() => temporalArc(analysis), [analysis]);
  const [hover, setHover] = useState<number | null>(null);

  const W = 560;
  const H = 190;
  const PAD = { l: 30, r: 12, t: 10, b: 24 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  if (arc.points.length === 0 || analysis.lines.length === 0)
    return <div className="px-3 py-8 text-center text-xs text-mute">No materials dosed.</div>;

  // Log time: 3 min to the horizon, so the opening is legible next to a musk.
  const lo = Math.log(arc.tMin);
  const span = Math.log(arc.horizon) - lo;
  const x = (h: number) => PAD.l + ((Math.log(Math.max(h, arc.tMin)) - lo) / span) * plotW;
  const y = (v: number) => PAD.t + plotH - (v / 100) * plotH;

  const path = (key: Position | "total") =>
    arc.points
      .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.hour).toFixed(1)},${y(p[key]).toFixed(1)}`)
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
    <div className="p-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Perceived intensity of each note position over time"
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
              className="fill-[var(--color-mute)] text-[9px]"
            >
              {t.label}
            </text>
          </g>
        ))}
        <text x={2} y={y(100) + 3} className="fill-[var(--color-mute)] text-[9px]">
          100
        </text>
        <text x={8} y={y(0) + 3} className="fill-[var(--color-mute)] text-[9px]">
          0
        </text>

        {/* Total sits behind as context, not as a fourth categorical series. */}
        <path d={path("total")} fill="none" stroke="var(--color-ink-600)" strokeWidth="2" />
        {POSITIONS.map((p) => (
          <path key={p} d={path(p)} fill="none" stroke={MARK[p]} strokeWidth="2" />
        ))}

        {active && (
          <>
            <line
              x1={x(active.hour)}
              x2={x(active.hour)}
              y1={PAD.t}
              y2={PAD.t + plotH}
              stroke="var(--color-ink-500)"
              strokeWidth="1"
            />
            {POSITIONS.map((p) => (
              <circle
                key={p}
                cx={x(active.hour)}
                cy={y(active[p])}
                r="3.5"
                fill={MARK[p]}
                stroke="var(--color-ink-900)"
                strokeWidth="2"
              />
            ))}
          </>
        )}
      </svg>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <Legend />
        <div className="num text-[10px] text-mute">
          {active ? (
            <>
              {active.hour < 1 ? `${Math.round(active.hour * 60)} min` : `${n1(active.hour)} h`} ·
              top {n1(active.top)} · heart {n1(active.heart)} · base {n1(active.base)}
            </>
          ) : (
            <>hover for values</>
          )}
        </div>
      </div>

      <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-ink-700 pt-2 text-[10px]">
        <div>
          <dt className="uppercase tracking-wide text-mute">Heart takes over</dt>
          <dd className="num text-dim">
            {arc.handover.topToHeart == null ? "—" : `${n1(arc.handover.topToHeart)} h`}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">Base takes over</dt>
          <dd className="num text-dim">
            {arc.handover.heartToBase == null ? "—" : `${n1(arc.handover.heartToBase)} h`}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-mute">Down to 10%</dt>
          <dd className="num text-dim">{n1(arc.fadeHour)} h</dd>
        </div>
      </dl>
    </div>
  );
}

/* --------------------------------------------------------------------- export */

export function FormulaVisuals({ analysis }: { analysis: FormulaAnalysis }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
      <Panel title="Temporal arc" className="xl:col-span-2">
        <TemporalArcChart analysis={analysis} />
        <p className="border-t border-ink-700 px-3 py-2 text-[10px] text-mute">
          Modelled: each material decays exponentially to 5% of its strength at its
          recorded tenacity, weighted by odour impact and dose. Useful for comparing
          two drafts of the same formula, not for predicting wear time.
        </p>
      </Panel>

      <Panel title="Pyramid balance" className="xl:col-span-1">
        <div className="space-y-3 p-3">
          <BalanceBar label="By mass" values={analysis.pyramid} />
          <BalanceBar label="Impact weighted" values={analysis.perceivedPyramid} />
          <Legend />
          <p className="border-t border-ink-700 pt-2 text-[11px] text-dim">
            {verdict(analysis.pyramid)}
          </p>
        </div>
      </Panel>

      <Panel title="Odour profile" className="lg:col-span-2 xl:col-span-1">
        <OdourProfile families={analysis.families} />
      </Panel>
    </div>
  );
}
