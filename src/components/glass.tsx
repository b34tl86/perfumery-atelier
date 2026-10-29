import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";

/* Glass dashboard kit: shared by /overview and the /preview pages.
 * Styles live in globals.css under "Overview dashboard". */

export function Backdrop() {
  return <div aria-hidden className="ov-backdrop" />;
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <section className={`ov-card min-w-0 ${className}`}>{children}</section>;
}

export function CardHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[18px] font-semibold text-bright">{title}</h2>
        {sub && <p className="text-dim">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Figure({ label, value, note, icon, href, tone }: {
  label: string; value: string; note?: string; icon: IconName; href?: string; tone?: "warn" | "danger";
}) {
  const body = (
    <>
      <div className="min-w-0">
        <div className="text-[14px] text-dim">{label}</div>
        <div className="num mt-0.5 truncate text-[24px] font-medium text-bright">{value}</div>
        {note && <div className={`text-[13px] ${tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-mute"}`}>{note}</div>}
      </div>
      <span className="ov-chip grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-950">
        <Icon name={icon} width={20} height={20} />
      </span>
    </>
  );
  const cls = "ov-card flex min-w-0 items-center justify-between gap-4 px-5 py-4";
  return href ? (
    <Link href={href} className={`${cls} transition-colors hover:border-white/15`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Tile({ label, value, tone }: { label: string; value: ReactNode; tone?: "warn" | "danger" }) {
  return (
    <div className="ov-inset rounded-2xl px-4 py-3">
      <div className="text-[13px] text-mute">{label}</div>
      <div className={`num text-xl font-medium ${tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-bright"}`}>{value}</div>
    </div>
  );
}

/** A 270° ring that sweeps to its value once on load. */
export function Gauge({ value, color, children }: { value: number; color: string; children?: ReactNode }) {
  const r = 80, c = 2 * Math.PI * r, arc = c * 0.75;
  const off = arc * (1 - Math.min(Math.max(value, 0), 100) / 100);
  return (
    <div className="relative">
      <svg viewBox="0 0 200 200" className="w-full" role="img" aria-label={`${Math.round(value)} percent`}>
        <g transform="rotate(135 100 100)">
          <circle cx="100" cy="100" r={r} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${arc} ${c}`} />
          <circle
            cx="100" cy="100" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
            strokeDasharray={`${arc} ${c}`}
            className="ov-gauge"
            style={{ strokeDashoffset: off, "--gauge-from": arc } as CSSProperties}
          />
        </g>
      </svg>
      {children && <div className="absolute inset-x-0 top-[36%] text-center">{children}</div>}
    </div>
  );
}

/** Top, heart and base as three separated segments that grow in from the left. */
export function BalanceBar({ pyramid, delay = 0, height = 5 }: {
  pyramid: { top: number; heart: number; base: number }; delay?: number; height?: number;
}) {
  const parts = [
    { k: "top", v: pyramid.top },
    { k: "heart", v: pyramid.heart },
    { k: "base", v: pyramid.base },
  ].filter((p) => p.v > 0.5);
  const label = `top ${pyramid.top.toFixed(0)}%, heart ${pyramid.heart.toFixed(0)}%, base ${pyramid.base.toFixed(0)}%`;
  return (
    <div className="bar-in flex w-full gap-[3px]" style={{ height, animationDelay: `${delay}ms` }} role="img" aria-label={label} title={label}>
      {parts.map((p) => (
        <span key={p.k} className="rounded-full" style={{ flexGrow: p.v, flexBasis: 0, minWidth: 3, background: `var(--color-mark-${p.k})` }} />
      ))}
    </div>
  );
}

/** A thin progress line. */
export function Line({ value, max, color = "var(--color-jade)", delay = 0 }: { value: number; max: number; color?: string; delay?: number }) {
  return (
    <div className="h-[4px] w-full rounded-full bg-white/10">
      <div
        className="bar-in h-full rounded-full"
        style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, background: color, animationDelay: `${delay}ms` }}
      />
    </div>
  );
}

/** Thin vertical bars with a value on top and a label below. */
export function ThinBars({ data, height = 170 }: { data: [string, number][]; height?: number }) {
  const max = Math.max(1, ...data.map(([, n]) => n));
  return (
    <div className="flex items-end justify-between gap-2" style={{ height }}>
      {data.map(([label, n], k) => (
        <div key={label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${label}: ${n}`}>
          <span className="num text-[12px] text-dim">{n}</span>
          <span className="ov-rise w-[6px] rounded-full bg-bright" style={{ height: `${(n / max) * 100}%`, animationDelay: `${300 + k * 50}ms` }} />
          <span className="w-full truncate text-center text-[12px] capitalize text-mute">{label}</span>
        </div>
      ))}
    </div>
  );
}

export function IconDot({ icon, tone }: { icon: IconName; tone: "danger" | "warn" | "ok" }) {
  const c = { danger: "248 81 73", warn: "210 153 34", ok: "63 185 80" }[tone];
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ color: `rgb(${c})`, background: `rgb(${c} / 0.12)` }}>
      <Icon name={icon} width={14} height={14} />
    </span>
  );
}

export const th = "py-2 text-left text-[13px] font-medium text-mute";
export const tr = "border-b border-white/5 last:border-0";
