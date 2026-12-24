"use client";

/**
 * Whether the Materials table keeps to one line per material, or adds synonym, IFRA, supplier and descriptors.
 * A preference of the device in hand — a phone at the bench and a desktop at
 * the desk want different things — so it lives in localStorage, read through
 * an external store so the server render and the first client render agree.
 */
const KEY = "atelier:materials-compact-rows";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    // Private windows and blocked site data both throw; compact is the default.
    return true;
  }
}

export function setCompactRows(compact: boolean) {
  try {
    localStorage.setItem(KEY, compact ? "1" : "0");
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
export const getServerSnapshot = () => true;
