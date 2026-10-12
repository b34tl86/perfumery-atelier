"use client";

import { useEffect, useRef, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { labelize } from "@/lib/format";
import { MaterialModal } from "./MaterialModal";

/**
 * What a material is, without leaving the sheet.
 *
 * At the bench the question behind a name is almost always the same one —
 * what is this, what does it smell of, how is it used — and answering it
 * currently costs a trip to the library and the loss of your place in the
 * formula. This answers it in place, on hover, focus or tap.
 *
 * Clicking the name opens the full material modal as a popup so the user
 * stays on the current page. The hover card still appears for a quick glance.
 *
 * The tooltip flips above the name when it would overflow the viewport bottom.
 */
export function MaterialHover({
  material,
  library,
  children,
}: {
  material: Ingredient;
  /** Full library needed by MaterialModal for "where used" and substitutes. */
  library?: Ingredient[];
  children: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  /** Whether the tooltip should appear above instead of below. */
  const [flipUp, setFlipUp] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!shown || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    // Flip when less than 250px remain below the trigger
    setFlipUp(rect.bottom + 250 > window.innerHeight);
  }, [shown]);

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
    <>
      <span
        ref={wrapRef}
        className="relative inline-flex"
        onMouseEnter={() => setShown(true)}
        onMouseLeave={() => setShown(false)}
        onFocus={() => setShown(true)}
        onBlur={() => setShown(false)}
        onTouchStart={() => setShown((v) => !v)}
      >
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setShown(false);
            setModalOpen(true);
          }}
          className="cursor-pointer outline-none hover:text-jade focus-visible:text-jade text-left"
          title={`Open ${material.name} details`}
        >
          {children}
        </button>
        {shown && !modalOpen && (
          <span
            role="tooltip"
            className={`pointer-events-none absolute left-0 z-50 w-72 whitespace-normal rounded-md border border-ink-600 bg-ink-850 p-2.5 text-left shadow-2xl ${
              flipUp ? "bottom-full mb-1" : "top-full mt-1"
            }`}
          >
            <span className="block text-[12px] font-medium text-bright">{material.name}</span>
            <span className="mt-0.5 block text-[11px] font-medium text-mute">
              {labelize(material.type)} · {labelize(material.note)} · impact {material.impact}
            </span>
            <span className="mt-1.5 block space-y-1">
              {rows.map((r) => (
                <span key={r.label} className="flex gap-2 text-[11px] leading-snug">
                  <span className="w-12 shrink-0 text-[11px] uppercase tracking-wide text-mute">
                    {r.label}
                  </span>
                  <span className="min-w-0 flex-1 text-dim">{r.value}</span>
                </span>
              ))}
            </span>
            <span className="mt-2 block border-t border-ink-700 pt-1.5 text-[11px] text-mute">
              Click to open full details
            </span>
          </span>
        )}
      </span>

      {modalOpen && (
        <MaterialModal
          material={material}
          library={library ?? []}
          open={true}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

