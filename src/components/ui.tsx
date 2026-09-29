import Link from "next/link";
import type { ReactNode } from "react";

export function Panel({
  title,
  right,
  children,
  className = "",
}: {
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-md border border-ink-700 bg-ink-900 ${className}`}
    >
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-ink-700 px-4 py-3">
          <h2 className="min-w-0 text-lg font-bold tracking-tight text-bright">
            {title}
          </h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "warn" | "danger" | "ok";
}) {
  const toneClass = {
    default: "text-bright",
    warn: "text-warn",
    danger: "text-danger",
    ok: "text-ok",
  }[tone];
  return (
    <div className="min-w-0 rounded-md border border-ink-700 bg-ink-900 px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-[0.1em] text-mute">{label}</div>
      <div className={`num mt-1 text-xl leading-none ${toneClass}`}>{value}</div>
      {sub && <div className="mt-1 text-[11px] text-mute">{sub}</div>}
    </div>
  );
}

const NOTE_CLASS: Record<string, string> = {
  top: "bg-top/15 text-top border-top/30",
  heart: "bg-heart/15 text-heart border-heart/30",
  base: "bg-base/15 text-base border-base/30",
};

export function NoteTag({ note }: { note: string }) {
  return (
    <span
      className={`inline-block rounded border px-1.5 py-px text-[10px] uppercase tracking-wide ${
        NOTE_CLASS[note] ?? "border-ink-600 bg-ink-800 text-dim"
      }`}
    >
      {note}
    </span>
  );
}

const STATUS_CLASS: Record<string, string> = {
  concept: "border-ink-600 bg-ink-800 text-dim",
  trial: "border-top/30 bg-top/10 text-top",
  refining: "border-warn/30 bg-warn/10 text-warn",
  approved: "border-ok/30 bg-ok/10 text-ok",
  archived: "border-ink-600 bg-ink-850 text-mute",
};

export function StatusTag({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded border px-1.5 py-px text-[10px] uppercase tracking-wide ${
        STATUS_CLASS[status] ?? STATUS_CLASS.concept
      }`}
    >
      {status}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded border border-ink-600 bg-ink-800 px-1.5 py-px text-[10px] text-dim">
      {children}
    </span>
  );
}

/** A horizontal three-part bar for the note pyramid. */
export function PyramidBar({
  pyramid,
  height = 8,
}: {
  pyramid: { top: number; heart: number; base: number };
  height?: number;
}) {
  return (
    <div
      className="flex w-full overflow-hidden rounded-full bg-ink-800"
      style={{ height }}
      title={`top ${pyramid.top.toFixed(1)}% · heart ${pyramid.heart.toFixed(
        1,
      )}% · base ${pyramid.base.toFixed(1)}%`}
    >
      <div style={{ width: `${pyramid.top}%`, background: "var(--color-mark-top)" }} />
      <div style={{ width: `${pyramid.heart}%`, background: "var(--color-mark-heart)" }} />
      <div style={{ width: `${pyramid.base}%`, background: "var(--color-mark-base)" }} />
    </div>
  );
}

/** A single-value meter, used for stock levels and IFRA headroom. */
/**
 * A label and its value, for read-only detail panels. The counterpart to a
 * form Field: same information, nothing editable, so a panel cannot be
 * mistaken for a form.
 */
export function Info({
  label,
  span = 1,
  mono,
  children,
}: {
  label: string;
  span?: 1 | 2 | 3 | 4;
  mono?: boolean;
  children: ReactNode;
}) {
  const cls = { 1: "", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4" }[span];
  return (
    <div className={`min-w-0 ${cls}`}>
      <dt className="text-xs font-semibold text-mute">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm text-dim ${mono ? "num" : ""}`}>{children}</dd>
    </div>
  );
}

/** Lays Info items out in columns. */
export function InfoGrid({ cols = 4, children }: { cols?: 1 | 2 | 3 | 4; children: ReactNode }) {
  const cls = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" }[cols];
  return <dl className={`grid ${cols === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-x-3 gap-y-2.5 ${cls}`}>{children}</dl>;
}

/** An absent value, so a blank never reads as a missing row. */
export function Unset() {
  return <span className="text-mute">—</span>;
}

export function Meter({
  value,
  max,
  tone = "gold",
}: {
  value: number;
  max: number;
  tone?: "gold" | "ok" | "warn" | "danger";
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const color = {
    gold: "var(--color-gold)",
    ok: "var(--color-ok)",
    warn: "var(--color-warn)",
    danger: "var(--color-danger)",
  }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
      <div style={{ width: `${pct}%`, background: color }} className="h-full" />
    </div>
  );
}

export function Button({
  children,
  variant = "default",
  ref,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger";
  /** So a caller can put focus back on the button that opened a mode. */
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const v = {
    default: "border-ink-600 bg-ink-800 text-dim hover:text-bright hover:border-ink-500",
    primary: "border-gold bg-gold text-ink-950 font-bold hover:bg-amber-400 shadow-sm",
    danger: "border-danger/30 bg-danger/10 text-danger hover:bg-danger/20",
  }[variant];
  const sizeCls = variant === "primary" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs font-medium";

  return (
    <button
      ref={ref}
      {...props}
      className={`rounded border transition-colors disabled:opacity-40 ${sizeCls} ${v} ${
        props.className ?? ""
      }`}
    >
      {children}
    </button>
  );
}

export function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded border border-ink-600 bg-ink-800 px-2.5 py-1 text-[11px] font-medium text-dim transition-colors hover:border-ink-500 hover:text-bright"
    >
      {children}
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-8 text-center text-xs text-mute">{children}</div>;
}

/** Table primitives — dense rows, sticky header, horizontal scroll on phones. */
export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-full overflow-auto max-h-[calc(100vh-160px)]">
      <table className="w-full min-w-max border-collapse text-xs">{children}</table>
    </div>
  );
}

// Tailwind cannot see classes built by interpolation, so alignment is mapped.
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function Th({
  children,
  align = "left",
  className = "",
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
}) {
  return (
    <th
      className={`sticky top-0 z-10 whitespace-nowrap border-b border-ink-700 bg-ink-850 px-4 py-3 text-xs font-semibold text-dim ${ALIGN[align]} ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  className = "",
  mono = false,
  onClick,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  mono?: boolean;
  /** Given a handler, the cell can stop a clickable row from also firing. */
  onClick?: (e: React.MouseEvent<HTMLTableCellElement>) => void;
}) {
  return (
    <td
      onClick={onClick}
      className={`whitespace-nowrap border-b border-ink-800 px-4 py-3 ${ALIGN[align]} ${
        mono ? "num" : ""
      } ${className}`}
    >
      {children}
    </td>
  );
}

export function Tr({
  children,
  onClick,
  title,
  className = "",
}: {
  children: ReactNode;
  /**
   * Makes the whole row the control. A row is not a button, so it also takes
   * focus and answers Enter and Space — otherwise the table is unreachable
   * without a mouse.
   */
  onClick?: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <tr
      className={`transition-colors hover:bg-ink-850 ${
        onClick ? "cursor-pointer focus:bg-ink-850 focus:outline-none" : ""
      } ${className}`}
      onClick={onClick}
      title={title}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick &&
        ((e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        })
      }
    >
      {children}
    </tr>
  );
}
