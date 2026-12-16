/** The app's built-in colour schemes, chosen in Settings and kept in a cookie. */
export const SCHEMES = [
  { id: "light", label: "Light", note: "Neutral white panels on a soft grey page." },
  { id: "dark", label: "Dark", note: "Charcoal, with text a step off white." },
  { id: "atlas", label: "Atlas", note: "Sand and paper with a dark green sidebar." },
] as const;

export type Scheme = (typeof SCHEMES)[number]["id"];

export const THEME_COOKIE = "theme";

/** An unknown or missing value falls back to light. */
export const schemeOf = (v: string | undefined): Scheme =>
  SCHEMES.some((s) => s.id === v) ? (v as Scheme) : "light";
