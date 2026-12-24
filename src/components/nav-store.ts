"use client";

/**
 * Sidebar collapse, kept in localStorage and read through an external store so
 * the server render and the first client render agree without an effect.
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
  } catch {
    /* ignore — the toggle simply will not persist */
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  const narrow = window.matchMedia(NARROW);
  listeners.add(l);
  narrow.addEventListener("change", l);
  return () => {
    listeners.delete(l);
    narrow.removeEventListener("change", l);
  };
}

export const getSnapshot = read;
export const getServerSnapshot = () => false;
