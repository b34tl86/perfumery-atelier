/**
 * How this device left the pages: box sizes, layouts and the folded menu.
 * localStorage holds the choices; this cookie is a copy the server can read, so
 * the first paint is already right.
 */
export const LAYOUT_COOKIE = "layout";
const PREFIX = "atelier:";
const LAYOUT_KEY = /^atelier:([a-z-]+-(?:view|count|columns|compact-rows|collapsed))$/;

export type SavedLayout = Record<string, string>;

/** Anybody can edit a cookie, so whoever uses a value checks it as they do one from localStorage. */
export const readLayout = (cookie: string | undefined): SavedLayout => Object.fromEntries(new URLSearchParams(cookie ?? ""));

export const layoutText = (stored: Iterable<[string, string]>) =>
  new URLSearchParams([...stored].flatMap(([k, v]) => { const name = LAYOUT_KEY.exec(k)?.[1]; return name ? [[name, v]] : []; })).toString();

/** The choice under a localStorage key, as the cookie had it. */
export const fromLayout = (layout: SavedLayout, key: string): string | null => layout[key.slice(PREFIX.length)] ?? null;
