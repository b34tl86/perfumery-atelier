"use client";

import Link from "next/link";
import React, { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { boxFigure, fromShown, shownCode } from "@/lib/currency";
import { shownNumber } from "@/lib/format";
import { asToast, asWindow, blend, settle, sliding, wiping } from "@/lib/motion";
import { columnsOf, type Heading } from "@/lib/tableColumns";
import { usePin } from "@/lib/usePin";
import { useBenchPrefs } from "./bench-prefs";
import { setHidden, useHidden } from "./column-store";

/** A link, or the same text without one for somebody who may not open the page. */
export function MaybeLink({ href, ...rest }: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string | undefined }) {
  return href ? <Link href={href} {...rest} /> : <span title={rest.title} className={rest.className?.replace(/hover:\S+/g, "")}>{rest.children}</span>;
}

/** A number box that can be emptied and retyped: its 0 comes back only when the box is left. */
export function NumberInput({ value, onChange, onBlur, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "type"> & { value: number | string }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      {...rest}
      type="number"
      value={shownNumber(typed, value)}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange?.(e);
      }}
      onBlur={(e) => {
        setTyped(null);
        // React leaves "05" alone, since it equals 5.
        e.target.value = String(value);
        onBlur?.(e);
      }}
    />
  );
}

/** A cost box in the currency on screen. It gives back AED, and left alone the exact saved figure stays. */
export function MoneyInput({ value, onValue, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "type" | "step" | "onChange" | "onBlur"> & { value: number | ""; onValue: (aed: number | "") => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      {...rest}
      type="number"
      step="any"
      value={typed ?? (value === "" ? "" : boxFigure(value))}
      onChange={(e) => {
        setTyped(e.target.value);
        onValue(e.target.value === "" ? "" : fromShown(Number(e.target.value)));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

/** The same in a form, which is sent the AED. */
export function MoneyField({ name, defaultValue = "", ...rest }: Omit<React.ComponentProps<typeof MoneyInput>, "value" | "onValue" | "defaultValue"> & { name: string; defaultValue?: number | "" }) {
  const [aed, setAed] = useState<number | "">(defaultValue);
  return (
    <>
      <input type="hidden" name={name} value={aed} />
      <MoneyInput {...rest} value={aed} onValue={setAed} />
    </>
  );
}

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
      className={`field-box m-well relative flex items-center gap-2 rounded-[12px] border border-transparent px-3 py-1.5 transition-all hover:border-ink-600 focus-within:border-jade-dim focus-within:bg-ink-900 ${widthClass} ${containerClassName}`}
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
 * The top of a page: its name, a line that describes what is listed, and the
 * actions that apply to the whole page. The name is small, because the menu
 * already says it: the height goes to the page. Every page opens the same way,
 * so the name is always where the eye and a screen reader expect it.
 */
export function PageHeader({
  title,
  big = false,
  meta,
  middle,
  actions,
}: {
  title: ReactNode;
  /** For a page the menu does not lead to, such as "Not found": the title in large type. */
  big?: boolean;
  /** A short line under the title, e.g. "360 of 538". */
  meta?: ReactNode;
  /** Stands in the middle of the row, where there is room. */
  middle?: ReactNode;
  actions?: ReactNode;
}) {
  const { houseName } = useBenchPrefs();
  return (
    <header className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${middle != null ? "xl:grid xl:grid-cols-[1fr_auto_1fr]" : ""}`}>
      <div className="min-w-0">
        {big ? (
          <h1 className="font-display text-[36px] font-normal leading-none tracking-[-0.025em] text-bright sm:text-[44px]">{title}</h1>
        ) : (
          <div className="m-cap text-[11px] text-mute">
            {houseName && `${houseName} / `}<h1 className="inline text-bright [font:inherit] [letter-spacing:inherit]">{title}</h1>
          </div>
        )}
        {meta != null && <p className={`text-[15px] text-dim ${big ? "mt-2" : "mt-1"}`}>{meta}</p>}
      </div>
      {middle != null && <p className="font-display text-[22px] leading-tight text-bright max-sm:w-full">{middle}</p>}
      {actions != null && <div className="page-actions flex flex-wrap items-center gap-2 xl:justify-self-end">{actions}</div>}
    </header>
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
          {typeof title === "string" ? (
            <h2 className="min-w-0 text-[12px] font-semibold text-bright">{title}</h2>
          ) : (
            <div className="min-w-0 text-[12px] font-semibold text-bright">{title}</div>
          )}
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
      className={`ov-card min-w-0 ${className}`}
    >
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-[18px] pb-2 pt-4">
          {typeof title === "string" ? (
            <h2 className="min-w-0 text-[18px] font-medium tracking-[-0.01em] text-bright">
              {title}
            </h2>
          ) : (
            <div className="min-w-0 text-[18px] font-medium tracking-[-0.01em] text-bright">
              {title}
            </div>
          )}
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
  variant = "card",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "warn" | "danger" | "ok";
  /** "cell" is one figure inside a MetricStrip: no card of its own, smaller figure. */
  variant?: "card" | "cell";
}) {
  const toneClass = {
    default: "text-bright",
    warn: "text-warn",
    danger: "text-danger",
    ok: "text-ok",
  }[tone];
  const cell = variant === "cell";
  return (
    <div
      className={
        cell
          ? "ov-card min-w-0 flex-1 rounded-[24px] px-[18px] py-4"
          : "ov-card min-w-0 px-5 py-4"
      }
    >
      <div className="m-cap num text-[11px] font-medium tracking-[0.04em] text-mute">{label}</div>
      {/* Figures line up in Outfit light for Mullion poise; words stay medium weight. */}
      <div
        className={`${cell ? "mt-2 text-[clamp(24px,2.3vw,32px)] font-light tracking-[-0.04em]" : "mt-2 text-[clamp(24px,2.2vw,36px)] font-light tracking-[-0.035em]"} leading-none ${
          typeof value === "string" && !/\d/.test(value) ? "text-[22px] font-medium tracking-[-0.01em]" : "tabular-nums"
        } ${toneClass}`}
      >
        {value}
      </div>
      {sub && <div className="mt-2 text-[12px] text-dim">{sub}</div>}
    </div>
  );
}

/**
 * A row of figures read together, floating as individual Mullion bevel cards.
 */
export function MetricStrip({
  label,
  cols = 4,
  children,
}: {
  label: string;
  cols?: 3 | 4;
  children: ReactNode;
}) {
  const grid = cols === 3 ? "grid-cols-2 gap-3 lg:grid-cols-3" : "grid-cols-2 gap-3.5 lg:grid-cols-4";
  return (
    <section aria-label={label} className={`grid ${grid}`}>
      {children}
    </section>
  );
}

/**
 * The side rail of a workspace: one panel at a time behind a row of tabs.
 * The tab bar is not a card, so the panels it shows are never nested in one.
 */
export function InspectorTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { id: string; label: ReactNode; content: ReactNode }[];
}) {
  const [active, setActive] = React.useState(tabs[0]?.id);
  const base = React.useId();
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  const move = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    setActive(next.id);
    document.getElementById(`${base}-tab-${next.id}`)?.focus();
  };
  return (
    <div className="min-w-0 space-y-3">
      <div ref={sliding} role="tablist" aria-label={label} className="relative flex gap-1 border-b border-ink-700">
        {tabs.map((t, i) => {
          const on = t.id === current?.id;
          return (
            <button
              key={t.id}
              id={`${base}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${base}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => move(e, i)}
              className={`tap -mb-px flex items-center gap-1.5 border-b-2 px-1.5 py-2 text-[13px] font-medium transition-colors ${
                on ? "border-bright text-bright" : "border-transparent text-mute hover:text-bright"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div ref={wiping} role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${current?.id}`} className="min-w-0 space-y-3">
        <div key={current?.id} className="min-w-0 space-y-3">{current?.content}</div>
      </div>
    </div>
  );
}

/** The look of one entry in a MoreMenu, for links, buttons and form buttons alike. */
export const menuItem =
  "block w-full rounded px-2.5 py-1.5 text-left text-xs text-dim transition-colors hover:bg-ink-800 hover:text-bright focus-visible:bg-ink-800 focus-visible:text-bright focus-visible:-outline-offset-2";

/**
 * Secondary page actions folded behind one button. Closes on choice, outside click or Escape.
 * On a card it is three dots, and `about` says whose they are.
 */
export function MoreMenu({ label = "More", about, side = "right", children }: { label?: ReactNode; about?: string; /** The edge the menu lines up with. */ side?: "left" | "right"; children: ReactNode }) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  React.useEffect(() => {
    const away = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <details ref={ref} className="m-more relative">
      {about ? (
        <summary aria-label={about} title={about} className="tap m-btn m-bevel-raised m-btn-sec relative flex h-[30px] w-[34px] !p-0 cursor-pointer list-none items-center justify-center rounded-full text-bright hover:brightness-105 [&::-webkit-details-marker]:hidden">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            <circle cx="2.5" cy="7" r="1.3" /><circle cx="7" cy="7" r="1.3" /><circle cx="11.5" cy="7" r="1.3" />
          </svg>
        </summary>
      ) : (
      <summary className="tap flex cursor-pointer list-none items-center gap-1 rounded-md border border-ink-600 bg-ink-900 px-3 py-1.5 text-xs font-medium text-bright transition-colors hover:border-ink-500 hover:bg-ink-800 [&::-webkit-details-marker]:hidden">
        {label}
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      )}
      <div
        className={`absolute ${side === "left" ? "left-0 origin-top-left" : "right-0 origin-top-right"} z-30 mt-1 flex min-w-44 flex-col gap-0.5 rounded-lg border border-ink-700 bg-ink-900 p-1 shadow-lg`}
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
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
      data-tone={note}
      className={`m-tag inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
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
      data-tone={status}
      className={`m-tag inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
        STATUS_CLASS[status] ?? STATUS_CLASS.concept
      }`}
    >
      {status}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-ink-600 bg-ink-800/80 px-2 py-0.5 text-[11px] text-dim">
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
      className="m-bar m-pyr flex w-full gap-px overflow-hidden rounded-full bg-ink-800"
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
 * The blotter: a formula's structure as one band, top to base by share of
 * mass, with each share named under it. It stands under the name of every
 * formula and accord, and is the one place the page is in colour.
 */
export function ScentStrip({ pyramid }: { pyramid: { top: number; heart: number; base: number } }) {
  const parts = [
    { key: "top", label: "Top", value: pyramid.top },
    { key: "heart", label: "Heart", value: pyramid.heart },
    { key: "base", label: "Base", value: pyramid.base },
  ] as const;
  const total = pyramid.top + pyramid.heart + pyramid.base;
  return (
    <figure className="w-full" aria-label={`Structure: top ${pyramid.top.toFixed(0)}%, heart ${pyramid.heart.toFixed(0)}%, base ${pyramid.base.toFixed(0)}%`}>
      <div className="flex h-[7px] w-full overflow-hidden rounded-full bg-ink-800">
        {total > 0 &&
          parts.map((p) => (
            <div key={p.key} style={{ width: `${p.value}%`, background: `var(--color-${p.key})` }} />
          ))}
      </div>
      <figcaption className="num mt-1.5 flex gap-3.5 text-[11px] text-dim">
        {total > 0 ? (
          parts.map((p) => (
            <span key={p.key}>
              <span style={{ color: `var(--color-${p.key})` }}>{p.label}</span> <span className="num">{p.value.toFixed(0)}%</span>
            </span>
          ))
        ) : (
          <span>No materials dosed yet</span>
        )}
      </figcaption>
    </figure>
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
  fill,
}: {
  value: number;
  max: number;
  tone?: "jade" | "ok" | "warn" | "danger";
  /** A colour of its own, such as an odour family's. */
  fill?: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const color = {
    jade:   undefined, // bg-dim, or the Mullion ink from globals.css
    ok:     "var(--color-ok)",
    warn:   "var(--color-warn)",
    danger: "var(--color-danger)",
  }[tone];
  return (
    <div className="m-bar h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
      <div style={{ width: `${pct}%`, background: fill ?? color }} className="h-full bg-dim rounded-full transition-[width] duration-300" />
    </div>
  );
}

/** One height per size, whatever the variant, so a row of buttons lines up. */
const BUTTON_SIZE = {
  md: "px-3 py-1.5 text-xs",
  sm: "px-2 py-1 text-[11px]",
} as const;

/** Words that blend into the next ones when they change, as Save does into Saving… and Saved. */
export function Blend({ children }: { children: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const was = useRef(children);
  React.useLayoutEffect(() => {
    if (was.current !== children && el.current) blend(el.current, was.current);
    was.current = children;
  }, [children]);
  return <span className="relative inline-block"><span ref={el} className="inline-block">{children}</span></span>;
}

export function Button({
  children,
  variant = "default",
  size,
  ref,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger";
  size?: keyof typeof BUTTON_SIZE;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const v = {
    default: "m-bevel-raised m-btn-sec border-transparent text-bright hover:brightness-105",
    primary: "m-btn-pill-primary bg-jade border-transparent font-medium",
    danger:  "border-danger/30 bg-danger/10 text-danger hover:bg-danger/15",
  }[variant];
  const sizeCls = size
    ? `${BUTTON_SIZE[size]} ${variant === "primary" ? "" : "font-medium"}`
    : variant === "primary"
      ? "px-4 py-2 text-sm"
      : "px-3 py-1.5 text-xs font-medium";

  return (
    <button
      ref={ref}
      {...props}
      className={`m-btn rounded-full border press disabled:opacity-40 ${sizeCls} ${v} ${
        props.className ?? ""
      }`}
    >
      {typeof children === "string" ? <Blend>{children}</Blend> : children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "default",
  "aria-label": label,
}: {
  href: string;
  "aria-label"?: string;
  children: ReactNode;
  /** A page's one leading action can be primary, like a Button. */
  variant?: "default" | "primary";
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={`tap m-btn inline-flex items-center rounded-full border px-3.5 py-1.5 text-[12px] font-medium press ${
        variant === "primary"
          ? "m-btn-pill-primary border-transparent"
          : "m-bevel-raised m-btn-sec border-transparent text-bright hover:brightness-105"
      }`}
    >
      {children}
    </Link>
  );
}

/** A code, a price or a count in a small tag. */
export function IdTag({ children }: { children: ReactNode }) {
  return <span className="num inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-[8px] border border-ink-700 bg-ink-850 px-2 text-[11px] text-dim">{children}</span>;
}

/** One control in a `.m-toolbar`, named above it. */
export function ToolField({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`m-field ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Sort by, and which way: for cards, and for sorts that have no column. */
export function SortField<T extends string>({ options, sort, desc, onSort, onFlip }: {
  options: Partial<Record<T, string>>;
  sort: T;
  desc: boolean;
  onSort: (k: T) => void;
  onFlip: () => void;
}) {
  return (
    <>
      <ToolField label="Sort">
        <select value={sort} onChange={(e) => onSort(e.target.value as T)}>
          {(Object.entries(options) as [T, string][]).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </ToolField>
      <Button type="button" className="m-dir" onClick={onFlip} aria-label={desc ? "Sorted descending. Sort ascending" : "Sorted ascending. Sort descending"}>
        {desc ? "↓ Desc" : "↑ Asc"}
      </Button>
    </>
  );
}

/** What can be done with the ticked rows. Delete stands apart from the rest. */
export function SelectionBar({ count, onClear, onDelete, deleteLabel = "Delete", children }: { count: number; onClear: () => void; /** Left out when nothing selected can be deleted. */ onDelete?: () => void; deleteLabel?: string; children?: ReactNode }) {
  return (
    <div ref={asToast} role="group" aria-label="Selected rows" className="fixed bottom-6 left-1/2 z-50 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-2 gap-y-2 rounded-[26px] sm:gap-x-4 border border-ink-700 bg-ink-900 px-5 py-3 shadow-xl">
      <span className="text-sm font-medium text-bright">{count} selected</span>
      <div className="contents items-center gap-2 sm:flex">
        {children}
        <button type="button" onClick={onClear} className="tap relative px-2 py-1.5 text-xs text-dim hover:text-bright">Clear</button>
      </div>
      {onDelete && (
        <span className="border-l border-ink-600 pl-4">
          <Button variant="danger" onClick={onDelete}>{deleteLabel}</Button>
        </span>
      )}
    </div>
  );
}

/** A few choices, one of them on. */
export function Segmented<K extends string>({ label, options, value, onChange, slides = false }: { /** On a narrow screen it slides sideways instead of taking a second line. */ slides?: boolean; label: string; options: Record<K, ReactNode>; value: K | null; onChange: (k: K) => void }) {
  return (
    <div ref={sliding} className={`m-seg ${slides ? "max-w-full self-start overflow-x-auto" : "flex-wrap"}`} role="group" aria-label={label}>
      {(Object.keys(options) as K[]).map((k) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className={k === value ? "m-bevel-raised font-medium !text-bright" : ""}>
          {options[k]}
        </button>
      ))}
    </div>
  );
}

export type ViewMode = "cards" | "list";

/** Cards or a table. With `onCompact` the table comes in two sizes, each its own choice; without `onChange` the page has no cards. */
export function ViewSwitch({ view = "list", onChange, compact, onCompact }: { view?: ViewMode; onChange?: (v: ViewMode) => void; compact?: boolean; onCompact?: (compact: boolean) => void }) {
  const list = view === "list";
  const pick = (isCompact: boolean) => () => {
    onCompact?.(isCompact);
    onChange?.("list");
  };
  const options = [
    ...(onChange ? [{ label: "Cards", on: !list, choose: () => onChange("cards") }] : []),
    ...(onCompact
      ? [
          { label: "Compact", title: "Short rows", on: list && !!compact, choose: pick(true) },
          { label: "Detailed", title: "Rows with all their details", on: list && !compact, choose: pick(false) },
        ]
      : [{ label: "List", on: list, choose: () => onChange?.("list") }]),
  ] as { label: string; title?: string; on: boolean; choose: () => void }[];
  return (
    <div ref={sliding} className="m-seg" role="group" aria-label="View mode">
      {options.map((o) => (
        <button key={o.label} type="button" title={o.title} aria-pressed={o.on} onClick={o.choose} className={o.on ? "m-bevel-raised font-medium !text-bright" : ""}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Where a formula or accord stands against its tightest IFRA limit; null when no material in it has one. */
export function IfraChip({ ratio }: { ratio: number | null }) {
  const [text, dot] =
    ratio === null ? ["Not checked", "border border-mute"]
    : ratio > 1 ? [`Over · ${ratio.toFixed(1)}×`, "m-ember-dot"]
    : ratio >= 0.8 ? [`Near · ${Math.round(ratio * 100)}%`, "bg-warn"]
    : ["Within IFRA", "m-glow-pip"];
  return <Chip dot={dot}>{text}</Chip>;
}

/** A state in a pill: a dot's colour and a few words. `accent` fills it, for the one that wants action. */
export function Chip({ dot, accent = false, children }: { dot?: string; accent?: boolean; children: ReactNode }) {
  return (
    <span className={`num inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-full px-2.5 text-[11.5px] ${accent ? "m-glow-badge" : "border border-ink-700 bg-ink-850 text-bright"}`}>
      {dot && <i className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-8 text-center text-xs text-mute">{children}</div>;
}

/** A column a narrow screen has no room for is not offered there either. */
const roomFor = (className: string) =>
  className.includes("max-sm:hidden") ? "max-sm:hidden" : className.includes("lg:table-cell") ? "max-lg:hidden" : className.includes("sm:table-cell") ? "max-sm:hidden" : "";

/** The first heading with a name, and the button that goes into it. */
const FirstHeading = React.createContext<{ k?: string; children?: ReactNode; button: ReactNode } | null>(null);

/** The icon in a table's first heading to choose its columns. The list is a popover, so a table that scrolls sideways does not cut it off. */
function ColumnButton({ table, headings, hidden }: { table: string; headings: Heading[]; hidden: string[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const off = headings.filter((h) => hidden.includes(h.id)).length;
  const name = off ? `Choose columns, ${off} hidden` : "Choose columns";
  const place = () => {
    const at = button.current!.getBoundingClientRect(), el = list.current!;
    el.style.left = `${Math.max(8, Math.min(at.left, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(at.bottom + 6, innerHeight - el.offsetHeight - 8))}px`;
  };
  React.useEffect(() => {
    if (!open) return;
    place();
    // It hangs from the heading, so it does not stay behind when the page moves.
    const away = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) list.current?.hidePopover();
    };
    document.addEventListener("scroll", away, { capture: true, passive: true });
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("scroll", away, { capture: true });
      window.removeEventListener("resize", away);
    };
  }, [open]);
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-label={name} title={name} className={`tap relative -my-1 flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors print:hidden ${off ? "bg-jade !text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></svg>
      </button>
      <div ref={list} id={id} popover="auto" role="group" aria-label="Columns to show" onToggle={(e) => setOpen(e.newState === "open")} className="fixed inset-auto m-0 max-h-[60vh] min-w-44 overflow-y-auto rounded-lg border border-ink-700 bg-ink-900 p-1 font-sans normal-case tracking-normal shadow-lg">
        {headings.map(({ id, label, className }) => (
          <label key={id} className={`${menuItem} mb-0 flex cursor-pointer items-center gap-2.5 pointer-coarse:min-h-11 ${roomFor(className)}`}>
            <input type="checkbox" className="!w-4 shrink-0" checked={!hidden.includes(id)} onChange={(e) => setHidden(table, e.target.checked ? hidden.filter((h) => h !== id) : [...hidden, id])} />
            <span className="flex-1 whitespace-nowrap">{label}</span>
          </label>
        ))}
        {off > 0 && <button type="button" className={`${menuItem} border-t border-ink-700`} onClick={() => setHidden(table, [])}>Show all columns</button>}
      </div>
    </>
  );
}

/**
 * Table primitives — dense rows, headings that stay in view while the page
 * scrolls, and sideways scroll when a table is wider than its place. A box that
 * scrolls sideways also catches sticky headings, so it is one only when it has
 * to be; the headings are then moved along by globals.css. See PinBar for lists.
 *
 * With `columns`, a name of its own, a table lets people choose its columns. Each
 * row must have a cell for every heading, or one cell with a colSpan.
 */
export function TableWrap({
  children,
  fit = false,
  className = "",
  tableClassName = "",
  // Formula and accord sheets are one kind of table, so they share a choice.
  columns = tableClassName === "sheet" ? "sheet" : undefined,
}: {
  children: ReactNode;
  columns?: string;
  fit?: boolean;
  className?: string;
  /** For the table itself; className is for the scrolling box around it. */
  tableClassName?: string;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const id = useId();
  const hidden = useHidden(columns ?? "");
  const { first, rest: headings } = columns ? columnsOf(children, shownCode()) : { rest: [] };
  // The least width a table asks for is for all its columns.
  const off = headings.filter((h) => hidden.includes(h.id));
  React.useEffect(() => settle(outer.current), []);
  usePin(outer, (el, line) => {
    const table = el.querySelector("table")!;
    const head = table.tHead?.offsetHeight ?? 0;
    const { top, bottom, height } = el.getBoundingClientRect();
    // A sheet's box has space at its sides, which is not for the table.
    const { paddingLeft, paddingRight } = getComputedStyle(table.parentElement!);
    el.toggleAttribute("data-fits", table.offsetWidth <= el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) + 1);
    el.toggleAttribute("data-pinned", top < line - 0.5 && bottom > line + head);
    el.style.setProperty("--pin-head", `${head}px`);
    el.style.setProperty("--pin-end", `${Math.max(0, height - head)}px`);
    el.style.setProperty("--pin-y", `${Math.min(Math.max(0, line - top), Math.max(0, height - head))}px`);
  });
  return (
    <FirstHeading.Provider value={columns && first && headings.length > 0 ? { ...first, button: <ColumnButton table={columns} headings={headings} hidden={hidden} /> } : null}>
    {off.length > 0 && <style>{`${off.map(({ at }) => `[data-columns="${id}"]>*>tr>:nth-child(${at}):not([colspan])`).join()}{display:none!important}`}</style>}
    <div ref={outer} data-arriving="" className="pin-table min-w-0 max-w-full">
      <div data-table-box className={`relative max-w-full overflow-x-auto ${className}`}>
        <table data-columns={columns && id} className={`w-full border-collapse text-xs ${fit ? "min-w-0" : "min-w-max"} ${off.length ? tableClassName.replace(/!min-w-\S+/, "") : tableClassName}`}>{children}</table>
      </div>
    </div>
    </FirstHeading.Provider>
  );
}

// Tailwind cannot see classes built by interpolation, so alignment is mapped.
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function Th({
  children,
  align = "left",
  className = "",
  dense = false,
  ariaSort,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  dense?: boolean;
  /** Set on the column a table is sorted by, so the order is announced. */
  ariaSort?: "ascending" | "descending";
}) {
  const first = React.useContext(FirstHeading);
  return (
    <th
      aria-sort={ariaSort}
      className={`m-cap whitespace-nowrap border-b border-ink-700 bg-ink-850 ${
        dense ? "px-2.5 py-1.5 text-[11px]" : "px-3.5 py-2 text-[11px]"
      } font-medium text-dim ${ALIGN[align]} ${className}`}
    >
      {first && !first.k && first.children === children ? <span className="flex items-center gap-1.5">{children}{first.button}</span> : children}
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
  id,
  onClick,
  title,
  className = "",
  style,
}: {
  children: ReactNode;
  id?: string;
  /**
   * Makes the whole row the control. A row is not a button, so it also takes
   * focus and answers Enter and Space — otherwise the table is unreachable
   * without a mouse.
   */
  onClick?: React.MouseEventHandler<HTMLTableRowElement>;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <tr
      id={id}
      className={`transition-colors hover:bg-ink-850 ${
        onClick ? "cursor-pointer focus:bg-ink-850 focus-visible:-outline-offset-2" : ""
      } ${className}`}
      onClick={onClick}
      title={title}
      style={style}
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

/** Which way a column is sorted, or that it can be. */
export function SortArrow({ on, desc }: { on: boolean; desc: boolean }) {
  return <span aria-hidden className={on ? "m-arr" : "opacity-35"} style={{ fontSize: 9 }}>{on ? (desc ? "▼" : "▲") : "↕"}</span>;
}

export function SortTh<T extends string>({
  k,
  sort,
  desc,
  onSort,
  children,
  align = "left",
  leftAccessory,
  className,
}: {
  k: T;
  sort: T;
  desc: boolean;
  onSort: (k: T) => void;
  children: React.ReactNode;
  align?: "left" | "right";
  leftAccessory?: React.ReactNode;
  className?: string;
}) {
  const first = React.useContext(FirstHeading);
  return (
    <Th align={align} className={className} ariaSort={sort === k ? (desc ? "descending" : "ascending") : undefined}>
      <div className={`flex items-center gap-1.5 ${align === "right" ? "justify-end" : ""}`}>
        {leftAccessory}
        <button type="button" onClick={() => onSort(k)} className="hover:text-bright flex items-center gap-1">
          {children}
          <SortArrow on={sort === k} desc={desc} />
        </button>
        {first?.k === k && first.button}
      </div>
    </Th>
  );
}

export function SelectionCheck({
  checked,
  indeterminate,
  onChange,
  ariaLabel,
  delayMs = 0,
  className = "",
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: () => void;
  ariaLabel: string;
  delayMs?: number;
  className?: string;
}) {
  const isCheckedOrIndeterminate = checked || Boolean(indeterminate);
  return (
    <label
      className={`relative inline-flex items-center justify-center cursor-pointer select-none p-0.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        style={{ transitionDelay: `${delayMs}ms` }}
        className={`flex h-4 w-4 items-center justify-center rounded border transition-all duration-200 ease-out active:scale-90 ${
          isCheckedOrIndeterminate
            ? "border-jade bg-jade text-ink-950"
            : "border-ink-600 bg-ink-900/90 text-transparent hover:border-ink-500"
        }`}
      >
        {indeterminate ? (
          <span
            style={{ transitionDelay: `${delayMs}ms` }}
            className="h-0.5 w-2 rounded-full bg-ink-950 transition-all duration-200 ease-out scale-100 opacity-100"
          />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transitionDelay: `${delayMs}ms` }}
            className={`h-3 w-3 transition-all duration-200 ease-out ${
              checked ? "scale-100 opacity-100 blur-[0px]" : "scale-50 opacity-0 blur-[2px]"
            }`}
          >
            <polyline points="2.5 6 4.8 8.5 9.5 3.5" />
          </svg>
        )}
      </span>
    </label>
  );
}

export function UndoToastBottom({
  message,
  submessage,
  secondsLeft,
  onUndo,
  onDismiss,
  undoing = false,
}: {
  message: string;
  submessage?: string;
  secondsLeft: number;
  /** Left out for somebody who may not undo it: the message is still shown. */
  onUndo?: () => void;
  onDismiss: () => void;
  undoing?: boolean;
}) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex w-[min(28rem,calc(100vw-2rem))] flex-col items-center gap-2 pointer-events-none">
      <div
        ref={asToast}
        role="status"
        className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-ink-600 bg-ink-900 px-4 py-3 shadow-lg"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* The bin is for things sent to Deleted; anything else says what it is in the submessage. */}
            {!submessage && <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/25">
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18"/>
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </div>}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-bright truncate">{message}</div>
              <div className="text-[11px] text-mute font-mono">
                {submessage || (onUndo && `Moved to trash · Auto-permanent in ${secondsLeft}s`)}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onUndo && (
              <button
                type="button"
                onClick={onUndo}
                disabled={undoing}
                className="flex items-center gap-1.5 rounded-md bg-jade/15 hover:bg-jade/25 text-jade px-2.5 py-1 text-xs font-semibold border border-jade/30 press disabled:opacity-50"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7v6h6"/>
                  <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>
                </svg>
                <span>{undoing ? "Restoring…" : "Undo"}</span>
                <span className="font-mono text-[11px] text-jade/80">({secondsLeft}s)</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss undo message"
              onClick={onDismiss}
              className="h-6 w-6 flex items-center justify-center rounded text-mute hover:text-bright hover:bg-ink-800 transition-colors text-sm"
            >
              ×
            </button>
          </div>
        </div>

        {/* 10s countdown bar */}
        <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-ink-800">
          <div className="h-full bg-gradient-to-r from-jade to-ok origin-left motion-safe:animate-[undo-countdown-10s_10s_linear_forwards] motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}

export function DeleteConfirmModal({
  open,
  title,
  subtitle,
  count,
  itemName = "item",
  onConfirm,
  onCancel,
  loading = false,
  confirmLabel,
  danger = true,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  /** The words on the button, when it is not "Delete" and a number. */
  confirmLabel?: string;
  /** False for something that can be put right again: no bin, no red. */
  danger?: boolean;
  count: number;
  itemName?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  const id = React.useId();
  const box = React.useRef<HTMLDivElement>(null);
  const hold = React.useCallback((el: HTMLDivElement | null) => {
    box.current = el;
    const leave = asWindow(el);
    return () => {
      box.current = null;
      leave?.();
    };
  }, []);
  const opener = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!open) return;
    if (!box.current?.contains(document.activeElement)) opener.current = document.activeElement as HTMLElement | null;
    box.current?.querySelector("button")?.focus();
    // Back to what opened it, unless the answer has already moved the focus on.
    return () => {
      if (document.activeElement === document.body) opener.current?.focus?.();
    };
  }, [open]);
  // A button that goes off drops the focus, and the keys would reach the window behind.
  React.useEffect(() => {
    if (open && loading) box.current?.focus();
  }, [open, loading]);
  if (!open) return null;
  const label = `${count} ${itemName}${count === 1 ? "" : "s"}`;
  // Over everything, a window that asked for it included.
  return createPortal(
    <div
      ref={hold}
      // Takes the focus after a click beside the buttons, so the keys still arrive here.
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4 outline-none"
      onKeyDown={(e) => {
        // The keys stay with this question, not with a window it may be shown over.
        if (e.key !== "Escape" && e.key !== "Tab") return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Tab") [...e.currentTarget.querySelectorAll("button")].find((b) => b !== document.activeElement)?.focus();
        else if (!loading) onCancel();
      }}
    >
      <div data-panel role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={`${id}-text`} className="relative w-full max-w-sm rounded-xl border border-ink-700 bg-ink-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          {danger && <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/25">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18"/>
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
            </svg>
          </div>}
          <div className="min-w-0">
            <h3 id={id} className="break-words text-sm font-semibold text-bright">
              {title || `Delete ${label}?`}
            </h3>
            <p id={`${id}-text`} className="text-xs text-mute mt-1">
              {subtitle || "This moves the selected records to trash. You can undo for 10 seconds after deletion."}
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-xs font-medium text-dim hover:bg-ink-700 hover:text-bright transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${danger ? "border-danger/40 bg-danger/15 text-danger hover:bg-danger/25" : "border-ink-600 bg-ink-700 text-bright hover:bg-ink-600"}`}
          >
            {loading ? (confirmLabel ? "Working…" : "Deleting…") : (confirmLabel ?? `Delete ${count}`)}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
