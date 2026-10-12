import Link from "next/link";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { benchCounts } from "@/lib/benchCounts";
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
 * The bench's lead card: where the library stands, in figures, and the three
 * things most often started from here.
 *
 * Every figure comes from lib/benchCounts, the same place the sidebar reads,
 * so a number here never disagrees with the one beside the navigation.
 */
export function BenchHero({
  ingredients,
  accords,
  formulas,
  lowStockFloorG = 0,
}: {
  /** From Settings: the level for materials that have none of their own. */
  lowStockFloorG?: number;
  ingredients: Ingredient[];
  accords: Accord[];
  formulas: FormulaSummary[];
}) {
  const c = benchCounts(ingredients, accords, formulas, lowStockFloorG);
  const noteTotal = c.notes.top + c.notes.heart + c.notes.base;

  const tiles: { label: string; value: number; href: string; warn?: boolean }[] = [
    { label: "Owned", value: c.owned, href: "/ingredients?own=owned" },
    { label: "On hand", value: c.onHand, href: "/ingredients" },
    { label: "Wishlist", value: c.wishlist, href: "/ingredients?own=wishlist" },
    { label: "To buy", value: c.toBuy, href: "/shopping", warn: c.toBuy > 0 },
    { label: "Formulas", value: c.formulas, href: "/formulas" },
    { label: "Accords", value: c.accords, href: "/accords" },
  ];

  const actions = [
    { label: "New material", href: "/ingredients?new=1" },
    { label: "New formula", href: "/formulas?new=1" },
    { label: "New accord", href: "/accords?new=1" },
  ];

  return (
    <Panel>
      <div className="space-y-4 p-4">
        {/* ── The figures ──────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <Link
              key={t.label}
              href={t.href}
              className="flex flex-col rounded-md border border-ink-700 bg-ink-850 px-3 py-2.5 transition-colors hover:border-ink-600 hover:bg-ink-800"
            >
              <span className={`num text-xl font-medium leading-none ${t.warn ? "text-warn" : "text-bright"}`}>
                {t.value}
              </span>
              <span className="mt-1.5 text-[11px] font-medium text-dim">{t.label}</span>
            </Link>
          ))}
        </div>

        {/* ── Owned materials by note position ─────────────────────── */}
        <div className="border-t border-ink-700 pt-3">
          <p className="mb-2 text-[11px] font-medium text-dim">Owned materials by note</p>
          <div className="flex gap-1.5">
            {POSITIONS.map((p) => {
              const n = c.notes[p];
              const pct = noteTotal > 0 ? (n / noteTotal) * 100 : 33.33;
              return (
                <div key={p} className="flex min-w-0 flex-col" style={{ flex: `${pct} 1 0%` }}>
                  <div className="h-1.5 w-full rounded-sm" style={{ background: MARK[p] }} />
                  <div className="flex items-baseline justify-between gap-1 pt-1.5">
                    <span className="text-[11px] font-medium" style={{ color: NOTE_TEXT[p] }}>
                      {NOTE_LABEL[p]}
                    </span>
                    <span className="num text-sm font-medium leading-none" style={{ color: NOTE_TEXT[p] }}>
                      {n}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── What the shelf is worth ──────────────────────────────── */}
        <div className="flex items-baseline justify-between border-t border-ink-700 pt-3 text-[12px]">
          <span className="text-dim">Value of stock on hand</span>
          <span className="num text-bright">{money(c.stockValue)}</span>
        </div>

        {/* ── Quick actions ────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-1.5 border-t border-ink-700 pt-3">
          {actions.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="rounded-md border border-ink-700 bg-ink-800 px-3 py-1.5 text-[12px] font-medium text-dim transition-colors hover:border-jade-dim hover:text-jade"
            >
              {a.label}
            </Link>
          ))}
        </div>
      </div>
    </Panel>
  );
}
