"use client";

import { useId, useRef, useState } from "react";
import type { Issue } from "@/lib/materialDraft";
import { EU_ALLERGENS } from "@/lib/materialSpec";
import { Tooltip } from "./Tooltip";

/** What a control needs to be tied to its label, hint and message. */
export interface ControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

const SPAN = { 1: "", 2: "col-span-2", 3: "col-span-2 lg:col-span-3", 4: "col-span-2 lg:col-span-4" } as const;

/**
 * A labelled control with its state: edited since the last save, and whatever
 * validation has to say about it. The message sits under the control it is
 * about, so it never has to be matched up by eye.
 */
export function Field({
  label,
  help,
  span = 1,
  issue,
  dirty,
  children,
}: {
  label: string;
  help?: string;
  span?: 1 | 2 | 3 | 4;
  issue?: Issue;
  dirty?: boolean;
  children: (control: ControlProps) => React.ReactNode;
}) {
  const id = useId();
  const messageId = `${id}-msg`;
  const control: ControlProps = {
    id,
    ...(issue?.level === "error" ? { "aria-invalid": true as const } : {}),
    ...(issue ? { "aria-describedby": messageId } : {}),
  };
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${SPAN[span]}`} data-issue={issue?.level}>
      <div className="flex items-center gap-1.5">
        <label htmlFor={id} className="mb-0 text-[11px] font-medium text-dim">
          {label}
        </label>
        {dirty && (
          <span className="h-1.5 w-1.5 rounded-full bg-jade" title="Edited, not saved yet">
            <span className="sr-only">Edited, not saved yet</span>
          </span>
        )}
        {help && (
          <Tooltip label={help} side="top">
            <span
              tabIndex={0}
              className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-ink-800 text-[11px] font-bold text-mute transition-colors hover:bg-ink-700 hover:text-bright focus-visible:outline focus-visible:outline-1 focus-visible:outline-jade"
            >
              ?
            </span>
          </Tooltip>
        )}
      </div>
      {children(control)}
      {issue && <IssueText id={messageId} issue={issue} />}
    </div>
  );
}

export function IssueText({ id, issue }: { id?: string; issue: Issue }) {
  return (
    <p
      id={id}
      role={issue.level === "error" ? "alert" : undefined}
      className={`text-[10.5px] leading-snug ${issue.level === "error" ? "text-danger" : "text-warn"}`}
    >
      {issue.message}
    </p>
  );
}

/**
 * A figure with its unit. Plain text with a decimal keypad rather than a
 * number input: nothing is rejected or rounded while it is being typed, and
 * the wheel cannot change a value the cursor happens to be over.
 */
export function NumberInput({
  value,
  onChange,
  unit,
  placeholder,
  disabled,
  className = "",
  control,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  control?: ControlProps;
  ariaLabel?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <input
        {...control}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`num text-right disabled:opacity-50 ${unit ? "pr-8" : ""}`}
      />
      {unit && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-mute">
          {unit}
        </span>
      )}
    </div>
  );
}

/**
 * Tags edited in place. Enter or a comma adds one, Backspace on an empty box
 * takes the last one back, and clicking a tag turns it into a field to
 * correct it without retyping the rest.
 */
export function TagInput({
  value,
  onChange,
  placeholder,
  suggestions = [],
  control,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  suggestions?: readonly string[];
  control?: ControlProps;
}) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const listId = useId();

  const clean = (s: string) => s.replace(/,/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const add = (raw: string) => {
    const items = raw.split(/[,;\n]/).map(clean).filter(Boolean);
    if (items.length === 0) return;
    onChange([...value, ...items.filter((t, k) => !value.includes(t) && items.indexOf(t) === k)]);
    setText("");
  };
  const commitEdit = () => {
    if (editing === null) return;
    const next = clean(editText);
    onChange(
      next === ""
        ? value.filter((_, k) => k !== editing)
        : value.map((t, k) => (k === editing ? next : t)).filter((t, k, all) => all.indexOf(t) === k),
    );
    setEditing(null);
  };

  const open = suggestions.filter((s) => !value.includes(s));

  return (
    <div
      className="flex min-h-[30px] flex-wrap items-center gap-1 rounded border border-ink-700 bg-ink-900 px-1.5 py-1 focus-within:border-jade-dim"
      onClick={(e) => {
        if (e.target === e.currentTarget) box.current?.focus();
      }}
    >
      {value.map((tag, k) =>
        editing === k ? (
          <input
            key={`edit-${k}`}
            autoFocus
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
                box.current?.focus();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setEditing(null);
              }
            }}
            aria-label={`Edit tag ${tag}`}
            style={{ width: `${Math.max(4, editText.length + 2)}ch` }}
            className="!w-auto rounded-full !border-jade-dim !bg-ink-800 !px-2 !py-0 text-[11px]"
          />
        ) : (
          <span
            key={tag}
            className="inline-flex items-center rounded-full border border-ink-600 bg-ink-800 text-[11px] text-dim"
          >
            <button
              type="button"
              onClick={() => {
                setEditing(k);
                setEditText(tag);
              }}
              className="rounded-l-full py-0.5 pl-2 pr-1 hover:text-bright focus-visible:text-bright focus-visible:outline-none"
              title="Click to edit"
            >
              {tag}
            </button>
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== k))}
              aria-label={`Remove ${tag}`}
              className="rounded-r-full py-0.5 pl-0.5 pr-1.5 text-mute transition-colors hover:text-danger focus-visible:text-danger focus-visible:outline-none"
            >
              ×
            </button>
          </span>
        ),
      )}
      <input
        {...control}
        ref={box}
        value={text}
        list={open.length ? listId : undefined}
        onChange={(e) => {
          const v = e.target.value;
          // A comma finishes a tag; so does picking a suggestion from the list.
          if (/[,;]/.test(v) || open.includes(v)) add(v);
          else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            // Enter adds a tag. It must not submit the form around it.
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && text === "" && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(text)}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData("text");
          if (/[,;\n]/.test(pasted)) {
            e.preventDefault();
            add(text + pasted);
          }
        }}
        placeholder={value.length === 0 ? placeholder : "add…"}
        className="!w-auto min-w-[7ch] flex-1 !border-0 !bg-transparent !p-0 !px-1 text-[12px] [&::-webkit-calendar-picker-indicator]:!hidden"
      />
      {open.length > 0 && (
        <datalist id={listId}>
          {open.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}

/**
 * A 1–10 rating as ten cells. One tap sets it on a tablet; arrow keys step it
 * from the keyboard. The filled run doubles as the bar a reader scans for.
 */
export function ScaleInput({
  value,
  onChange,
  label,
  control,
}: {
  value: number | null;
  onChange: (v: number) => void;
  label: string;
  control?: ControlProps;
}) {
  const cells = Array.from({ length: 10 }, (_, k) => k + 1);
  return (
    <div
      id={control?.id}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={10}
      aria-valuenow={value ?? undefined}
      aria-describedby={control?.["aria-describedby"]}
      onKeyDown={(e) => {
        const next =
          e.key === "ArrowRight" || e.key === "ArrowUp"
            ? Math.min(10, (value ?? 5) + 1)
            : e.key === "ArrowLeft" || e.key === "ArrowDown"
              ? Math.max(1, (value ?? 5) - 1)
              : e.key === "Home"
                ? 1
                : e.key === "End"
                  ? 10
                  : null;
        if (next === null) return;
        e.preventDefault();
        onChange(next);
      }}
      className="flex h-[30px] items-stretch gap-px rounded border border-ink-700 bg-ink-900 p-0.5 focus-visible:border-jade focus-visible:outline-none"
    >
      {cells.map((n) => (
        <button
          key={n}
          type="button"
          tabIndex={-1}
          onClick={() => onChange(n)}
          aria-hidden
          className={`num flex-1 rounded-sm text-[11px] transition-colors ${
            value !== null && n <= value
              ? n === value
                ? "bg-jade font-semibold text-ink-950"
                : "bg-jade-muted text-jade"
              : "text-mute hover:bg-ink-800 hover:text-dim"
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/**
 * The EU 26, as a checklist. Each row carries its CAS so an entry can be
 * matched against a supplier's allergen declaration without leaving the form.
 */
export function AllergenChecklist({
  value,
  onChange,
  selfKey,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  /** The allergen this material is itself, if any: it cannot be unticked by accident. */
  selfKey?: string | null;
}) {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const shown = EU_ALLERGENS.filter(
    (a) => !needle || a.name.toLowerCase().includes(needle) || a.cas.includes(needle),
  );
  const toggle = (key: string) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);

  return (
    <fieldset className="min-w-0 rounded border border-ink-700">
      <legend className="sr-only">EU declarable fragrance allergens</legend>
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-850 px-2.5 py-1.5">
        <span className="text-[11px] font-medium text-dim">
          EU allergens
          <span className={`num ml-2 ${value.length ? "text-warn" : "text-mute"}`}>
            {value.length} of 26 declared
          </span>
        </span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by name or CAS"
          aria-label="Filter allergens"
          className="ml-auto !w-44 !py-0.5 text-[11px]"
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(selfKey && value.includes(selfKey) ? [selfKey] : [])}
            className="text-[11px] text-mute underline-offset-2 hover:text-bright hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <ul className="grid grid-cols-1 gap-x-3 p-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((a) => {
          const on = value.includes(a.key);
          return (
            <li key={a.key}>
              <label
                className={`mb-0 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[11.5px] transition-colors hover:bg-ink-850 ${
                  on ? "text-bright" : "text-dim"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(a.key)}
                  className="h-3.5 w-3.5 shrink-0 accent-[var(--color-warn)]"
                />
                <span className="min-w-0 flex-1 truncate" title={a.name}>
                  {a.name}
                </span>
                {a.banned && (
                  <span className="shrink-0 rounded border border-danger/40 bg-danger/10 px-1 text-[9.5px] font-medium text-danger">
                    banned
                  </span>
                )}
                {a.key === selfKey && (
                  <span className="shrink-0 rounded border border-warn/40 bg-warn/10 px-1 text-[9.5px] font-medium text-warn">
                    this material
                  </span>
                )}
                <span className="num shrink-0 text-[11px] text-mute">{a.cas}</span>
              </label>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-1.5 py-2 text-[11px] text-mute">No allergen matches “{filter}”.</li>
        )}
      </ul>
    </fieldset>
  );
}
