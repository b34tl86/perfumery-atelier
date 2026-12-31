"use client";

import { useState } from "react";
import type { Evaluation } from "@/db/schema";
import { labelize } from "@/lib/format";
import { useCan } from "./bench-prefs";
import { usePaged } from "./paging";
import { Empty, IdTag, MaybeLink, SearchInput, SortField, ToolField } from "./ui";

type Row = Pick<Evaluation, "id" | "formulaId" | "date" | "timepoint" | "substrate" | "rating" | "impression" | "action"> & {
  /** Null once the formula is deleted. */
  formula: string | null;
};

/** Every assessment as a card, newest first until sorted otherwise. */
export function EvaluationsList({ rows }: { rows: Row[] }) {
  const can = useCan();
  const canOpen = can("formulas", "view");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"date" | "rating" | "timepoint" | "formula">("date");
  const [desc, setDesc] = useState(true);
  const needle = q.trim().toLowerCase();
  const shown = rows
    .filter((e) => `${e.formula ?? "deleted"} ${e.substrate} ${e.impression} ${e.action ?? ""}`.toLowerCase().includes(needle))
    .sort((a, b) => {
      const by = {
        date: a.date.localeCompare(b.date), rating: a.rating - b.rating, timepoint: a.timepoint - b.timepoint,
        formula: (a.formula ?? "").localeCompare(b.formula ?? ""),
      }[sort];
      return desc ? -by : by;
    });
  const { paged, pager, setPage, grid } = usePaged("evaluations", shown, { cards: true });
  return (
    <section className="ov-card m-section min-w-0" aria-label="Evaluations">
      <div className="m-toolbar">
        <ToolField label="Search" className="min-w-[180px] flex-1">
          <SearchInput showIcon={false} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} onClear={() => setQ("")} placeholder="Search formula, substrate or note…" />
        </ToolField>
        <SortField options={{ date: "Date", rating: "Rating", timepoint: "Hours on skin or blotter", formula: "Formula" }} sort={sort} desc={desc} onSort={setSort} onFlip={() => setDesc(!desc)} />
      </div>
      {shown.length === 0 && (
        <Empty>{rows.length ? "No matching evaluations." : `No assessments yet.${canOpen && can("evaluations", "edit") ? " Log them from a formula's page as it develops on the blotter." : ""}`}</Empty>
      )}
      <div ref={grid} data-arriving="" className="m-cards">
        {paged.map((e) => (
          <article key={e.id} className="m-lot m-bevel-raised min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[18px] font-medium tracking-[-0.01em]">
                {e.formula ? <MaybeLink href={canOpen ? `/formulas/${e.formulaId}` : undefined} className="text-bright hover:text-jade">{e.formula}</MaybeLink> : <span className="text-danger">· deleted ·</span>}
              </h2>
              <IdTag>{labelize(e.substrate)} +{e.timepoint}h</IdTag>
            </div>
            {e.impression && <p className="text-[14px] leading-normal text-dim">{e.impression}</p>}
            <div>
              <div className="num mb-1 flex justify-between text-[11.5px]"><span className="text-dim">Rating</span><span className="text-bright">{e.rating} / 10</span></div>
              <div className="m-bar h-1.5 overflow-hidden rounded-full bg-ink-800">
                <div className={`h-full rounded-full ${e.rating >= 8 ? "m-glow-pip" : "bg-dim"}`} style={{ width: `${e.rating * 10}%` }} />
              </div>
            </div>
            {e.action && <p className="text-[13px] text-bright">To do: {e.action}</p>}
            <span className="num mt-auto text-[11px] text-mute">{e.date}</span>
          </article>
        ))}
      </div>
      {pager}
    </section>
  );
}
