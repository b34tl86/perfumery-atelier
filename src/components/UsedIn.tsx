"use client";

import { MaybeLink } from "./ui";
import { findSubstitutes } from "@/lib/calc";
import type { Ingredient } from "@/db/schema";
import { grams } from "@/lib/format";
import type { VisibleUse } from "@/lib/permissions";
import { useCan } from "./bench-prefs";

function Count({ n, one, many }: { n: number; one: string; many: string }) {
  return (
    <span className="num text-dim">
      {n} <span className="text-mute">{n === 1 ? one : many}</span>
    </span>
  );
}

/**
 * Everywhere a material appears. Formula and accord membership come from a
 * containment query; batch history comes from what each batch actually drew,
 * so it stays true even after a formula is edited.
 */
export function UsedIn({
  used,
  material,
  library,
  loading,
}: {
  used: VisibleUse | null;
  material: Ingredient;
  library: Ingredient[];
  loading: boolean;
}) {
  const can = useCan();
  const subs = findSubstitutes(material, library, { limit: 4 });

  if (loading) {
    return <p className="px-4 py-3 text-[11px] text-mute">Looking up references…</p>;
  }
  if (!used) {
    return <p className="px-4 py-3 text-[11px] text-mute">References unavailable.</p>;
  }

  // What this person may not see is counted, not named.
  const formulas = used.formulas.length + used.hidden.formulas;
  const accords = used.accords.length + used.hidden.accords;
  const batches = used.batches.length + used.hidden.batches;
  const nothing = formulas + accords + batches === 0;

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[11px]">
        <Count n={formulas} one="formula" many="formulas" />
        <Count n={accords} one="accord" many="accords" />
        <Count n={batches} one="batch" many="batches" />
        {used.hidden.batches === 0 && (
          <span className="text-[11px] text-mute">
            last used{" "}
            <span className="num text-dim">{used.lastUsed ?? "never"}</span>
          </span>
        )}
      </div>

      {nothing && (
        <p className="text-[11px] text-mute">
          Not referenced anywhere yet — safe to edit or remove.
        </p>
      )}

      {used.formulas.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-mute">Formulas</div>
          <div className="flex flex-wrap gap-1.5">
            {used.formulas.map((f) => (
              <MaybeLink
                key={f.id}
                href={can("formulas", "view") ? `/formulas/${f.id}` : undefined}
                className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[11px] text-dim hover:text-bright"
                title={f.direct ? "dosed directly" : `via ${f.via.join(", ")}`}
              >
                {f.name} v{f.version}
                {!f.direct && <span className="ml-1 text-mute">via {f.via.join(", ")}</span>}
              </MaybeLink>
            ))}
          </div>
        </div>
      )}

      {used.accords.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-mute">Accords</div>
          <div className="flex flex-wrap gap-1.5">
            {used.accords.map((a) => (
              <MaybeLink
                key={a.id}
                href={can("accords", "view") ? `/accords?open=${a.id}` : undefined}
                className="rounded border border-jade-dim bg-jade-muted px-1.5 py-0.5 text-[11px] text-jade hover:bg-jade-muted"
              >
                {a.name}
              </MaybeLink>
            ))}
          </div>
        </div>
      )}

      {used.batches.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-mute">
            Production history
          </div>
          <ul className="space-y-0.5">
            {used.batches.slice(0, 6).map((b) => (
              <li key={b.id} className="flex items-baseline gap-2 text-[11px]">
                <span className="num text-mute">{b.date}</span>
                <span className="flex-1 truncate text-dim">{b.code}</span>
                <span className="num text-jade">{grams(b.grams)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {subs.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-mute">
            Possible substitutes
          </div>
          <div className="flex flex-wrap gap-1.5">
            {subs.map((s) => (
              <MaybeLink
                key={s.ingredient.id}
                href={can("materials", "view") ? `/ingredients?open=${s.ingredient.id}` : undefined}
                title={s.why.join(" · ")}
                className={`rounded border border-ink-700 px-1.5 py-0.5 text-[11px] ${
                  s.inStock ? "text-dim hover:text-bright" : "text-mute"
                }`}
              >
                {s.ingredient.name}
              </MaybeLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
