import Link from "next/link";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { WaveChartCompact } from "./WaveChart";
import { Panel } from "./ui";
import { money } from "@/lib/currency";

const MARK = {
  top: "var(--color-mark-top)",
  heart: "var(--color-mark-heart)",
  base: "var(--color-mark-base)",
} as const;

const POSITIONS = ["top", "heart", "base"] as const;

/**
 * The bench's lead card: what the library is made of, what is in it, and the
 * three things most often started from here.
 */
export function BenchHero({
  ingredients,
  accords,
  formulas,
}: {
  ingredients: Ingredient[];
  accords: Accord[];
  formulas: Formula[];
}) {
  // The palette is what you actually have; a wishlist material is not part of it.
  const owned = ingredients.filter((i) => i.owned);
  const wishlist = ingredients.filter((i) => !i.owned);
  const counts = POSITIONS.map((p) => ({
    position: p,
    count: owned.filter((i) => i.note === p).length,
  }));
  const total = counts.reduce((s, c) => s + c.count, 0);
  const lowStock = owned.filter((i) => i.stockG <= i.reorderG).length;
  const value = owned.reduce((s, i) => s + i.stockG * i.pricePerG, 0);

  const tiles: { label: string; value: number; href: string; tone?: "warn" }[] = [
    { label: "Owned", value: owned.length, href: "/ingredients?own=owned" },
    { label: "Wishlist", value: wishlist.length, href: "/ingredients?own=wishlist" },
    { label: "Formula", value: formulas.length, href: "/formulas" },
    { label: "Accord", value: accords.length, href: "/accords" },
  ];

  const actions = [
    { label: "New material", href: "/ingredients?new=1" },
    { label: "New formula", href: "/formulas?new=1" },
    { label: "New accord", href: "/accords?new=1" },
  ];

  return (
    <Panel title="Material / fragrance bench">
      <div className="space-y-3 p-3">
        {(() => {
          // Count materials by family, rank by count, emphasise top 5
          const familyCounts = new Map<string, number>();
          for (const i of owned) {
            familyCounts.set(i.family, (familyCounts.get(i.family) ?? 0) + 1);
          }
          const ranked = [...familyCounts.entries()]
            .map(([family, count]) => ({ family, count }))
            .sort((a, b) => b.count - a.count);

          const TOP_N = 5;
          const head = ranked.slice(0, TOP_N);
          const tail = ranked.slice(TOP_N);
          const tailCount = tail.reduce((s, f) => s + f.count, 0);

          const FAMILY_COLOURS = [
            "#3b82f6", // blue
            "#22d3ee", // cyan
            "#818cf8", // indigo
            "#f472b6", // pink
            "#a78bfa", // violet
          ];

          const slices = [
            ...head.map((f, i) => ({
              key: f.family,
              label: f.family[0].toUpperCase() + f.family.slice(1),
              value: f.count,
              color: FAMILY_COLOURS[i],
            })),
            ...(tailCount > 0
              ? [{ key: "_other", label: `${tail.length} more`, value: tailCount, color: "var(--color-ink-600)" }]
              : []),
          ];

          return (
            <WaveChartCompact
              slices={slices}
              centreLabel="materials"
              centreValue={String(owned.length)}
              height={120}
              emphasisCount={TOP_N}
            />
          );
        })()}

        {/* The same split as a bar, which reads proportion better than arcs. */}
        <div>
          <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full">
            {POSITIONS.map((p) => {
              const c = counts.find((x) => x.position === p)!.count;
              if (c === 0) return null;
              return (
                <div
                  key={p}
                  style={{ width: `${(c / Math.max(total, 1)) * 100}%`, background: MARK[p] }}
                  title={`${p} ${c}`}
                />
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[9px] uppercase tracking-[0.1em] text-mute">
            {POSITIONS.map((p) => (
              <span key={p}>
                {p} <span className="num text-dim">{counts.find((x) => x.position === p)!.count}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 border-t border-ink-700 pt-3">
          {tiles.map((t) => (
            <Link
              key={t.label}
              href={t.href}
              className="rounded border border-ink-700 bg-ink-850 px-1 py-1.5 text-center transition-colors hover:border-ink-600"
            >
              <div
                className={`num text-base leading-none ${t.tone === "warn" ? "text-warn" : "text-bright"}`}
              >
                {t.value}
              </div>
              <div className="mt-0.5 text-[9px] uppercase tracking-[0.08em] text-mute">
                {t.label}
              </div>
            </Link>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-ink-700 pt-2 text-[10px]">
          <span className="uppercase tracking-[0.1em] text-mute">Inventory value</span>
          <span className="flex items-baseline gap-3">
            {lowStock + wishlist.length > 0 && (
              <Link href="/shopping" className="num text-warn hover:underline">
                {lowStock + wishlist.length} to buy
              </Link>
            )}
            <span className="num text-dim">{money(value)}</span>
          </span>
        </div>

        <div>
          <div className="mb-1.5 text-[9px] uppercase tracking-[0.12em] text-mute">
            Quick actions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {actions.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="rounded-full border border-ink-600 bg-ink-800 px-3 py-1 text-[11px] text-dim transition-colors hover:border-gold-dim hover:text-gold"
              >
                {a.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}
