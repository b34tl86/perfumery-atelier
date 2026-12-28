"use client";

import type { ReactNode } from "react";
import { labelize } from "@/lib/format";
import { familyNames } from "@/lib/materialLists";
import { useCan } from "./bench-prefs";
import { SearchInput, NumberInput } from "./ui";

/**
 * The toolbar above a formula or accord sheet. Both sheets used to build
 * their own, and the two had drifted into different paddings, widths and
 * alignments; this is the one both use now. It only lays the controls out:
 * every change is handed back to the sheet, which does exactly what it did.
 *
 * Two rows: find and order the lines, then how the batch is made. On a phone
 * the first may wrap; the batch controls stay together.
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
  onBatchSize: (grams: number) => void;
  /** What only one sheet has, such as a formula's concentration. */
  extra?: ReactNode;
}) {
  const canEdit = useCan()(`${noun}s`, "edit");
  const segment = (on: boolean) =>
    `rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition-all ${
      on ? "m-bevel-raised text-bright" : "border border-transparent text-mute hover:text-bright"
    }`;

  return (
    <div className="m-toolbar mx-[18px] [--menu-side:18px] mb-2 mt-1 flex flex-wrap items-center text-xs">
      {/* Find and order the lines. */}
      <SearchInput
        id={`${noun}-search`}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        onClear={() => onSearch("")}
        placeholder="Filter materials..."
        showIcon={false}
        containerClassName="min-w-[7rem] flex-1 basis-28"
      />
      <select value={filter} onChange={(e) => onFilter(e.target.value)} className="shrink-0" aria-label={`Filter the ${noun}`}>
        <option value="">No filter</option>
        <optgroup label="Pyramid">
          <option value="note:top">Top Note</option>
          <option value="note:heart">Heart Note</option>
          <option value="note:base">Base Note</option>
        </optgroup>
        <optgroup label="Family">
          {familyNames().map((f) => (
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
      <select value={sort} onChange={(e) => onSort(e.target.value)} disabled={sortDisabled} className="shrink-0" aria-label={`Sort the ${noun}`}>
        <option value="">Sort by…</option>
        <option value="mass">Mixing order</option>
        <option value="alpha">Alphabetical</option>
        <option value="family">Odor family</option>
        <option value="tenacity">Tenacity</option>
        <option value="cost">Cost contribution</option>
      </select>
      {canEdit && (
        <select value={norm} onChange={(e) => onNorm(e.target.value)} disabled={normDisabled} className="shrink-0" aria-label="Normalise the parts">
          <option value="">Normalise…</option>
          <option value="1000">to 1000 parts</option>
          <option value="100">to 100%</option>
          <option value="anchor">around a material…</option>
        </select>
      )}

      {/* How the batch is made: kept together, so a wrap never splits it. */}
      <div className="flex basis-full flex-wrap items-center gap-x-2.5 gap-y-2">
        {canEdit && (
          <div className="m-well flex items-center rounded-[11px] p-0.5" role="group" aria-label="When a dilution changes, keep">
            <button
              type="button"
              aria-pressed={holdNeat}
              onClick={() => onHoldNeat(true)}
              className={segment(holdNeat)}
              title="Keep the neat amount: changing a line's dilution adjusts its parts, so the material in the batch stays the same."
            >
              <span>Neat</span>
            </button>
            <button
              type="button"
              aria-pressed={!holdNeat}
              onClick={() => onHoldNeat(false)}
              className={segment(!holdNeat)}
              title="Keep the line weight: changing a line's dilution leaves its parts alone, so the line weighs the same but carries more or less material."
            >
              <span>Weigh</span>
            </button>
          </div>
        )}
        <label className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-mute">Batch</span>
          {/* One field: type any amount, or pick a usual size from its list. */}
          {canEdit ? (
            <>
              <NumberInput
                step="0.1"
                min="0"
                list={`${noun}-batch-sizes`}
                value={batchSize}
                onChange={(e) => onBatchSize(Number(e.target.value))}
                aria-label="Batch size in grams"
                className="num w-[4.5rem] text-right text-xs"
              />
              <datalist id={`${noun}-batch-sizes`}>
                {batchPresets.map((size) => (
                  <option key={size} value={size} />
                ))}
              </datalist>
            </>
          ) : (
            <select value={batchSize} onChange={(e) => onBatchSize(Number(e.target.value))} aria-label="Batch size in grams">
              {[...new Set([...batchPresets, batchSize])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          )}
          <span className="text-[11px] text-mute">g</span>
        </label>
        {extra}
      </div>
    </div>
  );
}
