"use client";

import Link from "next/link";
import { useState } from "react";
import type { Ingredient } from "@/db/schema";
import { findSubstitutes } from "@/lib/calc";
import { grams } from "@/lib/format";

/**
 * Candidate stand-ins for a material, offered at the moment you discover you
 * are short of it. Deliberately phrased as suggestions to smell, not swaps.
 */
export function Substitutes({
  target,
  library,
  neededG,
}: {
  target: Ingredient;
  library: Ingredient[];
  neededG?: number;
}) {
  const [open, setOpen] = useState(false);
  const subs = findSubstitutes(target, library, { neededG });

  if (subs.length === 0) return <span className="text-[10px] text-mute">no near match</span>;

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="text-[10px] text-gold hover:underline"
      >
        {open ? "hide" : `${subs.length} alternative${subs.length === 1 ? "" : "s"}`}
      </button>
      {open && (
        <ul className="mt-1 space-y-1">
          {subs.map((s) => (
            <li key={s.ingredient.id} className="flex items-baseline gap-2">
              <Link
                href={`/ingredients?open=${s.ingredient.id}`}
                className={`text-[11px] ${s.inStock ? "text-bright" : "text-mute"} hover:text-gold`}
              >
                {s.ingredient.name}
              </Link>
              <span
                className={`num text-[10px] ${s.inStock ? "text-ok" : "text-mute"}`}
                title={s.inStock ? "enough on the shelf" : "not enough in stock either"}
              >
                {grams(s.ingredient.stockG)}
              </span>
              <span className="truncate text-[10px] text-mute">{s.why.join(" · ")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
