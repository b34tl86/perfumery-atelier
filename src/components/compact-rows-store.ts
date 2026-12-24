"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether a page's list keeps to short rows or shows the detail as well.
 * A preference of the device in hand — a phone at the bench and a desktop at
 * the desk want different things — so it lives in localStorage, one choice per
 * page, read through an external store so the server render and the first
 * client render agree.
 */
export type RowsPage = "materials" | "formulas" | "accords" | "oils" | "shopping" | "production";

const listeners = new Set<() => void>();
/** The choice where storage is blocked, as in some private windows: kept until the page is closed. */
const unsaved = new Map<RowsPage, boolean>();
const keyOf = (page: RowsPage) => `atelier:${page}-compact-rows`;

/** `start` is how the page opens until someone chooses. */
export function readCompact(page: RowsPage, start: boolean): boolean {
  try {
    const saved = localStorage.getItem(keyOf(page));
    return saved === null ? start : saved !== "0";
  } catch {
    return unsaved.get(page) ?? start;
  }
}

export function setCompact(page: RowsPage, compact: boolean) {
  try {
    localStorage.setItem(keyOf(page), compact ? "1" : "0");
  } catch {
    unsaved.set(page, compact);
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCompactRows(page: RowsPage, start: boolean): [boolean, (compact: boolean) => void] {
  const compact = useSyncExternalStore(subscribe, () => readCompact(page, start), () => start);
  return [compact, (next) => setCompact(page, next)];
}
