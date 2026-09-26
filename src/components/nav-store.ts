"use client";

/**
 * Sidebar collapse, kept in localStorage and read through an external store so
 * the server render and the first client render agree without an effect.
 */
const KEY = "atelier:sidebar-collapsed";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    // Private windows and blocked site data both throw; expanded is the default.
    return false;
  }
}

export function toggleCollapsed() {
  try {
    localStorage.setItem(KEY, read() ? "0" : "1");
  } catch {
    /* ignore — the toggle simply will not persist */
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const getSnapshot = read;
export const getServerSnapshot = () => false;
