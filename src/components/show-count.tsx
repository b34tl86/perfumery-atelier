"use client";

import { Children, useSyncExternalStore, type ReactNode } from "react";
import type { ModuleKey } from "@/lib/permissions";
import { copyLayout, useFromLayout } from "./saved-layout";

/**
 * How many items each list on the Bench, and each page of a table, shows. A preference of the device in
 * hand, like the short rows in compact-rows-store, so it lives in localStorage.
 * Any whole number from 1 up, chosen in Settings.
 */
const START = { formulas: 5, materials: 10, needs: 3, recent: 5, families: 20 } as const;
export type BenchList = keyof typeof START;

/** The menus with a table, by their name in Settings. */
export const TABLE_PAGES = {
  materials: "Materials", shopping: "Shopping", oils: "Inspired Oils", formulas: "Formulas", accords: "Accords",
  evaluations: "Evaluations", production: "Production", orders: "Orders", expenses: "Finance", feeds: "Feeds", deleted: "Deleted",
} as const;
export type TablePage = keyof typeof TABLE_PAGES;
/** Those offered only to who may open them. */
export const GIVEN_PAGES: Partial<Record<TablePage, ModuleKey>> = { orders: "orders", expenses: "finance" };
/** Rows on a page until someone chooses, where the saved settings have no say. */
export const START_ROWS = 25;
export type CountedList = BenchList | `${TablePage}-rows`;

const listeners = new Set<() => void>();
/** The choice where storage is blocked: kept until the page is closed. */
const unsaved = new Map<CountedList, number>();
const keyOf = (list: CountedList) => (list in START ? `atelier:bench-${list}-count` : `atelier:${list}-count`);
const startOf = (list: CountedList): number => START[list as BenchList] ?? START_ROWS;

const countOf = (saved: number | undefined, start: number) => (saved && Number.isInteger(saved) && saved > 0 ? saved : start);

export function readCount(list: CountedList, start = startOf(list)): number {
  let saved = unsaved.get(list);
  try {
    saved = Number(localStorage.getItem(keyOf(list)));
  } catch {}
  return countOf(saved, start);
}

export function setCount(list: CountedList, count: number) {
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

export function useShowCount(list: CountedList, start = startOf(list)) {
  const first = countOf(Number(useFromLayout(keyOf(list))), start);
  return useSyncExternalStore(subscribe, () => readCount(list, start), () => first);
}

export const useTableRows = (page: TablePage, start: number) => useShowCount(`${page}-rows`, start);

/** The first items of a list drawn on the server, as many as chosen. */
export function ShownItems({ list, children }: { list: BenchList; children: ReactNode }) {
  return <ul>{Children.toArray(children).slice(0, useShowCount(list))}</ul>;
}
