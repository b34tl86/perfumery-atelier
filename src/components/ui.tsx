"use client";

import Link from "next/link";
import React, { type ReactNode } from "react";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  value: string;
  onClear?: () => void;
  containerClassName?: string;
  inputClassName?: string;
  showIcon?: boolean;
  showClear?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

/**
 * SearchInput — Unified dark-mode IDE styled search box.
 * Standardizes border-ink-700, bg-ink-900, focus-within:border-jade,
 * 12x12 SVG icon, and integrated clear button.
 */
export function SearchInput({
  value,
  onChange,
  onClear,
  containerClassName = "",
  inputClassName = "",
  showIcon = true,
  showClear = true,
  placeholder = "Search…",
  ref,
  onKeyDown,
  ...rest
}: SearchInputProps) {
  const hasWidth = /(^|\s)(w-\S+|min-w-\S+|flex-1)(\s|$)/.test(containerClassName);
  const widthClass = hasWidth ? "" : "w-full";

  const handleClear = () => {
    if (onClear) onClear();
    if (onChange) {
      const syntheticEvent = {
        target: { value: "" },
        currentTarget: { value: "" },
      } as React.ChangeEvent<HTMLInputElement>;
      onChange(syntheticEvent);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && value) {
      e.stopPropagation();
      handleClear();
    }
    if (onKeyDown) onKeyDown(e);
  };

  return (
    <div
      className={`relative flex items-center gap-2 rounded border border-ink-700 bg-ink-900 px-2.5 py-1.5 transition-colors hover:border-ink-600 focus-within:border-jade ${widthClass} ${containerClassName}`}
    >
      {showIcon && (
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className="text-mute shrink-0 select-none"
          aria-hidden="true"
        >
          <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 8l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}

      <input
        ref={ref}
        type="text"
        value={value}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full bg-transparent border-0 outline-none p-0 text-xs text-bright placeholder:text-mute focus:outline-none focus:ring-0 ${inputClassName}`}
        {...rest}
      />

      {showClear && Boolean(value) && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleClear}
          className="text-mute hover:text-bright text-xs leading-none transition-colors px-0.5"
          aria-label="Clear search"
        >
          ×
        </button>
      )}
    </div>
  );
}

/**
 * A flush, unbounded container for dense, structural data (like main tables).
 * Avoids the generic "card" look by stripping outer borders and backgrounds,
 * letting the data sit clean against the canvas.
 */
export function DataSection({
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
    <section className={`min-w-0 flex flex-col ${className}`}>
      {title && (
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pb-2 mb-2 border-b border-ink-800">
          <h2 className="min-w-0 text-[13px] font-semibold text-bright">{title}</h2>
          {right}
        </header>
      )}
      <div className="min-w-0">
        {children}
      </div>
    </section>
  );
}

/**
 * Panel — a named section container.
 * The default variant is borderless on the interior, framed with a subtle
 * border. Use variant="inset" for nested panels (sub-sections within a panel).
 */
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
      className={`min-w-0 rounded-lg border border-ink-700 bg-ink-900 ${className}`}
    >
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink-700 px-4 py-3">
          <h2 className="min-w-0 text-[13px] font-semibold tracking-[-0.01em] text-bright">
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
    <div className="min-w-0 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2.5">
      <div className="text-[11px] font-medium text-mute">{label}</div>
      <div className={`num mt-1 text-xl leading-none ${toneClass}`}>{value}</div>
      {sub && <div className="mt-1 text-[11px] text-mute">{sub}</div>}
    </div>
  );
}

/*
 * Note and status tags keep uppercase — they are genuine categorical labels
 * (top / heart / base, concept / trial / approved) not decorative treatments.
 */
const NOTE_CLASS: Record<string, string> = {
  top:   "bg-top/10 text-top border-top/25",
  heart: "bg-heart/10 text-heart border-heart/25",
  base:  "bg-base/10 text-base border-base/25",
};

export function NoteTag({ note }: { note: string }) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-[11px] capitalize font-medium ${
        NOTE_CLASS[note] ?? "border-ink-600 bg-ink-800 text-dim"
      }`}
    >
      {note}
    </span>
  );
}

const STATUS_CLASS: Record<string, string> = {
  concept:  "border-ink-600 bg-ink-800 text-dim",
  trial:    "border-top/25 bg-top/10 text-top",
  refining: "border-warn/25 bg-warn/10 text-warn",
  approved: "border-ok/25 bg-ok/10 text-ok",
  archived: "border-ink-600 bg-ink-850 text-mute",
};

