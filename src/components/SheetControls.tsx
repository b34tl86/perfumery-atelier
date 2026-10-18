"use client";

import type { ReactNode } from "react";
import { FAMILIES, labelize } from "@/lib/format";
import { SearchInput } from "./ui";

/**
 * The toolbar above a formula or accord sheet. Both sheets used to build
 * their own, and the two had drifted into different paddings, widths and
 * alignments; this is the one both use now. It only lays the controls out:
 * every change is handed back to the sheet, which does exactly what it did.
 *
 * Two rows, both reading left to right. The first finds and orders lines;
 * the second sets how the batch is made.
 */
export function SheetControls({
  noun,
  search,
  onSearch,
  filter,
  onFilter,
  sort,
  onSort,
  sortDisabled,
  norm,
  onNorm,
  normDisabled,
  holdNeat,
  onHoldNeat,
  batchSize,
  batchPresets,
  customBatch,
  onBatchPreset,
  onCustomBatch,
  onBatchSize,
  extra,
}: {
  noun: "formula" | "accord";
  search: string;
  onSearch: (value: string) => void;
  filter: string;
  onFilter: (value: string) => void;
  sort: string;
  onSort: (value: string) => void;
  sortDisabled: boolean;
  norm: string;
  onNorm: (value: string) => void;
  normDisabled: boolean;
  holdNeat: boolean;
  onHoldNeat: (value: boolean) => void;
  batchSize: number;
  batchPresets: number[];
  /** The batch is typed in rather than picked. */
  customBatch: boolean;
  onBatchPreset: (grams: number) => void;
  onCustomBatch: () => void;
  onBatchSize: (grams: number) => void;
  /** What only one sheet has, such as a formula's concentration. */
  extra?: ReactNode;
}) {
  const select = "w-32 rounded border border-ink-700 bg-ink-900 px-2 py-1 text-xs outline-none focus:border-jade";
  const segment = (on: boolean) =>
    `flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
      on ? "border border-jade/40 bg-jade-muted text-jade" : "border border-transparent text-mute hover:text-bright"
    }`;
  const lock = (on: boolean) => (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={on ? "text-jade" : "text-mute"} aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );

  return (
    <div className="space-y-2 border-b border-ink-800 bg-ink-850/50 px-3 py-2.5 sm:px-4">
      {/* Find and order the lines. */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <SearchInput
          id={`${noun}-search`}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onClear={() => onSearch("")}
          placeholder="Filter materials..."
          containerClassName="min-w-[10rem] flex-1 sm:max-w-xs"
        />
        <select value={filter} onChange={(e) => onFilter(e.target.value)} className={select} aria-label={`Filter the ${noun}`}>
          <option value="">No filter</option>
          <optgroup label="Pyramid">
            <option value="note:top">Top Note</option>
            <option value="note:heart">Heart Note</option>
            <option value="note:base">Base Note</option>
          </optgroup>
          <optgroup label="Family">
            {FAMILIES.map((f) => (
              <option key={`family:${f}`} value={`family:${f}`}>
                {labelize(f)} Family
              </option>
            ))}
          </optgroup>
          <optgroup label="Stock">
            <option value="stock:in">In stock</option>
            <option value="stock:missing">Missing / To buy</option>
          </optgroup>
        </select>
        <select value={sort} onChange={(e) => onSort(e.target.value)} disabled={sortDisabled} className={select} aria-label={`Sort the ${noun}`}>
          <option value="">Sort by…</option>
          <option value="mass">Mixing order</option>
          <option value="alpha">Alphabetical</option>
          <option value="family">Odor family</option>
          <option value="tenacity">Tenacity</option>
          <option value="cost">Cost contribution</option>
        </select>
        <select value={norm} onChange={(e) => onNorm(e.target.value)} disabled={normDisabled} className={select} aria-label="Normalise the parts">
          <option value="">Normalise…</option>
          <option value="1000">to 1000 parts</option>
          <option value="100">to 100%</option>
          <option value="anchor">around a material…</option>
        </select>
      </div>

      {/* How the batch is made. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-mute">Keep</span>
          <div className="flex items-center rounded border border-ink-700 bg-ink-900/90 p-0.5" role="group" aria-label="When a dilution changes, keep">
            <button
              type="button"
              aria-pressed={holdNeat}
              onClick={() => onHoldNeat(true)}
              className={segment(holdNeat)}
              title="Keep the neat amount: changing a line's dilution adjusts its parts, so the material in the batch stays the same."
            >
              {lock(holdNeat)}
              <span>Neat</span>
            </button>
            <button
              type="button"
              aria-pressed={!holdNeat}
              onClick={() => onHoldNeat(false)}
              className={segment(!holdNeat)}
              title="Keep the line weight: changing a line's dilution leaves its parts alone, so the line weighs the same but carries more or less material."
            >
              {lock(!holdNeat)}
              <span>Weigh</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-mute">Batch</span>
          <select
            value={customBatch ? "custom" : batchSize}
            onChange={(e) => (e.target.value === "custom" ? onCustomBatch() : onBatchPreset(Number(e.target.value)))}
            aria-label="Batch size"
            className="w-24 text-xs"
          >
            {batchPresets.map((size) => (
              <option key={size} value={size}>
                {size} g
              </option>
            ))}
            {!batchPresets.includes(batchSize) && !customBatch && <option value={batchSize}>{batchSize} g</option>}
            <option value="custom">Custom…</option>
          </select>
          {customBatch && (
            <span className="flex items-center gap-1">
              <input
                type="number"
                step="0.1"
                min="0"
                value={batchSize}
                onChange={(e) => onBatchSize(Number(e.target.value))}
                aria-label="Batch size in grams"
                autoFocus
                className="num w-20 text-right text-xs"
              />
              <span className="text-[11px] text-mute">g</span>
            </span>
          )}
        </div>

        {extra}
      </div>
    </div>
  );
}
