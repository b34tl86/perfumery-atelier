"use client";

import { useId, useState } from "react";

/**
 * Explains a control on hover, focus or tap. The text is linked by
 * aria-describedby rather than a title attribute, so a screen reader
 * announces it and a touch user can reach it.
 */
export function Tooltip({
  label,
  children,
  side = "top",
}: {
  label: string;
  children: React.ReactNode;
  side?: "top" | "bottom";
}) {
  const [shown, setShown] = useState(false);
  const id = useId();

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      onTouchStart={() => setShown((v) => !v)}
    >
      <span aria-describedby={id} className="inline-flex">
        {children}
      </span>
      <span
        id={id}
        role="tooltip"
        hidden={!shown}
        className={`m-tip pointer-events-none absolute left-1/2 z-50 w-max max-w-[220px] -translate-x-1/2 whitespace-normal rounded border border-ink-600 bg-ink-800 px-2 py-1 text-[11px] leading-snug text-dim shadow-lg ${
          side === "top" ? "bottom-full mb-1.5 origin-bottom" : "top-full mt-1.5 origin-top"
        }`}
      >
        {label}
      </span>
    </span>
  );
}