export function StatusTag({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-[11px] capitalize font-medium ${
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
      <dt className="text-[11px] font-medium text-mute">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm text-dim ${mono ? "num" : ""}`}>{children}</dd>
    </div>
  );
}

/** Lays Info items out in columns. */
export function InfoGrid({ cols = 4, children }: { cols?: 1 | 2 | 3 | 4; children: ReactNode }) {
  const cls = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" }[cols];
  return <dl className={`grid ${cols === 1 ? "grid-cols-1" : "grid-cols-2"} gap-x-3 gap-y-2.5 ${cls}`}>{children}</dl>;
}

/** An absent value, so a blank never reads as a missing row. */
export function Unset() {
  return <span className="text-mute">—</span>;
}

/** A single-value meter, used for stock levels and IFRA headroom. */
export function Meter({
  value,
  max,
  tone = "jade",
}: {
  value: number;
  max: number;
  tone?: "jade" | "ok" | "warn" | "danger";
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const color = {
    jade:   "var(--color-jade)",
    ok:     "var(--color-ok)",
    warn:   "var(--color-warn)",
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
    primary: "border-jade-dim bg-jade text-ink-950 font-semibold hover:brightness-110 shadow-sm",
    danger:  "border-danger/30 bg-danger/10 text-danger hover:bg-danger/20",
  }[variant];
  const sizeCls = variant === "primary" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs font-medium";

  return (
    <button
      ref={ref}
      {...props}
      className={`rounded-md border transition-colors disabled:opacity-40 ${sizeCls} ${v} ${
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
      className="rounded-md border border-ink-600 bg-ink-800 px-2.5 py-1 text-[11px] font-medium text-dim transition-colors hover:border-ink-500 hover:text-bright"
    >
      {children}
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-8 text-center text-xs text-mute">{children}</div>;
}

/** Table primitives — dense rows, sticky header, horizontal scroll on phones. */
export function TableWrap({
  children,
  fit = false,
  className = "",
}: {
  children: ReactNode;
  fit?: boolean;
  className?: string;
}) {
  return (
    <div className={`max-w-full overflow-x-auto ${fit ? "overflow-y-visible" : "overflow-auto max-h-[calc(100vh-160px)]"} ${className}`}>
      <table className={`w-full border-collapse text-xs ${fit ? "min-w-0" : "min-w-max"}`}>{children}</table>
    </div>
  );
}

// Tailwind cannot see classes built by interpolation, so alignment is mapped.
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function Th({
  children,
  align = "left",
  className = "",
  dense = false,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  dense?: boolean;
}) {
  return (
    <th
      className={`sticky top-0 z-10 whitespace-nowrap border-b border-ink-700 bg-ink-850 ${
        dense ? "px-2.5 py-1.5 text-[10px]" : "px-3.5 py-2 text-[11px]"
      } font-medium text-dim ${ALIGN[align]} ${className}`}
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
  dense = false,
  onClick,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  mono?: boolean;
  dense?: boolean;
  onClick?: (e: React.MouseEvent<HTMLTableCellElement>) => void;
}) {
  return (
    <td
      onClick={onClick}
      className={`border-b border-ink-800 ${
        dense ? "px-2.5 py-1.5 text-[11px]" : "px-3.5 py-2 whitespace-nowrap"
      } ${ALIGN[align]} ${mono ? "num" : ""} ${className}`}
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
  onClick?: React.MouseEventHandler<HTMLTableRowElement>;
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
            e.currentTarget.click();
          }
        })
      }
    >
      {children}
    </tr>
  );
}

export function SortTh<T extends string>({
  k,
  sort,
  desc,
  onSort,
  children,
  align = "left",
  leftAccessory,
}: {
  k: T;
  sort: T;
  desc: boolean;
  onSort: (k: T) => void;
  children: React.ReactNode;
  align?: "left" | "right";
  leftAccessory?: React.ReactNode;
}) {
  return (
    <Th align={align}>
      <div className={`flex items-center gap-1.5 ${align === "right" ? "justify-end" : ""}`}>
        {leftAccessory}
        <button type="button" onClick={() => onSort(k)} className="uppercase hover:text-bright flex items-center gap-1">
          {children}
          {sort === k && <span className="text-jade">{desc ? "▼" : "▲"}</span>}
        </button>
      </div>
    </Th>
  );
}
