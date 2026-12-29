"use client";

import { Children, useSyncExternalStore, type ReactNode } from "react";
import { SHOW_COUNTS } from "@/lib/showCounts";

/**
 * How many items each list on the Bench shows. A preference of the device in
 * hand, like the short rows in compact-rows-store, so it lives in localStorage.
 */
const START = { formulas: 5, materials: 10, needs: 3, recent: 5 } as const;
export type BenchList = keyof typeof START;

const LABELS: Record<BenchList, string> = { formulas: "Formulas to show", materials: "Materials to show", needs: "Needs you items per page", recent: "Recent formulas to show" };

const listeners = new Set<() => void>();
/** The choice where storage is blocked: kept until the page is closed. */
const unsaved = new Map<BenchList, number>();
const keyOf = (list: BenchList) => `atelier:bench-${list}-count`;

export function readCount(list: BenchList): number {
  let saved = unsaved.get(list);
  try {
    saved = Number(localStorage.getItem(keyOf(list)));
  } catch {}
  return saved && SHOW_COUNTS.includes(saved) ? saved : START[list];
}

export function setCount(list: BenchList, count: number) {
  try {
    localStorage.setItem(keyOf(list), String(count));
  } catch {
    unsaved.set(list, count);
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const useShowCount = (list: BenchList) => useSyncExternalStore(subscribe, () => readCount(list), () => START[list]);

/** A list's header buttons, with the choice of how many items it shows. */
export function ShowCount({ list, children }: { list: BenchList; children?: ReactNode }) {
  const count = useShowCount(list);
  return (
    <div className="flex items-center gap-2">
      <select aria-label={LABELS[list]} value={count} onChange={(e) => setCount(list, Number(e.target.value))} className="!w-auto">
        {SHOW_COUNTS.map((n) => <option key={n} value={n}>Show {n}</option>)}
      </select>
      {children}
    </div>
  );
}

/** The first items of a list drawn on the server, as many as chosen. */
export function ShownItems({ list, children }: { list: BenchList; children: ReactNode }) {
  return <ul>{Children.toArray(children).slice(0, useShowCount(list))}</ul>;
}
