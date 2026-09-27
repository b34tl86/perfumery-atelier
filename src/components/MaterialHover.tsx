"use client";

import { useState } from "react";
import type { Ingredient } from "@/db/schema";
import { labelize } from "@/lib/format";

/**
 * What a material is, without leaving the sheet.
 *
 * At the bench the question behind a name is almost always the same one —
 * what is this, what does it smell of, how is it used — and answering it
 * currently costs a trip to the library and the loss of your place in the
 * formula. This answers it in place, on hover, focus or tap.
 */
export function MaterialHover({
  material,
  children,
}: {
  material: Ingredient;
  children: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);

  const rows: { label: string; value: React.ReactNode }[] = [
    material.synonym ? { label: "Also", value: material.synonym } : null,
    material.cas ? { label: "CAS", value: <span className="num">{material.cas}</span> } : null,
    material.maker ? { label: "Maker", value: material.maker } : null,
    {
      label: "Profile",
      value:
        material.descriptors.length > 0
          ? material.descriptors.join(", ")
          : labelize(material.family),
    },
    material.usageNotes ? { label: "Use", value: material.usageNotes } : null,
    material.description ? { label: "About", value: material.description } : null,
  ].filter(Boolean) as { label: string; value: React.ReactNode }[];

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      onTouchStart={() => setShown((v) => !v)}
    >
      <span tabIndex={0} className="cursor-help outline-none focus-visible:text-gold">
        {children}
      </span>
      {shown && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-50 mt-1 w-72 whitespace-normal rounded-md border border-ink-600 bg-ink-850 p-2.5 text-left shadow-2xl"
        >
          <span className="block text-[12px] font-medium text-bright">{material.name}</span>
          <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-mute">
            {labelize(material.type)} · {labelize(material.note)} · impact {material.impact}
          </span>
          <span className="mt-1.5 block space-y-1">
            {rows.map((r) => (
              <span key={r.label} className="flex gap-2 text-[11px] leading-snug">
                <span className="w-12 shrink-0 text-[9px] uppercase tracking-wide text-mute">
                  {r.label}
                </span>
                <span className="min-w-0 flex-1 text-dim">{r.value}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
