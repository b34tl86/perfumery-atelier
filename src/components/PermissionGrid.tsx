"use client";

import { useId } from "react";
import { sliding } from "@/lib/motion";
import { MODULES, SHOWS, parsePermissions, type Level, type ModuleKey, type Permissions } from "@/lib/permissions";
import { Button } from "./ui";

const LEVEL_NAMES: Record<Level, string> = { none: "No access", view: "View", edit: "Edit", full: "Full" };
const LEVELS = Object.keys(LEVEL_NAMES) as Level[];

/** One question with a few answers, as radio buttons: Tab reaches it, the arrow keys choose. */
export function Choice<K extends string>({ label, options, value, onChange }: { label: string; options: Record<K, string>; value: K; onChange: (next: K) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2">
      <span aria-hidden className="text-[13px] text-bright">{label}</span>
      <div ref={sliding} className="m-seg w-full sm:w-auto">
        {(Object.keys(options) as K[]).map((k) => (
          <label
            key={k}
            className={`relative mb-0 flex-1 cursor-pointer justify-center pointer-coarse:min-h-11 sm:flex-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-bright ${k === value ? "m-bevel-raised font-medium !text-bright" : ""}`}
          >
            <input type="radio" name={name} className="sr-only" checked={k === value} onChange={() => onChange(k)} />
            {options[k]}
          </label>
        ))}
      </div>
    </div>
  );
}

const NAMES_ONLY: ModuleKey[] = ["evaluations", "settings"];

/** What opening a module also lets somebody see of others, or null when that is nothing. */
function alsoShows(key: ModuleKey, label: string): string | null {
  if (key === "orders") return "Orders also shows your customers' contact details, the names of formulas and oils, and what each bottle costs you.";
  if (key === "finance") return "Finance also shows your sales and profit, the names and costs of formulas and oils, and in Production and Inspired Oils what each batch brought back.";
  const others = SHOWS[key];
  if (!others.length) return null;
  const list = others.length > 1 ? `${others.slice(0, -1).join(", ")} and ${others.at(-1)}` : others[0];
  if (NAMES_ONLY.includes(key)) return `${label} also shows the names of ${list}.`;
  return `${label} also shows ${list}, with ${key === "production" ? "quantities and costs" : "their costs"}.`;
}

/** What somebody may do in every module. */
export function PermissionGrid({ value, onChange }: { value: Permissions; onChange: (next: Permissions) => void }) {
  const notes = MODULES.flatMap(({ key, label }) => (value[key] === "none" ? [] : (alsoShows(key, label) ?? [])));
  return (
    <div className="@container">
      <div role="group" aria-label="Set all to" className="mb-2 flex flex-wrap items-center gap-2">
        <span aria-hidden className="mr-1 basis-full text-[12px] text-dim sm:basis-auto">Set all to</span>
        {LEVELS.map((level) => (
          <Button key={level} type="button" className="pointer-coarse:min-h-11" onClick={() => onChange(parsePermissions(Object.fromEntries(MODULES.map(({ key }) => [key, level]))))}>
            {LEVEL_NAMES[level]}
          </Button>
        ))}
      </div>
      <div className="grid gap-x-12 @3xl:grid-cols-2">
        {MODULES.map(({ key, label }) => (
          <div key={key} className="border-b border-ink-800">
            <Choice label={label} options={LEVEL_NAMES} value={value[key]} onChange={(level) => onChange({ ...value, [key]: level })} />
          </div>
        ))}
      </div>
      {notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-[12px] leading-relaxed text-dim">
          {notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
    </div>
  );
}
