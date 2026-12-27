"use client";

import { useState } from "react";
import type { Ingredient } from "@/db/schema";
import { findSubstitutes } from "@/lib/calc";
import { grams } from "@/lib/format";
import { useCan } from "./bench-prefs";
import { MaybeLink } from "./ui";

/**
 * Candidate stand-ins for a material, offered at the moment you discover you
 * are short of it. Deliberately phrased as suggestions to smell, not swaps.
 */
export function Substitutes({
  target,
  library,
  neededG,
  onSwap,
}: {
  target: Ingredient;
  library: Ingredient[];
  neededG?: number;
  /**
   * Given, each candidate offers to take the target's place where it is dosed.
   * Omitted — on a material page, say — the list stays advisory.
   */
  onSwap?: (replacementId: string) => void;
}) {
  const canOpen = useCan()("materials", "view");
  const [open, setOpen] = useState(false);
  const subs = findSubstitutes(target, library, { neededG });

  if (subs.length === 0) return <span className="text-[11px] text-mute">no near match</span>;

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="tap text-[11px] text-jade hover:underline"
      >
        {open ? "hide" : `${subs.length} alternative${subs.length === 1 ? "" : "s"}`}
      </button>
      {open && (
        <ul className="mt-1 space-y-1">
          {subs.map((s) => (
            <li key={s.ingredient.id} className="flex items-baseline gap-2">
              <MaybeLink
                href={canOpen ? `/ingredients?open=${s.ingredient.id}` : undefined}
                className={`text-[11px] ${s.inStock ? "text-bright" : "text-mute"} hover:text-jade`}
              >
                {s.ingredient.name}
              </MaybeLink>
              <span
                className={`num text-[11px] ${s.inStock ? "text-ok" : "text-mute"}`}
                title={s.inStock ? "enough on the shelf" : "not enough in stock either"}
              >
                {grams(s.ingredient.stockG)}
              </span>
              <span className="truncate text-[11px] text-mute">{s.why.join(" · ")}</span>
              {onSwap && (
                <button
                  type="button"
                  onClick={() => onSwap(s.ingredient.id)}
                  title={`Dose ${s.ingredient.name} in place of ${target.name}`}
                  className="ml-auto shrink-0 rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[11px] text-dim transition-colors hover:border-jade-dim hover:text-jade"
                >
                  swap
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
