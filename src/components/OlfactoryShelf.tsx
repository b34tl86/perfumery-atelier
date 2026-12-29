"use client";

import type { CSSProperties } from "react";
import { useShowCount } from "./show-count";

export type CellState = "ok" | "low" | "out";
type ShelfItem = { id: string; state: CellState; title: string };
/** `family` is null for the row that gathers the families past the chosen number. */
export type ShelfRow = { family: string | null; low: number; items: ShelfItem[] };

const STATES: CellState[] = ["ok", "low", "out"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The first `count` families, and every other one together in a last row. */
export function withOthers(rows: ShelfRow[], count: number): ShelfRow[] {
  const rest = rows.slice(count);
  if (!rest.length) return rows;
  const items = rest.flatMap((r) => r.items);
  return [...rows.slice(0, count), { family: null, low: rest.reduce((s, r) => s + r.low, 0), items: STATES.flatMap((s) => items.filter((i) => i.state === s)) }];
}

/** One row per family, largest first, with a cell for each material. */
export function OlfactoryShelf({ rows }: { rows: ShelfRow[] }) {
  return (
    <ul className="space-y-[3px]">
      {withOthers(rows, useShowCount("families")).map((r, k) => {
        const name = r.family === null ? "Others" : cap(r.family);
        return (
          <li key={r.family ?? " others"} className="grid grid-cols-[80px_minmax(0,1fr)_28px] items-center gap-2">
            <span className="truncate text-[13px] font-medium text-bright">{name}</span>
            <span
              className="atlas-in flex flex-wrap gap-px"
              style={{ "--c": r.family === null ? "var(--color-mute)" : `var(--color-fam-${r.family}, var(--color-mute))`, animationDelay: `${120 + k * 45}ms` } as CSSProperties}
              role="img"
              aria-label={`${name}: ${r.items.length} materials, ${r.low} below reorder`}
            >
              {r.items.map((i) => <span key={i.id} className="atlas-cell" data-s={i.state} title={i.title} />)}
            </span>
            <span className="num text-right text-[11px] text-mute">{r.items.length}</span>
          </li>
        );
      })}
    </ul>
  );
}
