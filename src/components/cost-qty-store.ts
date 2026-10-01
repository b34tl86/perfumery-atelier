"use client";

/**
 * The quantity the compound cost is quoted against. Kept in localStorage and
 * read through an external store, so the server render and the first client
 * render agree without an effect — the same approach the sidebar uses for its
 * collapse state in nav-store.ts.
 */
const KEY = "costQty";
/** Per gram, which is what the figure means before a quantity is chosen. */
const DEFAULT_QTY = 1;
const listeners = new Set<() => void>();

function read(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_QTY;
  } catch {
    // Private windows and blocked site data both throw.
    return DEFAULT_QTY;
  }
}

export function setCostQty(qty: number) {
  try {
    localStorage.setItem(KEY, String(qty));
  } catch {
    /* ignore — the choice simply will not persist */
  }
  listeners.forEach((l) => l());
}

export function subscribeCostQty(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const getCostQtySnapshot = read;
export const getCostQtyServerSnapshot = () => DEFAULT_QTY;
