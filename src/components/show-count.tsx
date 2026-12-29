"use client";

import { Children, useSyncExternalStore, type ReactNode } from "react";
import { copyLayout, useFromLayout } from "./saved-layout";

/**
 * How many items each list on the Bench shows. A preference of the device in
 * hand, like the short rows in compact-rows-store, so it lives in localStorage.
 * Any whole number from 1 up, chosen in Settings.
 */
const START = { formulas: 5, materials: 10, needs: 3, recent: 5, families: 20 } as const;
export type BenchList = keyof typeof START;

const listeners = new Set<() => void>();
/** The choice where storage is blocked: kept until the page is closed. */
const unsaved = new Map<BenchList, number>();
const keyOf = (list: BenchList) => `atelier:bench-${list}-count`;

const countOf = (saved: number | undefined, list: BenchList) => (saved && Number.isInteger(saved) && saved > 0 ? saved : START[list]);

export function readCount(list: BenchList): number {
  let saved = unsaved.get(list);
  try {
    saved = Number(localStorage.getItem(keyOf(list)));
  } catch {}
  return countOf(saved, list);
}

export function setCount(list: BenchList, count: number) {
  try {
    localStorage.setItem(keyOf(list), String(count));
    copyLayout();
  } catch {
    unsaved.set(list, count);
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useShowCount(list: BenchList) {
  const first = countOf(Number(useFromLayout(keyOf(list))), list);
  return useSyncExternalStore(subscribe, () => readCount(list), () => first);
}

/** The first items of a list drawn on the server, as many as chosen. */
export function ShownItems({ list, children }: { list: BenchList; children: ReactNode }) {
  return <ul>{Children.toArray(children).slice(0, useShowCount(list))}</ul>;
}
