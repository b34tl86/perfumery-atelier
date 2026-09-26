"use client";

import { Tooltip } from "./Tooltip";

/**
 * Placement of a material in the fragrance pyramid, plus the broad olfactive
 * character. Both are stored: the key on the record and its description shown
 * wherever the icon appears.
 */
export interface PyramidOption {
  key: string;
  label: string;
  description: string;
  /** Which of top / heart / base this implies, where it implies one. */
  note?: "top" | "heart" | "base";
  colour: string;
}

export const PYRAMID_OPTIONS: PyramidOption[] = [
  {
    key: "top",
    label: "Top note",
    description: "First impression. Volatile, gone within the first hour or two.",
    note: "top",
    colour: "var(--color-mark-top)",
  },
  {
    key: "heart",
    label: "Heart note",
    description: "The body of the fragrance, emerging as the top fades and lasting hours.",
    note: "heart",
    colour: "var(--color-mark-heart)",
  },
  {
    key: "base",
    label: "Base note",
    description: "The drydown. Tenacious materials that anchor and fix the blend.",
    note: "base",
    colour: "var(--color-mark-base)",
  },
  {
    key: "fresh",
    label: "Fresh",
    description: "Airy, clean and transparent — aldehydic, ozonic or marine in character.",
    colour: "#6fb8d6",
  },
  {
    key: "citrus",
    label: "Citrus",
    description: "Zesty and sparkling. Bright but short-lived without a fixative.",
    colour: "#c9a72b",
  },
  {
    key: "floral",
    label: "Floral",
    description: "Flower character, from indolic and narcotic through to green and dewy.",
    colour: "#cf4f7b",
  },
  {
    key: "woody",
    label: "Woody",
    description: "Dry, resinous or creamy woods. Usually structural and long-lasting.",
    colour: "#9a7a4a",
  },
  {
    key: "oriental",
    label: "Oriental / amber",
    description: "Warm, sweet and balsamic — resins, vanilla, labdanum, spice.",
    colour: "#bb8639",
  },
  {
    key: "modifier",
    label: "Modifier",
    description: "Used in traces to adjust or lift, not as a character in its own right.",
    colour: "#79828f",
  },
];

export const pyramidOption = (key?: string | null) =>
  PYRAMID_OPTIONS.find((o) => o.key === key) ?? null;

/** The stacked-triangle glyph, filled to the level the option represents. */
function PyramidGlyph({ option, active }: { option: PyramidOption; active: boolean }) {
  const fill = active ? option.colour : "currentColor";
  const band = (y: number, w: number, on: boolean) => (
    <rect x={12 - w / 2} y={y} width={w} height={3.1} rx={0.6} fill={on ? fill : "none"} stroke={fill} strokeWidth={1} />
  );
  const lit = { top: [true, false, false], heart: [false, true, false], base: [false, false, true] };
  const rows = option.note ? lit[option.note] : [true, true, true];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {band(5.5, 7, rows[0])}
      {band(10.2, 12, rows[1])}
      {band(14.9, 17, rows[2])}
    </svg>
  );
}

export function PyramidPicker({
  value,
  onChange,
  name,
}: {
  value: string;
  onChange: (key: string) => void;
  /** Rendered as a hidden input so the value posts with the form. */
  name?: string;
}) {
  const selected = pyramidOption(value);
  return (
    <div>
      {name && <input type="hidden" name={name} value={value} />}
      <div
        role="radiogroup"
        aria-label="Fragrance pyramid placement"
        className="flex flex-wrap gap-1 rounded border border-ink-700 bg-ink-850 p-1"
      >
        {PYRAMID_OPTIONS.map((o) => {
          const active = o.key === value;
          return (
            <Tooltip key={o.key} label={`${o.label} — ${o.description}`}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${o.label}. ${o.description}`}
                onClick={() => onChange(active ? "" : o.key)}
                className={`flex items-center gap-1.5 rounded px-2 py-1.5 text-[10px] uppercase tracking-wide transition-colors ${
                  active
                    ? "bg-ink-700 text-bright"
                    : "text-mute hover:bg-ink-800 hover:text-dim"
                }`}
              >
                <PyramidGlyph option={o} active={active} />
                <span className="hidden sm:inline">{o.label}</span>
              </button>
            </Tooltip>
          );
        })}
      </div>
      <p className="mt-1 text-[10px] text-mute">
        {selected ? selected.description : "Optional. Describes where the material sits and how it behaves."}
      </p>
    </div>
  );
}

/** Compact badge for tables and read-only views. */
export function PyramidBadge({ value }: { value?: string | null }) {
  const o = pyramidOption(value);
  if (!o) return null;
  return (
    <Tooltip label={`${o.label} — ${o.description}`}>
      <span
        className="inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] uppercase tracking-wide"
        style={{ borderColor: `${o.colour}55`, color: o.colour, background: `${o.colour}18` }}
      >
        {o.label}
      </span>
    </Tooltip>
  );
}
