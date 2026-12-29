"use client";

import { Children, useState, type ReactNode } from "react";
import { START_ROWS, useTableRows, type TablePage } from "./show-count";
import { Button } from "./ui";

/** A long list in pages, as many rows on each as Settings says. `first` says which page it opens on, given the size. */
export function usePaged<T>(table: TablePage, rows: T[], first?: (size: number) => number) {
  const size = useTableRows(table, START_ROWS);
  const [picked, setPage] = useState<number | null>(null);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  // The list can get shorter while a later page is open.
  const page = Math.min(picked ?? first?.(size) ?? 1, pages);
  const from = (page - 1) * size;
  return {
    size,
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
