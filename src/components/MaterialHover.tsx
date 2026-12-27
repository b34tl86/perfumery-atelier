"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Ingredient } from "@/db/schema";
import { labelize } from "@/lib/format";
import { useCan } from "./bench-prefs";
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
 * Tooltip is portalled to document.body to prevent clipping by parent panels
 * or scrolling containers, and flips above the trigger when near the bottom.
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
  /** Without it the card still answers, but there is no window behind the name. */
  const canOpen = useCan()("materials", "view");
  const [shown, setShown] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!shown || !wrapRef.current) {
      setCoords(null);
      return;
    }

    const updatePosition = () => {
      if (!wrapRef.current) return;
      const rect = wrapRef.current.getBoundingClientRect();
      const tooltipHeight = 240;
      const tooltipWidth = 288; // w-72 = 18rem = 288px

      // Flip up if bottom overflows viewport
      let top = rect.bottom + 6;
      if (rect.bottom + tooltipHeight > window.innerHeight) {
        top = Math.max(10, rect.top - tooltipHeight - 6);
      }

      // Clamp horizontally within viewport
      let left = rect.left;
      if (left + tooltipWidth > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - tooltipWidth - 12);
      }

      setCoords({ top, left });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);

    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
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
        tabIndex={canOpen ? undefined : 0}
        onMouseEnter={() => setShown(true)}
        onMouseLeave={() => setShown(false)}
        onFocus={() => setShown(true)}
        onBlur={() => setShown(false)}
        onTouchStart={() => setShown((v) => !v)}
      >
        {canOpen ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShown(false);
              setModalOpen(true);
            }}
            className="cursor-pointer hover:text-jade focus-visible:text-jade text-left"
            title={`Open ${material.name} details`}
          >
            {children}
          </button>
        ) : children}
      </span>

      {mounted && shown && !modalOpen && coords &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              zIndex: 99999,
            }}
            className="pointer-events-none w-72 whitespace-normal rounded-md border border-ink-600 bg-ink-850 p-2.5 text-left shadow-2xl animate-in fade-in-50 duration-100"
          >
            <span className="block text-[11px] font-medium text-bright">{material.name}</span>
            <span className="mt-0.5 block text-[11px] font-medium text-mute">
              {labelize(material.type)} · {labelize(material.note)} · impact {material.impact}
            </span>
            <span className="mt-1.5 block space-y-1">
              {rows.map((r) => (
                <span key={r.label} className="flex gap-2 text-[11px] leading-snug">
                  <span className="w-12 shrink-0 text-[11px] text-mute">
                    {r.label}
                  </span>
                  <span className="min-w-0 flex-1 text-dim">{r.value}</span>
                </span>
              ))}
            </span>
            {canOpen && (
              <span className="mt-2 block border-t border-ink-700 pt-1.5 text-[11px] text-mute">
                Click to open full details
              </span>
            )}
          </div>,
          document.body,
        )}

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

