"use client";

/**
 * Whether the Materials table shows one line per material instead of three.
 * A preference of the device in hand — a phone at the bench and a desktop at
 * the desk want different things — so it lives in localStorage, read through
 * an external store so the server render and the first client render agree.
 */
const KEY = "atelier:materials-compact-rows";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    // Private windows and blocked site data both throw; detailed is the default.
    return false;
  }
}

export function toggleCompactRows() {
  try {
    localStorage.setItem(KEY, read() ? "0" : "1");
  } catch {
    /* ignore — the switch simply will not persist */
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const getSnapshot = read;
export const getServerSnapshot = () => false;
