"use client";

import { useState, type ReactNode } from "react";
import { sortRows, type SortValue } from "@/lib/sortRows";
import { Icon, type IconName } from "./icons";
import { usePaged } from "./paging";
import type { TablePage } from "./show-count";
import { SortTh } from "./ui";

/*
 * What every list in Atelier has: headings that sort, pages, and a first
 * column with a picture, a name and a small line under it. A new table starts
 * from these two. See "Tables" in DESIGN.md.
 */

type HeadOptions = { align?: "left" | "right"; className?: string };

/** The rows of one page, sorted, with `th` for a heading that sorts and `pager` to go under the table. */
export function useListTable<T, K extends string>(page: TablePage, all: readonly T[], by: Record<K, (row: T) => SortValue>, start: NoInfer<K>, startDesc = false) {
  const [sort, setSort] = useState<K>(start);
  const [desc, setDesc] = useState(startDesc);
  const { paged, pager, setPage } = usePaged(page, sortRows(all, by[sort], desc));
  const onSort = (k: K) => {
    setDesc(k === sort && !desc);
    setSort(k);
    setPage(1);
  };
  // A phone has no room for the arrows of the headings that are not in use.
  const th = (k: K, label: ReactNode, { align, className = "" }: HeadOptions = {}) => <SortTh k={k} sort={sort} desc={desc} onSort={onSort} align={align} className={`${className} max-sm:[&:not([aria-sort])_button>span]:hidden`}>{label}</SortTh>;
  return { rows: paged, th, pager, setPage };
}

/** The first cell's content. `icon` is one from the menu, or a person's initials. */
export function NameCell({ icon, initials, name, sub }: { icon?: IconName; initials?: string; name: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      {(icon || initials) && <span aria-hidden className="m-bevel-raised grid max-sm:hidden h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-[11.5px] font-medium text-dim">{icon ? <Icon name={icon} /> : initials}</span>}
      <div className="min-w-0 max-sm:max-w-[112px]">
        <div className="truncate text-[14.5px] font-medium leading-[1.3] text-bright max-sm:whitespace-normal">{name}</div>
        {sub && <div className="num truncate text-[11.5px] leading-[1.3] text-mute max-sm:whitespace-normal">{sub}</div>}
      </div>
    </div>
  );
}
/** A formula's or an oil's picture, by what the perfume is. */
export const perfumeIcon = (kind: "formula" | "oil"): IconName => (kind === "oil" ? "oils" : "formulas");
