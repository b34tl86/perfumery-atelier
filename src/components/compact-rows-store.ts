"use client";

import { useSyncExternalStore } from "react";
import { copyLayout, useFromLayout } from "./saved-layout";

/**
 * Whether a page's list keeps to short rows or shows the detail as well.
 * A preference of the device in hand — a phone at the bench and a desktop at
 * the desk want different things — so it lives in localStorage, one choice per
 * page. The first render uses the copy the server had, so nothing changes after loading.
 */
export type RowsPage = "materials" | "formulas" | "accords" | "oils" | "shopping" | "production" | "orders";

const listeners = new Set<() => void>();
/** The choice where storage is blocked, as in some private windows: kept until the page is closed. */
const unsaved = new Map<RowsPage, boolean>();
const keyOf = (page: RowsPage) => `atelier:${page}-compact-rows`;

const compactOf = (saved: string | null, start: boolean) => (saved === null ? start : saved !== "0");

/** `start` is how the page opens until someone chooses. */
export function readCompact(page: RowsPage, start: boolean): boolean {
  try {
    return compactOf(localStorage.getItem(keyOf(page)), start);
  } catch {
    return unsaved.get(page) ?? start;
  }
}

export function setCompact(page: RowsPage, compact: boolean) {
  try {
    localStorage.setItem(keyOf(page), compact ? "1" : "0");
    copyLayout();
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
  const first = compactOf(useFromLayout(keyOf(page)), start);
  const compact = useSyncExternalStore(subscribe, () => readCompact(page, start), () => first);
  return [compact, (next) => setCompact(page, next)];
}

const unsavedViews = new Map<string, string>();
const viewKey = (page: RowsPage | "bench") => `atelier:${page}-view`;

const viewOf = <T extends string>(saved: string | null, options: readonly T[], start: T) => options.find((o) => o === saved) ?? start;

/** The layout a page was last left in, or `start`. A saved one the page no longer has is ignored. */
export function readView<T extends string>(page: RowsPage | "bench", options: readonly T[], start: T): T {
  let saved = unsavedViews.get(page) ?? null;
  try {
    saved = localStorage.getItem(viewKey(page));
  } catch {}
  return viewOf(saved, options, start);
}

export function setView(page: RowsPage | "bench", view: string) {
  try {
    localStorage.setItem(viewKey(page), view);
    copyLayout();
  } catch {
    unsavedViews.set(page, view);
  }
  listeners.forEach((l) => l());
}

/** Like useState, but the page opens the way it was last used on this device. */
export function useLastView<T extends string>(page: RowsPage | "bench", options: readonly T[], start: T): [T, (view: T) => void] {
  const first = viewOf(useFromLayout(viewKey(page)), options, start);
  const view = useSyncExternalStore(subscribe, () => readView(page, options, start), () => first);
  return [view, (next) => setView(page, next)];
}

export const LIST_VIEWS = ["list", "cards"] as const;
