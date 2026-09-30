import Link from "next/link";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { WaveChartCompact } from "./WaveChart";
import { Panel } from "./ui";
import { money } from "@/lib/currency";

const MARK = {
  top:   "var(--color-mark-top)",
  heart: "var(--color-mark-heart)",
  base:  "var(--color-mark-base)",
} as const;

const NOTE_TEXT = {
  top:   "var(--color-top)",
  heart: "var(--color-heart)",
  base:  "var(--color-base)",
} as const;

const POSITIONS = ["top", "heart", "base"] as const;

const NOTE_LABEL: Record<string, string> = {
  top:   "Top",
  heart: "Heart",
  base:  "Base",
};

/**
 * The bench's lead card: what the library is made of, and the
 * three things most often started from here.
 *
 * The fragrance pyramid is the defining visual. Top / heart / base are
 * the vocabulary of the craft — they live prominently here, not as a
 * small decorative bar but as the centrepiece of the card.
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
  const owned = ingredients.filter((i) => i.owned);
  const wishlist = ingredients.filter((i) => !i.owned);
  const counts = POSITIONS.map((p) => ({
    position: p,
    count: owned.filter((i) => i.note === p).length,
  }));
  const total = counts.reduce((s, c) => s + c.count, 0);
  const lowStock = owned.filter((i) => i.stockG <= i.reorderG).length;
  const value = owned.reduce((s, i) => s + i.stockG * i.pricePerG, 0);

  const tiles: { label: string; value: number; href: string }[] = [
    { label: "Formulas", value: formulas.length, href: "/formulas" },
    { label: "Accords", value: accords.length, href: "/accords" },
  ];

  const actions = [
    { label: "New material", href: "/ingredients?new=1" },
    { label: "New formula", href: "/formulas?new=1" },
    { label: "New accord", href: "/accords?new=1" },
  ];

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
    "#3b82f6",
    "#22d3ee",
    "#818cf8",
    "#f472b6",
    "#a78bfa",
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
    <Panel>
      <div className="space-y-4 p-4">

        {/* ── Pyramid — the defining visual ───────────────────────── */}
        <div>
          {/* Three note-position segments as proportional columns */}
          <div className="flex gap-1.5 rounded-lg overflow-hidden">
            {POSITIONS.map((p) => {
              const c = counts.find((x) => x.position === p)!.count;
              const pct = total > 0 ? (c / total) * 100 : 33.33;
              return (
                <div
                  key={p}
                  className="flex flex-col rounded-md overflow-hidden transition-[flex] duration-300"
                  style={{ flex: `${pct} 1 0%` }}
                >
                  {/* Colour strip — thick enough to be the visual anchor */}
                  <div
                    className="h-1 w-full rounded-sm"
                    style={{ background: MARK[p] }}
                  />
                  <div className="flex items-baseline justify-between px-2 pt-1.5 pb-1">
                    <span
                      className="text-[10px] font-medium uppercase tracking-wide"
                      style={{ color: NOTE_TEXT[p] }}
                    >
                      {NOTE_LABEL[p]}
                    </span>
                    <span
                      className="num text-sm font-medium leading-none"
                      style={{ color: NOTE_TEXT[p] }}
                    >
                      {c}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Family donut + owned count ───────────────────────────── */}
        {slices.length > 0 && (
          <WaveChartCompact
            slices={slices}
            centreLabel="owned"
            centreValue={String(owned.length)}
            height={112}
            emphasisCount={TOP_N}
          />
        )}

        {/* ── Counts row ───────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2 border-t border-ink-700 pt-3">
          {tiles.map((t) => (
            <Link
              key={t.label}
              href={t.href}
              className="flex flex-col rounded-md border border-ink-700 bg-ink-850 px-3 py-2 transition-colors hover:border-ink-600 hover:bg-ink-800"
            >
              <span className="num text-lg font-medium leading-none text-bright">{t.value}</span>
              <span className="mt-1 text-[11px] font-medium text-mute">{t.label}</span>
            </Link>
          ))}
        </div>

        {/* ── Inventory footer ─────────────────────────────────────── */}
        <div className="flex items-center justify-between border-t border-ink-700 pt-2.5 text-[11px]">
          <Link
            href="/ingredients"
            className="font-medium text-mute hover:text-dim transition-colors"
          >
            {owned.length} materials · {wishlist.length} on wishlist
          </Link>
          <span className="flex items-baseline gap-3">
            {lowStock + wishlist.length > 0 && (
              <Link href="/shopping" className="num text-warn hover:underline">
                {lowStock + wishlist.length} to buy
              </Link>
            )}
            <span className="num text-dim">{money(value)}</span>
          </span>
        </div>

        {/* ── Quick actions ────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-1.5 border-t border-ink-700 pt-3">
          {actions.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="rounded-md border border-ink-700 bg-ink-800 px-3 py-1.5 text-[11px] font-medium text-dim transition-colors hover:border-jade-dim hover:text-jade"
            >
              {a.label}
            </Link>
          ))}
        </div>
      </div>
    </Panel>
  );
}
