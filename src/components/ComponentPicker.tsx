"use client";

import { useMemo, useRef, useState } from "react";
import type { Accord, Ingredient } from "@/db/schema";
import { Button } from "./ui";
import { labelize } from "@/lib/format";

interface Choice {
  kind: "ingredient" | "accord";
  id: string;
  name: string;
  detail: string;
  /** Strengths this can be dosed at. Empty for an accord. */
  strengths: number[];
  defaultDilution: number | null;
}

/**
 * One box for adding a line: search, choose, set the parts and the strength,
 * add.
 *
 * It was a search field beside a dropdown, which is two controls for one
 * decision, and the parts and dilution had to be corrected afterwards in the
 * row the dropdown created. Everything the line needs is stated before it
 * exists.
 */
export function ComponentPicker({
  ingredients,
  accords,
  onAdd,
}: {
  ingredients: Ingredient[];
  accords: Accord[];
  onAdd: (line: {
    kind: "ingredient" | "accord";
    refId: string;
    parts: number;
    dilution?: number;
  }) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [parts, setParts] = useState(1);
  const [dilution, setDilution] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const boxRef = useRef<HTMLInputElement>(null);

  const choices: Choice[] = useMemo(() => {
    const strengthsOf = (i: Ingredient) =>
      [...new Set([100, i.dilution, ...i.dilutions])]
        .filter((d) => Number.isFinite(d) && d > 0 && d <= 100)
        .sort((a, b) => b - a);
    return [
      ...accords.map((a) => ({
        kind: "accord" as const,
        id: a.id,
        name: a.name,
        detail: `accord · ${labelize(a.family)}`,
        strengths: [],
        defaultDilution: null,
      })),
      ...ingredients.map((i) => ({
        kind: "ingredient" as const,
        id: i.id,
        name: i.name,
        detail: [i.cas, labelize(i.note), labelize(i.family), i.maker]
          .filter(Boolean)
          .join(" · "),
        strengths: strengthsOf(i),
        defaultDilution: i.dilution ?? 100,
      })),
    ];
  }, [ingredients, accords]);

  const needle = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!needle) return choices.slice(0, 8);
    return choices
      .filter((c) => `${c.name} ${c.detail}`.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [choices, needle]);

  function choose(choice: Choice) {
    setChosen(choice);
    setQuery(choice.name);
    setOpen(false);
    setCustom(false);
    setDilution(choice.kind === "ingredient" ? choice.defaultDilution : null);
  }

  function reset() {
    setChosen(null);
    setQuery("");
    setParts(1);
    setDilution(null);
    setCustom(false);
    boxRef.current?.focus();
  }

  function add() {
    if (!chosen || parts <= 0) return;
    onAdd({
      kind: chosen.kind,
      refId: chosen.id,
      parts,
      dilution: chosen.kind === "ingredient" ? (dilution ?? undefined) : undefined,
    });
    reset();
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="relative min-w-[220px] flex-1">
        <label htmlFor="component-search">Add component</label>
        <input
          id="component-search"
          ref={boxRef}
          value={query}
          role="combobox"
          aria-expanded={open}
          aria-controls="component-results"
          autoComplete="off"
          placeholder="Search name, CAS, maker or accord…"
          onChange={(e) => {
            setQuery(e.target.value);
            setChosen(null);
            setOpen(true);
            setCursor(0);
          }}
          onFocus={() => setOpen(true)}
          // A click lands before this, so the list survives long enough to be
          // clicked; Escape and a choice close it deliberately.
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "Escape") return setOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setCursor((c) => Math.min(c + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (open && results[cursor]) choose(results[cursor]);
              else if (chosen) add();
            }
          }}
        />
        {open && (
          <ul
            id="component-results"
            role="listbox"
            className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-md border border-ink-600 bg-ink-900 shadow-2xl"
          >
            {results.length === 0 && (
              <li className="px-3 py-2 text-[11px] text-mute">Nothing matches that.</li>
            )}
            {results.map((c, k) => (
              <li key={`${c.kind}-${c.id}`} role="option" aria-selected={k === cursor}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(k)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(c);
                  }}
                  className={`flex w-full flex-col items-start gap-0.5 px-3 py-1.5 text-left transition-colors ${
                    k === cursor ? "bg-ink-800" : ""
                  }`}
                >
                  <span className="text-[12px] text-bright">
                    {c.name}
                    {c.kind === "accord" && (
                      <span className="ml-1.5 rounded border border-gold-dim bg-gold/10 px-1 text-[9px] uppercase text-gold">
                        acc
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-mute">{c.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="w-20">
        <label htmlFor="component-parts">Parts</label>
        <input
          id="component-parts"
          type="number"
          step="0.01"
          min="0"
          value={parts}
          onChange={(e) => setParts(Number(e.target.value))}
          className="num text-right"
        />
      </div>

      <div className="w-28">
        <label htmlFor="component-dilution">Dil %</label>
        {chosen?.kind !== "ingredient" ? (
          <div className="rounded border border-ink-700 bg-ink-900 px-2 py-1.5 text-[12px] text-mute">
            —
          </div>
        ) : custom ? (
          <input
            id="component-dilution"
            type="number"
            step="0.1"
            min="0.01"
            max="100"
            autoFocus
            value={dilution ?? 100}
            onChange={(e) => setDilution(Number(e.target.value))}
            className="num text-right"
          />
        ) : (
          <select
            id="component-dilution"
            value={String(dilution ?? 100)}
            onChange={(e) => {
              if (e.target.value === "custom") return setCustom(true);
              setDilution(Number(e.target.value));
            }}
          >
            {chosen.strengths.map((d) => (
              <option key={d} value={d}>
                {d === 100 ? "—" : `${d}%`}
              </option>
            ))}
            <option value="custom">custom…</option>
          </select>
        )}
      </div>

      <Button variant="primary" onClick={add} disabled={(!chosen || parts <= 0) ? true : undefined}>
        Add
      </Button>
    </div>
  );
}
