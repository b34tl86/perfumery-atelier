/** The app's built-in colour schemes, chosen in Settings and kept in a cookie. */
export const SCHEMES = [
  { id: "dark", label: "Graphite", note: "Deep graphite glass with soft bevel rims and periwinkle glow." },
  { id: "light", label: "Frost", note: "Frosted machined glass with periwinkle signals and a dark icon rail." },
  { id: "atlas", label: "Atlas", note: "Sand and paper with a dark green sidebar." },
] as const;

export type Scheme = (typeof SCHEMES)[number]["id"];

export const THEME_COOKIE = "theme";

/** An unknown or missing value falls back to Graphite (dark). */
export const schemeOf = (v: string | undefined): Scheme =>
  SCHEMES.some((s) => s.id === v) ? (v as Scheme) : "dark";
