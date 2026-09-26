"use client";

import Link from "next/link";
import type { WhereUsed } from "@/db/queries";
import { findSubstitutes } from "@/lib/calc";
import type { Ingredient } from "@/db/schema";
import { grams } from "@/lib/format";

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
  used: WhereUsed | null;
  material: Ingredient;
  library: Ingredient[];
  loading: boolean;
}) {
  const subs = findSubstitutes(material, library, { limit: 4 });

  if (loading) {
    return <p className="px-4 py-3 text-[11px] text-mute">Looking up references…</p>;
  }
  if (!used) {
    return <p className="px-4 py-3 text-[11px] text-mute">References unavailable.</p>;
  }

  const nothing =
    used.formulas.length === 0 && used.accords.length === 0 && used.batches.length === 0;

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[11px]">
        <Count n={used.formulas.length} one="formula" many="formulas" />
        <Count n={used.accords.length} one="accord" many="accords" />
        <Count n={used.batches.length} one="batch" many="batches" />
        <span className="text-[11px] text-mute">
          last used{" "}
          <span className="num text-dim">{used.lastUsed ?? "never"}</span>
        </span>
      </div>

      {nothing && (
        <p className="text-[11px] text-mute">
          Not referenced anywhere yet — safe to edit or remove.
        </p>
      )}

      {used.formulas.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] uppercase tracking-[0.12em] text-mute">Formulas</div>
          <div className="flex flex-wrap gap-1.5">
            {used.formulas.map((f) => (
              <Link
                key={f.id}
                href={`/formulas/${f.id}`}
                className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[10px] text-dim hover:text-bright"
                title={f.direct ? "dosed directly" : `via ${f.via.join(", ")}`}
              >
                {f.name} v{f.version}
                {!f.direct && <span className="ml-1 text-mute">via {f.via.join(", ")}</span>}
              </Link>
            ))}
          </div>
        </div>
      )}

      {used.accords.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] uppercase tracking-[0.12em] text-mute">Accords</div>
          <div className="flex flex-wrap gap-1.5">
            {used.accords.map((a) => (
              <Link
                key={a.id}
                href={`/accords?open=${a.id}`}
                className="rounded border border-gold-dim bg-gold/10 px-1.5 py-0.5 text-[10px] text-gold hover:bg-gold/20"
              >
                {a.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      {used.batches.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] uppercase tracking-[0.12em] text-mute">
            Production history
          </div>
          <ul className="space-y-0.5">
            {used.batches.slice(0, 6).map((b) => (
              <li key={b.id} className="flex items-baseline gap-2 text-[11px]">
                <span className="num text-mute">{b.date}</span>
                <span className="flex-1 truncate text-dim">{b.code}</span>
                <span className="num text-gold">{grams(b.grams)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {subs.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] uppercase tracking-[0.12em] text-mute">
            Possible substitutes
          </div>
          <div className="flex flex-wrap gap-1.5">
            {subs.map((s) => (
              <Link
                key={s.ingredient.id}
                href={`/ingredients?open=${s.ingredient.id}`}
                title={s.why.join(" · ")}
                className={`rounded border border-ink-700 px-1.5 py-0.5 text-[10px] ${
                  s.inStock ? "text-dim hover:text-bright" : "text-mute"
                }`}
              >
                {s.ingredient.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
