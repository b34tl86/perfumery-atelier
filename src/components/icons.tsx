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
  | "shopping"
  | "import"
  | "deleted"
  | "feeds"
  | "settings"
  | "menu"
  | "close"
  | "chevron";

export function Icon({ name, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const p = { ...base, ...rest };
  switch (name) {
    case "bench":
      return (
        <svg {...p}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case "materials":
      return (
        <svg {...p}>
          <path d="M9 3h6v4l4 9a4 4 0 0 1-3.6 5H8.6A4 4 0 0 1 5 16l4-9V3z" />
          <path d="M6.5 14h11" />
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
          <circle cx="9" cy="9" r="5" />
          <circle cx="15" cy="15" r="5" />
        </svg>
      );
    case "formulas":
      return (
        <svg {...p}>
          <path d="M5 3h14v18l-7-4-7 4V3z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
      );
    case "compare":
      return (
        <svg {...p}>
          <path d="M12 3v18" />
          <path d="M6 7l-3 5 3 5M18 7l3 5-3 5" />
        </svg>
      );
    case "evaluations":
      return (
        <svg {...p}>
          <path d="M12 4l2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16l-4.6 2.4.9-5.2L4.5 9.5l5.2-.7L12 4z" />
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
          <path d="M4 20h16" />
          <path d="M7 20V9l5 3V9l5 3v8" />
        </svg>
      );
    case "shopping":
      return (
        <svg {...p}>
          <path d="M4 5h2l2 11h10l2-8H7" />
          <circle cx="10" cy="20" r="1.2" />
          <circle cx="17" cy="20" r="1.2" />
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
    case "chevron":
      return (
        <svg {...p}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      );
  }
}
