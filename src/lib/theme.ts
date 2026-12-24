/** The app's built-in colour schemes, chosen in Settings and kept in a cookie. */
export const SCHEMES = [
  { id: "light", label: "Frost (light)" },
  { id: "dark", label: "Graphite (dark)" },
  { id: "atlas", label: "Atlas (paper)" },
] as const;

export type Scheme = (typeof SCHEMES)[number]["id"];

export const THEME_COOKIE = "theme";

/** An unknown or missing value falls back to Graphite (dark). */
export const schemeOf = (v: string | undefined): Scheme =>
  SCHEMES.some((s) => s.id === v) ? (v as Scheme) : "dark";

/** The glow colour of signals, chosen beside the scheme. globals.css paints each one by its id. */
export const ACCENTS = [
  { id: "periwinkle", label: "Periwinkle", hex: "#B9C6FF" },
  { id: "lime", label: "Lime", hex: "#D4F54A" },
  { id: "mint", label: "Mint", hex: "#9BE8C8" },
  { id: "amber", label: "Amber", hex: "#FFC46B" },
] as const;

export type Accent = (typeof ACCENTS)[number]["id"];

export const ACCENT_COOKIE = "accent";

export const accentOf = (v: string | undefined): Accent =>
  ACCENTS.some((a) => a.id === v) ? (v as Accent) : "periwinkle";
