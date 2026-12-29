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

const unsavedViews = new Map<string, string>();
const viewKey = (page: RowsPage | "bench") => `atelier:${page}-view`;

/** The layout a page was last left in, or `start`. A saved one the page no longer has is ignored. */
export function readView<T extends string>(page: RowsPage | "bench", options: readonly T[], start: T): T {
  let saved = unsavedViews.get(page) ?? null;
  try {
    saved = localStorage.getItem(viewKey(page));
  } catch {}
  return options.find((o) => o === saved) ?? start;
}

export function setView(page: RowsPage | "bench", view: string) {
  try {
    localStorage.setItem(viewKey(page), view);
  } catch {
    unsavedViews.set(page, view);
  }
  listeners.forEach((l) => l());
}

/** Like useState, but the page opens the way it was last used on this device. */
export function useLastView<T extends string>(page: RowsPage | "bench", options: readonly T[], start: T): [T, (view: T) => void] {
  const view = useSyncExternalStore(subscribe, () => readView(page, options, start), () => start);
  return [view, (next) => setView(page, next)];
}

export const LIST_VIEWS = ["list", "cards"] as const;
