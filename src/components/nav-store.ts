"use client";

import { useSyncExternalStore } from "react";
import { copyLayout, useFromLayout } from "./saved-layout";

/**
 * Sidebar collapse, kept in localStorage. The first render uses the copy the
 * server had, so a folded menu does not open and close while loading.
 */
const KEY = "atelier:sidebar-collapsed";
/** Below this the page needs the room, so the strip is the default until someone chooses. */
const NARROW = "(max-width: 1200px)";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    const chosen = localStorage.getItem(KEY);
    if (chosen !== null) return chosen === "1";
  } catch {
    /* Private windows and blocked site data both throw; use the default. */
  }
  return window.matchMedia(NARROW).matches;
}

export function toggleCollapsed() {
  try {
    localStorage.setItem(KEY, read() ? "0" : "1");
    copyLayout();
  } catch {
    /* ignore — the toggle simply will not persist */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  const narrow = window.matchMedia(NARROW);
  listeners.add(l);
  narrow.addEventListener("change", l);
  return () => {
    listeners.delete(l);
    narrow.removeEventListener("change", l);
  };
}

export function useCollapsed() {
  const first = useFromLayout(KEY) === "1";
  return useSyncExternalStore(subscribe, read, () => first);
}
