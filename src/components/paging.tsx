"use client";

import { Children, useCallback, useState, type ReactNode } from "react";
import { settle } from "@/lib/motion";
import { copyLayout, useFromLayout } from "./saved-layout";
import { START_ROWS, useTableRows, type TablePage } from "./show-count";
import { Button } from "./ui";

/**
 * How many items a page holds. As cards the number is rounded up to whole rows,
 * so only the last page can end with a gap. Put `grid` on the `.m-cards` element:
 * it counts the cards in one row as the width changes, and remembers it so the
 * next load starts with the right number.
 */
export function usePageSize(table: TablePage, start: number, cards: boolean) {
  const rows = useTableRows(table, start);
  const key = `atelier:${table}-columns-count`;
  const [columns, setColumns] = useState(Number(useFromLayout(key)) || 1);
  const grid = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const count = () => {
      const n = getComputedStyle(el).gridTemplateColumns.split(" ").length;
      setColumns(n);
      try {
        if (localStorage.getItem(key) === String(n)) return;
        localStorage.setItem(key, String(n));
        copyLayout();
      } catch {
        /* Storage is blocked: counted again on the next load. */
      }
    };
    count();
    const watch = new ResizeObserver(count);
    watch.observe(el);
    const stop = settle(el);
    return () => {
      watch.disconnect();
      stop?.();
    };
  }, [key]);
  return { size: cards ? wholeRows(rows, columns) : rows, grid: cards ? grid : undefined };
}

export const wholeRows = (rows: number, columns: number) => (Number.isInteger(columns) && columns > 0 && columns < 100 ? Math.ceil(rows / columns) * columns : rows);

/** A long list in pages, as many on each as Settings says. `first` says which page it opens on, given the size. */
export function usePaged<T>(table: TablePage, rows: T[], { cards = false, first }: { cards?: boolean; first?: (size: number) => number } = {}) {
  const { size, grid } = usePageSize(table, START_ROWS, cards);
  const [picked, setPage] = useState<number | null>(null);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  // The list can get shorter while a later page is open.
  const page = Math.min(picked ?? first?.(size) ?? 1, pages);
  const from = (page - 1) * size;
  return {
    size,
    grid,
    setPage,
    paged: rows.slice(from, from + size),
    pager: pages > 1 && (
      <nav aria-label="Pages" className="flex items-center justify-between border-t border-ink-700 px-3 py-2 text-xs">
        <div className="text-mute">Showing {from + 1} to {Math.min(from + size, rows.length)} of {rows.length}</div>
        <div className="flex gap-1">
          <Button onClick={() => setPage(page - 1)} disabled={page === 1}>Prev</Button>
          <div aria-live="polite" className="px-2 py-1.5 text-bright">Page {page} of {pages}</div>
          <Button onClick={() => setPage(page + 1)} disabled={page === pages}>Next</Button>
        </div>
      </nav>
    ),
  };
}

/** The same for a list drawn on the server. */
export function PagedList({ table, className, children }: { table: TablePage; className?: string; children: ReactNode }) {
  const { paged, pager } = usePaged(table, Children.toArray(children));
  return <><ul className={className}>{paged}</ul>{pager}</>;
}
