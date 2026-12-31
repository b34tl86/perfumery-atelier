"use client";

import { useSyncExternalStore } from "react";
import { copyLayout, useFromLayout } from "./saved-layout";

/** Which columns of a table are switched off. A preference of the device in hand, like the rows per page in show-count. */
const listeners = new Set<() => void>();
/** The choice where storage is blocked: kept until the page is closed. */
const unsaved = new Map<string, string>();
const keyOf = (table: string) => `atelier:${table}-columns`;

function read(table: string): string {
  try {
    return localStorage.getItem(keyOf(table)) ?? "";
  } catch {
    return unsaved.get(table) ?? "";
  }
}

export function setHidden(table: string, ids: string[]) {
  const text = ids.join("|");
  try {
    if (text) localStorage.setItem(keyOf(table), text);
    else localStorage.removeItem(keyOf(table));
    copyLayout();
  } catch {
    unsaved.set(table, text);
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useHidden(table: string): string[] {
  const first = useFromLayout(keyOf(table)) ?? "";
  const text = useSyncExternalStore(subscribe, () => read(table), () => first);
  return text ? text.split("|") : [];
}
