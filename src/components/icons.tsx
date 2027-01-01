import type React from "react";
import type { SVGProps } from "react";

/** Inline so nothing is fetched from a CDN and both themes inherit colour. */
const base = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export type IconName =
  | "bench"
  | "materials"
  | "oils"
  | "accords"
  | "formulas"
  | "compare"
  | "evaluations"
  | "production"
  | "labels"
  | "orders"
  | "finance"
  | "shopping"
  | "import"
  | "deleted"
  | "feeds"
  | "settings"
  | "safety"
  | "menu"
  | "close"
  | "chevron"
  | "undo"
  | "redo"
  | "up"
  | "down"
  | "ordered"
  | "empty"
  | "low"
  | "waiting"
  | "wish"
  | "skipped"
  | "check";

export function Icon({ name, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const p = { ...base, ...rest };
  switch (name) {
    case "bench":
      return (
        <svg {...p}>
          <rect x="3" y="3" width="7" height="7" rx="2" />
          <rect x="14" y="3" width="7" height="7" rx="2" />
          <rect x="3" y="14" width="7" height="7" rx="2" />
          <rect x="14" y="14" width="7" height="7" rx="2" />
        </svg>
      );
    case "materials":
      return (
        <svg {...p}>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3z" />
          <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />
        </svg>
      );
    case "oils":
      return (
        <svg {...p}>
          <path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z" />
          <path d="M9 14.5a3 3 0 0 0 3 3" />
        </svg>
      );
    case "accords":
      return (
        <svg {...p}>
          <circle cx="9" cy="10" r="5" />
          <circle cx="15" cy="10" r="5" />
          <circle cx="12" cy="15" r="5" />
        </svg>
      );
    case "formulas":
      return (
        <svg {...p}>
          <path d="M9 3h6v4l4.5 9.2A3 3 0 0 1 16.8 21H7.2a3 3 0 0 1-2.7-4.8L9 7V3z" />
          <path d="M7.5 15h9" />
        </svg>
      );
    case "compare":
      return (
        <svg {...p}>
          <path d="M4 6h10M4 12h16M4 18h8" />
          <circle cx="18" cy="6" r="2" />
          <circle cx="16" cy="18" r="2" />
        </svg>
      );
    case "evaluations":
      return (
        <svg {...p}>
          <path d="M12 21s-6-4.2-6-10a6 6 0 1 1 12 0c0 5.8-6 10-6 10z" />
          <circle cx="12" cy="11" r="2" />
        </svg>
      );
    case "labels":
      return (
        <svg {...p}>
          <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9z" />
          <circle cx="7.5" cy="7.5" r="1.5" />
        </svg>
      );
    case "production":
      return (
        <svg {...p}>
          <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" />
        </svg>
      );
    case "orders":
      return (
        <svg {...p}>
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
      );
    case "finance":
      return (
        <svg {...p}>
          <path d="M4 20V4M4 20h16" />
          <path d="M8 16v-4M12 16V8M16 16v-6" />
        </svg>
      );
    case "shopping":
      return (
        <svg {...p}>
          <path d="M6 7h12l1.2 13H4.8L6 7z" />
          <path d="M9 7a3 3 0 0 1 6 0" />
        </svg>
      );
    case "deleted":
      return (
        <svg {...p}>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6 7l1 13h10l1-13" />
        </svg>
      );
    case "import":
      return (
        <svg {...p}>
          <path d="M12 3v11" />
          <path d="M8 10l4 4 4-4" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
      );
    case "feeds":
      return (
        <svg {...p}>
          <path d="M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
          <path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14" />
        </svg>
      );
    case "settings":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 14.6a2 2 0 1 1 0-4 1.6 1.6 0 0 0 1.7-1.2l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 4.6V4a2 2 0 1 1 4 0v.6a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.6a1.6 1.6 0 0 0-1 .8z" />
        </svg>
      );
    case "safety":
      return (
        <svg {...p}>
          <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "menu":
      return (
        <svg {...p}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...p}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "undo":
      return (
        <svg {...p}>
          <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
        </svg>
      );
    case "redo":
      return (
        <svg {...p}>
          <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
        </svg>
      );
    case "up":
      return (
        <svg {...p}>
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
      );
    case "down":
      return (
        <svg {...p}>
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      );
    case "check":
      return (
        <svg {...p}>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      );
    case "ordered":
      return (
        <svg {...p}>
          <path d="M3 6h11v11H3zM14 10h4l3 3.5V17h-7z" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="18" r="2" />
        </svg>
      );
    case "empty":
      return (
        <svg {...p}>
          <path d="M10 3h4v3l3 3.5V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9.5L10 6z" />
          <path d="M4 4l16 17" />
        </svg>
      );
    case "low":
      return (
        <svg {...p}>
          <path d="M10 3h4v3l3 3.5V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9.5L10 6z" />
          <path d="M7 16h10v3a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "waiting":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      );
    case "wish":
      return (
        <svg {...p}>
          <path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />
        </svg>
      );
    case "skipped":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M8 12h8" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...p}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      );
  }
}

/** Each odour family's mark, tinted with its colour. Families without their own share a near one. */
const FAMILY_PATHS: Record<string, React.ReactNode> = {
  woody: <><path d="M12 3 6.5 11h3.5L5.5 17h13L14 11h3.5L12 3z"/><path d="M12 17v4"/></>,
  citrus: <><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7"/></>,
  floral: <><circle cx="12" cy="12" r="2.6"/><path d="M12 4.5a2.8 2.8 0 0 1 2.4 4.2A2.8 2.8 0 0 1 18.8 11a2.8 2.8 0 0 1-2.4 4.4A2.8 2.8 0 0 1 12 19.5a2.8 2.8 0 0 1-4.4-4.1A2.8 2.8 0 0 1 5.2 11a2.8 2.8 0 0 1 4.4-2.3A2.8 2.8 0 0 1 12 4.5z"/></>,
  amber: <><path d="M12 3 6 9.5 12 21l6-11.5L12 3z"/><path d="M6 9.5h12"/></>,
  musk: <><path d="M7.5 16.5h9.5a3.5 3.5 0 0 0 .5-6.95A5 5 0 0 0 8 8.3a3.8 3.8 0 0 0-.5 8.2z"/></>,
  green: <><path d="M5 19c2-9 7-13 14-14-1 7-5 12-14 14z"/><path d="M5 19 14 10"/></>,
  spicy: <><path d="M12 3c1 4 4.5 5.5 4.5 10a4.5 4.5 0 1 1-9 0c0-2.5 1.2-4 2.2-5.2-.2 1.8.8 2.8 1.8 2.8.8-2.2 0-5.2.5-7.6z"/></>,
  resinous: <><path d="M12 3s6 6.8 6 11a6 6 0 1 1-12 0c0-4.2 6-11 6-11z"/><path d="M10 14.5a2.5 2.5 0 0 0 2.5 2.5"/></>,
  balsamic: <><path d="M12 3.5s5.5 6.2 5.5 10a5.5 5.5 0 1 1-11 0c0-3.8 5.5-10 5.5-10z"/></>,
  gourmand: <><ellipse cx="12" cy="12" rx="5.5" ry="8" transform="rotate(28 12 12)"/><path d="M15.8 5.2c-2.5 3.5-5 8-7.6 13.6"/></>,
  marine: <><path d="M3 10c2.2 0 2.2-2.2 4.5-2.2S9.8 10 12 10s2.2-2.2 4.5-2.2S18.8 10 21 10"/><path d="M3 15.5c2.2 0 2.2-2.2 4.5-2.2s2.3 2.2 4.5 2.2 2.2-2.2 4.5-2.2 2.3 2.2 4.5 2.2"/></>,
  aldehydic: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><circle cx="18.5" cy="17.5" r="1.5"/></>,
  earthy: <><path d="m3 18 5.5-8.5 3.5 5 3-3.5L21 18H3z"/></>,
  fruity: <><circle cx="8.5" cy="16" r="3.5"/><circle cx="15.5" cy="16" r="3.5"/><path d="M8.5 12.5C9 8.5 12 6 12 4.5c0 1.5 3 4 3.5 8"/></>,
  leather: <><path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3z"/></>,
  tobacco: <><path d="M18 4c-8 1-13 6-13 15 9 0 14-5 13-15z"/><path d="M5 19c4-4 7-7 10-10"/></>,
  herbal: <><path d="M12 20V5"/><path d="M12 14c-3.5 0-5.5-2-5.5-5 3.5 0 5.5 2 5.5 5z"/><path d="M12 11c3.5 0 5.5-2 5.5-5-3.5 0-5.5 2-5.5 5z"/></>,
  animalic: <><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a5.8 5.8 0 0 0 9.5 9.5z"/></>,
};
const NEAR: Record<string, string> = { herbal: "green", tobacco: "green", animalic: "leather" };

export function FamilyTile({ family, size = "md" }: { family: string; size?: "sm" | "md" }) {
  return (
    <span
      className={`fam-tile${size === "sm" ? " sm" : ""}`}
      style={{ "--c": `var(--color-fam-${family}, var(--color-mute))` } as React.CSSProperties}
      title={family}
      aria-hidden
    >
      <svg width={size === "sm" ? 13 : 16} height={size === "sm" ? 13 : 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {FAMILY_PATHS[family] ?? FAMILY_PATHS[NEAR[family]] ?? <circle cx="12" cy="12" r="7" />}
      </svg>
    </span>
  );
}
