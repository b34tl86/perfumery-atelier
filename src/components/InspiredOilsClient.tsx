"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { saveInspiredOil, saveOilInternalName, bulkDelete, restoreItems } from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Panel,
  SearchInput,
  TableWrap,
  Th,
  Tr,
  Td,
  PageHeader,
} from "./ui";
import { SYMBOL, amount, costMoney, money } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { ExportMenu } from "./ExportMenu";
import { n2 } from "@/lib/format";
import { isPriced } from "@/lib/material-costing";
import { calculateTargetSellPrice } from "@/lib/inspired-oil-costing";
import { oilLabelValues, oilMatchesSearch, recreationOf, suggestRecreation } from "@/lib/inspiredOils";
import { clampCopies } from "@/lib/labels";
import type { LabelTemplate } from "@/lib/labelTemplate";
import type { AssetInfo } from "./LabelPreview";
import { LabelTemplatePrint } from "./LabelTemplatePrint";
import { InternalNameField } from "./InternalNameField";
import Link from "next/link";
import { Modal } from "./Modal";

type IngredientLike = {
  id: string;
  type?: string;
  name: string;
  family?: string;
  pricePerG?: number | null;
  supplier?: string | null;
};

type Additive = {
  ingredientId: string;
  percentage: number;
};

type InspiredOilSettings = {
  tableRowsPerPage?: number;
  alcoholPricePerG?: number;
  customFixatives?: string;
  defaultTargetVolume?: number;
  defaultConcentratePercent?: number;
  defaultBottleCost?: number;
  defaultBoxCost?: number;
  defaultLaborCost?: number;
  defaultOverheadPercent?: number;
  defaultTargetMargin?: number;
  defaultAdditives?: string;
  maturationDays?: number;
  macerationDays?: number;
};

type InspiredOil = {
  id?: string;
  name: string;
  internalName?: string | null;
  /** The Type formula that recreates this oil. */
  formulaId?: string | null;
  supplier?: string | null;
  description?: string | null;
  /** Bought on, or made on for an oil a batch made. */
  date?: Date | string;
  quantity: number;
  price: number;
  targetVolume?: number;
  concentratePercent?: number;
  bottleCost?: number;
  boxCost?: number;
  laborCost?: number;
  overheadPercent?: number;
  targetMargin?: number;
  additives?: Additive[];
};

type FormulaChoice = { id: string; name: string; version: number; deletedAt: Date | null; costPerG: number; unpriced: number };

type UndoToast = {
  id: number;
  ids: string[];
  expiresAt: number;
};

function SelectionCheck({
  checked,
  indeterminate,
  onChange,
  ariaLabel,
  delayMs = 0,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
  delayMs?: number;
}) {
  const isCheckedOrIndeterminate = checked || Boolean(indeterminate);
  return (
    <label
      className="relative inline-flex items-center justify-center cursor-pointer select-none p-0.5"
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        style={{ transitionDelay: `${delayMs}ms` }}
        className={`flex h-4 w-4 items-center justify-center rounded border transition-all duration-200 ease-out active:scale-90 ${
          isCheckedOrIndeterminate
            ? "border-jade bg-jade text-ink-950 shadow-[0_0_8px_rgba(94,200,147,0.35)]"
            : "border-ink-600 bg-ink-900/90 text-transparent hover:border-ink-500"
        }`}
      >
        {indeterminate ? (
          <span
            style={{ transitionDelay: `${delayMs}ms` }}
            className="h-0.5 w-2 rounded-full bg-ink-950 transition-all duration-200 ease-out scale-100 opacity-100"
          />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transitionDelay: `${delayMs}ms` }}
            className={`h-3 w-3 transition-all duration-200 ease-out ${
              checked ? "scale-100 opacity-100" : "scale-0 opacity-0"
            }`}
          >
            <polyline points="2.5 6 4.8 8.5 9.5 3.5" />
          </svg>
        )}
      </span>
    </label>
  );
}

export function InspiredOilsClient({
  oils,
  ingredients,
  formulas,
  settings,
  templates,
  assets,
  oilBatches,
}: {
  oils: InspiredOil[];
  ingredients: IngredientLike[];
  /** Live formulas, sorted by name, with their cost per gram. */
  formulas: FormulaChoice[];
  settings?: InspiredOilSettings;
  /** Saved label templates: an oil prints only these, the built-in labels need a batch. */
  templates: LabelTemplate[];
  assets: AssetInfo[];
  /** The batch that made an oil, by the oil's id. */
  oilBatches: Record<string, { code: string; date: string }>;
}) {
  const [selectedOil, setSelectedOil] = useState<InspiredOil | null>(null);
  const [creating, setCreating] = useState(false);
  const [labelOil, setLabelOil] = useState<InspiredOil | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToasts, setUndoToasts] = useState<UndoToast[]>([]);
  const [undoNow, setUndoNow] = useState(0);
  const [undoing, setUndoing] = useState(false);
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const lastSelectedId = useRef<string | null>(null);
  const shiftRange = useRef(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextUndoId = useRef(0);
  const PAGE_SIZE = settings?.tableRowsPerPage || 25;

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
    lastSelectedId.current = null;
  };

  useEffect(() => {
    if (undoToasts.length === 0) return;

    const nextExpiry = Math.min(...undoToasts.map((toast) => toast.expiresAt));
    const expiryTimer = window.setTimeout(() => {
      const now = Date.now();
      setUndoToasts((current) => current.filter((toast) => toast.expiresAt > now));
    }, Math.max(0, nextExpiry - Date.now()));
    const clockTimer = window.setInterval(() => setUndoNow(Date.now()), 1000);

    return () => {
      window.clearTimeout(expiryTimer);
      window.clearInterval(clockTimer);
    };
  }, [undoToasts]);

  useEffect(() => () => {
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
  }, []);

  const filtered = oils.filter((oil) => oilMatchesSearch(oil, search));
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginatedRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const displayedIds = paginatedRows.flatMap((oil) => oil.id ? [oil.id] : []);
  const allDisplayedSelected = displayedIds.length > 0 && displayedIds.every((id) => selected.has(id));
  const someDisplayedSelected = displayedIds.some((id) => selected.has(id));

  const announceDeleted = (ids: string[]) => {
    const toast = { id: ++nextUndoId.current, ids, expiresAt: Date.now() + 10_000 };
    setUndoNow(Date.now());
    setUndoToasts((current) => [...current, toast]);
  };

  const selectRow = (id: string, extendRange = false) => {
    if (extendRange && lastSelectedId.current) {
      const anchorIndex = filtered.findIndex((oil) => oil.id === lastSelectedId.current);
      const targetIndex = filtered.findIndex((oil) => oil.id === id);

      if (anchorIndex >= 0 && targetIndex >= 0) {
        const [start, end] = [anchorIndex, targetIndex].sort((a, b) => a - b);
        setSelected((previous) => {
          const next = new Set(previous);
          filtered.slice(start, end + 1).forEach((oil) => {
            if (oil.id) next.add(oil.id);
          });
          return next;
        });
        return;
      }
    }

    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastSelectedId.current = id;
  };

  const togglePageSelection = () => {
    setSelected((previous) => {
      const next = new Set(previous);
      displayedIds.forEach((id) => {
        if (allDisplayedSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
    lastSelectedId.current = null;
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 650);
  };

  const selectFiltered = () => {
    const filteredIds = filtered.flatMap((oil) => oil.id ? [oil.id] : []);
    setSelected((previous) => new Set([...previous, ...filteredIds]));
    lastSelectedId.current = null;
  };

  const handleConfirmDelete = async () => {
    if (!deleteIds?.length || isDeleting) return;
    setIsDeleting(true);
    try {
      await bulkDelete("inspiredOils", deleteIds);
      announceDeleted(deleteIds);
      setSelected((previous) => new Set([...previous].filter((id) => !deleteIds.includes(id))));
      setSelecting(false);
      lastSelectedId.current = null;
      setDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndoDelete = async (toast: UndoToast) => {
    if (undoing) return;
    setUndoing(true);
    try {
      await restoreItems("inspiredOils", toast.ids);
      setUndoToasts((current) => current.filter((item) => item.id !== toast.id));
    } finally {
      setUndoing(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    await bulkDelete("inspiredOils", [id]);
    announceDeleted([id]);
  };

  const alcoholPrice = settings?.alcoholPricePerG ?? 0;

  // A selection exports just those oils; otherwise what the search shows.
  const exportRowsList = selected.size > 0 ? oils.filter((oil) => oil.id && selected.has(oil.id)) : filtered;
  const exportColumns: Column<InspiredOil>[] = [
    { key: "name", header: "Oil", value: (o) => o.name },
    { key: "internal", header: "Internal name", value: (o) => o.internalName },
    { key: "supplier", header: "Supplier", value: (o) => o.supplier },
    { key: "formula", header: "Recreated by", value: (o) => recreationOf({ formulaId: o.formulaId ?? null }, formulas)?.name },
    { key: "description", header: "Description", value: (o) => o.description },
    { key: "qty", header: "Batch ml", value: (o) => amount(o.quantity), align: "right" },
    { key: "price", header: `Total paid ${SYMBOL}`, value: (o) => amount(o.price), align: "right" },
    { key: "perMl", header: `Cost/ml ${SYMBOL}`, value: (o) => amount(o.quantity > 0 ? o.price / o.quantity : 0), align: "right" },
  ];

  return (
    <div className="flex h-screen bg-ink-950">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <PageHeader title="Inspired oils" meta={search ? `${filtered.length} matching` : filtered.length} />
        <Panel className="flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-ink-700 p-3 bg-ink-900/50">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <SearchInput
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                onClear={() => handleSearchChange("")}
                placeholder="Search by name, internal name or supplier…"
                containerClassName="w-full sm:w-64"
              />
            </div>
            <div className="flex items-center gap-2">
              {selecting && (
                <>
                  <span className="flex items-center gap-1.5 text-[11px] text-mute mr-2">
                    <span className="num text-jade">{selected.size}</span> selected
                  </span>
                  <Button variant="default" onClick={selectFiltered} disabled={filtered.length === 0}>
                    Select filtered ({filtered.length})
                  </Button>
                </>
              )}
              <ExportMenu
                rows={exportRowsList}
                columns={exportColumns}
                title="Inspired oils"
                label={selected.size > 0 ? "Export selected" : "Export"}
              />
              <Button variant="primary" size="md" onClick={() => setCreating(true)}>Add New Oil</Button>
            </div>
          </div>
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-10 text-center">
                    <SelectionCheck
                      ariaLabel="Select rows on this page"
                      checked={allDisplayedSelected}
                      indeterminate={someDisplayedSelected && !allDisplayedSelected}
                      onChange={togglePageSelection}
                    />
                  </Th>
                )}
                <Th>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelecting((value) => !value);
                        setSelected(new Set());
                        lastSelectedId.current = null;
                      }}
                      disabled={filtered.length === 0}
                      title={selecting ? "Done selecting" : "Select rows"}
                      aria-label={selecting ? "Done selecting" : "Select rows"}
                      className={`tap flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-jade ${
                        selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                      </svg>
                    </button>
                    OIL
                  </div>
                </Th>
                <Th align="right">SUPPLIER</Th>
                <Th align="right">BATCH SIZE</Th>
                <Th align="right">COST/ML</Th>
                <Th align="right"><span className="sr-only">Label</span></Th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((oil, index) => (
                <Tr
                  key={oil.id}
                  className={`group cursor-pointer transition-colors motion-reduce:transition-none hover:bg-ink-900/40 ${selecting ? "select-none" : ""}`}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).tagName.toLowerCase() === "input") return;
                    if (selecting && oil.id) {
                      selectRow(oil.id, event.shiftKey);
                    } else if (!selecting) {
                      setSelectedOil(oil);
                    }
                  }}
                >
                  {selecting && (
                    <Td onClick={(event) => event.stopPropagation()} className="w-10 text-center">
                      <SelectionCheck
                        ariaLabel={`Select ${oil.name}`}
                        checked={selected.has(oil.id as string)}
                        delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                        onChange={() => {
                          if (oil.id) selectRow(oil.id, shiftRange.current);
                          shiftRange.current = false;
                        }}
                      />
                    </Td>
                  )}
                  <Td className="max-w-[320px]">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-bright group-hover:text-jade transition-colors truncate">
                          {oil.name}
                        </span>
                        {oil.description && <span className="text-mute truncate text-[11px] font-normal">— {oil.description}</span>}
                      </div>
                      {oil.internalName && (
                        <div className="mt-0.5 truncate text-[11px] text-dim" title="Internal name">
                          {oil.internalName}
                        </div>
                      )}
                      {(() => {
                        const r = recreationOf({ formulaId: oil.formulaId ?? null }, formulas);
                        const made = r && formulas.find((f) => f.id === r.id);
                        return r ? (
                          <Link href={`/formulas/${r.id}`} onClick={(e) => e.stopPropagation()} className="mt-0.5 truncate text-[11px] text-dim hover:text-jade">
                            Recreated by {r.name} · {costMoney(made?.costPerG ?? 0, made?.unpriced ?? 0, { decimals: 2 })}/g
                          </Link>
                        ) : null;
                      })()}
                      <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-mute">
                        Total paid: {money(oil.price)}
                      </div>
                    </div>
                  </Td>
                  <Td align="right">
                    <span className="inline-flex items-center rounded-sm bg-ink-800 px-1.5 py-0.5 text-[11px] font-medium text-dim">
                      {oil.supplier || "Unknown"}
                    </span>
                  </Td>
                  <Td align="right"><div className="text-bright">{oil.quantity} ml</div></Td>
                  <Td align="right" mono className="text-bright">
                    {money(oil.quantity > 0 ? oil.price / oil.quantity : 0)}
                  </Td>
                  <Td align="right" onClick={(event) => event.stopPropagation()}>
                    <Button type="button" onClick={() => setLabelOil(oil)} title={`Print a label for ${oil.name}`} aria-label={`Print a label for ${oil.name}`}>
                      Label
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-ink-700 px-3 py-2 text-xs bg-ink-900/30">
              <div className="text-mute">
                Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
              </div>
              <div className="flex gap-1">
                <Button variant="default" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Prev</Button>
                <div className="px-2 py-1.5 text-bright">Page {page} of {totalPages}</div>
                <Button variant="default" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page === totalPages}>Next</Button>
              </div>
            </div>
          )}
        </Panel>

        {selecting && selected.size > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-40">
            <span className="text-sm font-medium text-bright">{selected.size} selected</span>
            <div className="flex gap-2">
              <Button variant="danger" onClick={() => setDeleteIds(Array.from(selected))}>Delete</Button>
              <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
            </div>
          </div>
        )}
      </div>

      <DeleteConfirmModal
        open={Boolean(deleteIds && deleteIds.length > 0)}
        count={deleteIds?.length ?? 0}
        itemName="inspired oil"
        loading={isDeleting}
        onCancel={() => { if (!isDeleting) setDeleteIds(null); }}
        onConfirm={handleConfirmDelete}
      />

      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex w-[min(28rem,calc(100vw-2rem))] flex-col items-center gap-2 pointer-events-none">
        {undoToasts.map((toast) => {
          const secondsLeft = Math.max(0, Math.ceil((toast.expiresAt - undoNow) / 1000));
          return (
            <div
              key={toast.id}
              role="status"
              className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-ink-600 bg-ink-900/95 backdrop-blur-md px-4 py-3 shadow-2xl shadow-black/80 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-200"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/25">
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18"/>
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-bright truncate">
                      Deleted {toast.ids.length} inspired oil{toast.ids.length === 1 ? "" : "s"}
                    </div>
                    <div className="text-[11px] text-mute font-mono">
                      Moved to trash · Auto-permanent in {secondsLeft}s
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleUndoDelete(toast)}
                    disabled={undoing}
                    className="flex items-center gap-1.5 rounded-md bg-jade/15 hover:bg-jade/25 text-jade px-2.5 py-1 text-xs font-semibold border border-jade/30 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7v6h6"/>
                      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>
                    </svg>
                    <span>{undoing ? "Restoring…" : "Undo"}</span>
                    <span className="font-mono text-[11px] text-jade/80">({secondsLeft}s)</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss undo message"
                    onClick={() => setUndoToasts((current) => current.filter((item) => item.id !== toast.id))}
                    className="tap h-6 w-6 flex items-center justify-center rounded text-mute hover:text-bright hover:bg-ink-800 transition-colors text-sm"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* 10s countdown bar */}
              <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-ink-800">
                <div className="h-full bg-gradient-to-r from-jade to-ok origin-left motion-safe:animate-[inspired-oil-undo-countdown_10s_linear_forwards] motion-reduce:animate-none" />
              </div>
            </div>
          );
        })}
      </div>
      {/* Creation Modal */}
      {(creating || (selectedOil && !selectedOil.id)) && (
        <Modal open={true} title="Add Inspired Oil" onClose={() => setCreating(false)}>
          <form action={async (fd) => {
            await saveInspiredOil(fd);
            setCreating(false);
          }}>
            <div className="space-y-4 p-4">
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                <input name="name" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Baccarat Clone" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Internal name</label>
                <input name="internalName" maxLength={120} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="Your own label for this oil" />
              </div>
              <div>
                <label htmlFor="new-oil-formula" className="text-[11px] font-medium text-mute mb-1 block">Recreated by formula</label>
                <select id="new-oil-formula" name="formulaId" defaultValue="" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright">
                  <option value="">None</option>
                  {formulas.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                <input name="supplier" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Luzi" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                <input name="description" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Sweet, amber, floral..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Quantity (ml)</label>
                  <input name="quantity" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Price Paid ({SYMBOL})</label>
                  <input name="price" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
              </div>
              <div className="pt-2 flex gap-2">
                <Button variant="primary" type="submit">Save Oil</Button>
                <Button variant="default" type="button" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {labelOil && (
        <OilLabelDialog
          key={labelOil.id}
          oil={labelOil}
          batch={(labelOil.id && oilBatches[labelOil.id]) || null}
          formulas={formulas}
          settings={settings}
          templates={templates}
          assets={assets}
          onClose={() => setLabelOil(null)}
        />
      )}

      {/* Costing Dashboard */}
      {selectedOil && selectedOil.id && (
        <CostingDashboard 
          oil={selectedOil} 
          ingredients={ingredients}
          formulas={formulas}
          alcoholPrice={alcoholPrice}
          settings={settings}
          onClose={() => setSelectedOil(null)}
          // Swaps panels rather than stacking dialogs, so one Escape never closes both.
          onPrintLabel={() => {
            setLabelOil(selectedOil);
            setSelectedOil(null);
          }}
          onDelete={async (id: string) => {
            setSelectedOil(null);
            setDeleteIds([id]);
          }}
        />
      )}
    </div>
  );
}

function CostingDashboard({
  oil,
  ingredients,
  formulas,
  alcoholPrice,
  onClose,
  onDelete,
  onPrintLabel,
  settings,
}: {
  oil: InspiredOil;
  formulas: FormulaChoice[];
  onDelete: (id: string) => Promise<void>;
  onPrintLabel: () => void;
  ingredients: IngredientLike[];
  alcoholPrice?: number;
  onClose: () => void;
  settings?: Omit<InspiredOilSettings, "tableRowsPerPage" | "alcoholPricePerG">;
}) {
  const [targetVolume, setTargetVolume] = useState(oil.targetVolume ?? settings?.defaultTargetVolume ?? 100);
  const [name, setName] = useState(oil.name);
  const [internalName, setInternalName] = useState(oil.internalName || "");
  // A link to a deleted formula shows as None but is kept unless the picker is changed,
  // so restoring the formula brings the link back.
  const initialFormulaId = recreationOf({ formulaId: oil.formulaId ?? null }, formulas)?.id ?? "";
  const [formulaId, setFormulaId] = useState(initialFormulaId);
  const savedFormulaId = useRef(initialFormulaId);
  // Only for an oil never linked: a link to a deleted formula is kept for its restore.
  const suggested = formulaId || oil.formulaId ? null : suggestRecreation({ name, formulaId: null }, formulas);
  const suggestion = suggested && (
    <div className="mt-1 text-[11px] text-mute">
      Suggested: <span className="text-dim">{suggested.name}</span>{" "}
      <button type="button" onClick={() => setFormulaId(suggested.id)} className="font-medium text-jade hover:text-bright">
        Use
      </button>
    </div>
  );
  const [supplier, setSupplier] = useState(oil.supplier || "");
  const [description, setDescription] = useState(oil.description || "");
  const [quantity, setQuantity] = useState(oil.quantity);
  const [price, setPrice] = useState(oil.price);
  const [isEditingBase, setIsEditingBase] = useState(false);

  const [concentratePercent, setConcentratePercent] = useState(oil.concentratePercent ?? settings?.defaultConcentratePercent ?? 20);
  const [bottleCost, setBottleCost] = useState(oil.bottleCost ?? settings?.defaultBottleCost ?? 0);
  const [boxCost, setBoxCost] = useState(oil.boxCost ?? settings?.defaultBoxCost ?? 0);
  const [laborCost, setLaborCost] = useState(oil.laborCost ?? settings?.defaultLaborCost ?? 0);
  const [overheadPercent, setOverheadPercent] = useState(oil.overheadPercent ?? settings?.defaultOverheadPercent ?? 0);
  const [targetMargin, setTargetMargin] = useState(oil.targetMargin ?? settings?.defaultTargetMargin ?? 50);
  const [additives, setAdditives] = useState<Additive[]>(() => {
    if (oil.additives && oil.additives.length > 0) return oil.additives;
    if (settings?.defaultAdditives) {
      try {
        return JSON.parse(settings.defaultAdditives);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const [selectedAdditiveId, setSelectedAdditiveId] = useState("");
  const [additiveDose, setAdditiveDose] = useState("");
  const [additiveSearch, setAdditiveSearch] = useState("");

  const handleAddAdditive = () => {
    if (!selectedAdditiveId || !additiveDose) return;
    setAdditives([...additives, { ingredientId: selectedAdditiveId, percentage: parseFloat(additiveDose) }]);
    setSelectedAdditiveId("");
    setAdditiveDose("");
  };

  const handleRemoveAdditive = (idx: number) => {
    setAdditives(additives.filter((_, i) => i !== idx));
  };

  const saveConfiguration = async () => {
    const fd = new FormData();
    fd.append("id", oil.id ?? "");
    fd.append("name", name);
    fd.append("internalName", internalName);
    if (formulaId !== savedFormulaId.current) fd.append("formulaId", formulaId);
    fd.append("supplier", supplier ?? "");
    fd.append("description", description ?? "");
    fd.append("quantity", String(quantity));
    fd.append("price", String(price));
    
    fd.append("targetVolume", String(targetVolume));
    fd.append("concentratePercent", String(concentratePercent));
    fd.append("bottleCost", String(bottleCost));
    fd.append("boxCost", String(boxCost));
    fd.append("laborCost", String(laborCost));
    fd.append("overheadPercent", String(overheadPercent));
    fd.append("targetMargin", String(targetMargin));
    fd.append("additives", JSON.stringify(additives));
    
    await saveInspiredOil(fd);
    savedFormulaId.current = formulaId;
    alert("Saved successfully!");
  };

  // Calculations
  const oilCostPerMl = quantity > 0 ? price / quantity : 0;
  const oilWeight = targetVolume * (concentratePercent / 100);
  const oilLineCost = oilWeight * oilCostPerMl;

  const additiveRows = additives.map((a, i) => {
    const ing = ingredients.find((ing) => ing.id === a.ingredientId);
    const pct = Number(a.percentage) || 0;
    const weight = targetVolume * (pct / 100);
    const costPerG = ing?.pricePerG || 0;
    const lineCost = weight * costPerG;
    return { ...a, percentage: pct, ing, weight, costPerG, lineCost, unpriced: pct > 0 && !isPriced(ing), index: i };
  });

  const totalAdditivePercent = additiveRows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0);
  const additiveLineCost = additiveRows.reduce((sum, row) => sum + (row.lineCost || 0), 0);
  const safeAlcoholPrice = alcoholPrice ?? 0;

  const alcoholPercent = Math.max(0, 100 - concentratePercent - totalAdditivePercent);
  const alcoholWeight = targetVolume * (alcoholPercent / 100);
  const alcoholLineCost = alcoholWeight * safeAlcoholPrice;

  const coreMaterialCost = oilLineCost + additiveLineCost + alcoholLineCost;
  const packagingCost = bottleCost + boxCost + laborCost;
  const totalBottleCostRaw = coreMaterialCost + packagingCost;
  const overheadCost = totalBottleCostRaw * (overheadPercent / 100);
  const totalBottleCost = totalBottleCostRaw + overheadCost;
  // Anything used without a price is missing from the cost, so a sell price
  // worked from it would be too low: it is withheld until every price is in.
  const oilUnpriced = oilWeight > 0 && !(oilCostPerMl > 0);
  const unpriced = additiveRows.filter((r) => r.unpriced).length + (oilUnpriced ? 1 : 0);
  const targetSellPrice = unpriced > 0 ? null : calculateTargetSellPrice(totalBottleCost, targetMargin);

  // The costing sheet as one table: material lines, then the bottle's totals.
  type SheetRow = { item: string; category: string; pct?: number; weight?: number; costPerMl?: number; lineCost: number | null; unpriced?: boolean };
  const sheetRows: SheetRow[] = [
    { item: `Concentrated Oil (${name})`, category: "Oil (Core)", pct: concentratePercent, weight: oilWeight, costPerMl: oilCostPerMl, lineCost: oilLineCost, unpriced: oilUnpriced },
    ...additiveRows.map((r) => ({ item: r.ing?.name || "Unknown Material", category: r.ing?.family || "Additive", pct: r.percentage, weight: r.weight, costPerMl: r.costPerG, lineCost: r.lineCost, unpriced: r.unpriced })),
    { item: "Perfumers Alcohol", category: "Solvent", pct: alcoholPercent, weight: alcoholWeight, costPerMl: safeAlcoholPrice, lineCost: alcoholLineCost },
    { item: unpriced ? `Material cost (${unpriced} unpriced, left out)` : "Material cost", category: "Total", lineCost: coreMaterialCost },
    { item: "Bottle + Cap", category: "Packaging", lineCost: bottleCost },
    { item: "Box + Label", category: "Packaging", lineCost: boxCost },
    { item: "Labor", category: "Packaging", lineCost: laborCost },
    { item: `Overhead (${n2(overheadPercent)}%)`, category: "Overhead", lineCost: overheadCost },
    { item: `Total bottle cost (${n2(targetVolume)} ml)${unpriced ? `, ${unpriced} unpriced left out` : ""}`, category: "Total", lineCost: totalBottleCost },
    { item: `Target sell price (${n2(targetMargin)}% margin)`, category: "Price", lineCost: targetSellPrice },
  ];
  const sheetColumns: Column<SheetRow>[] = [
    { key: "item", header: "Ingredient", value: (r) => r.item },
    { key: "category", header: "Category", value: (r) => r.category },
    { key: "pct", header: "%", value: (r) => (r.pct == null ? "" : n2(r.pct)), align: "right" },
    { key: "weight", header: "Weight ml", value: (r) => (r.weight == null ? "" : n2(r.weight)), align: "right" },
    { key: "costPerMl", header: `Cost/ml ${SYMBOL}`, value: (r) => (r.costPerMl == null ? "" : r.unpriced ? "—" : amount(r.costPerMl)), align: "right" },
    { key: "lineCost", header: `Line cost ${SYMBOL}`, value: (r) => (r.lineCost == null || r.unpriced ? "—" : amount(r.lineCost)), align: "right" },
  ];

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`COSTING — ${name}`}
      subtitle={`Batch Cost: ${money(price)} for ${quantity}ml (Concentrate mode: Auto-calculated)`}
      width="xl"
      maxHeight="max-h-[92vh]"
      footer={
        <div className="flex w-full justify-between">
          <Button variant="danger" onClick={() => {
            onDelete(oil.id ?? "");
          }}>Delete Oil</Button>
          <div className="flex gap-2">
            <ExportMenu rows={sheetRows} columns={sheetColumns} title={`${name} costing`} up />
            <Button variant="default" onClick={onPrintLabel} title="Prints what is saved on this oil: save changes first">Print label</Button>
            <Button variant="default" onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={saveConfiguration}>Save Configuration</Button>
          </div>
        </div>
      }
    >
      <div className="p-4 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 w-full bg-ink-950">
        

        {/* LEFT PANEL */}
        <div className="space-y-6">
          <Panel 
            title="Base Oil Identity" 
            right={<button onClick={() => setIsEditingBase(!isEditingBase)} className="text-[11px] font-medium text-jade hover:text-bright transition-colors">{isEditingBase ? "Done" : "Edit"}</button>}
          >
            <div className="space-y-4 p-4">
              {!isEditingBase ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                    <div className="text-bright font-medium">{name}</div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Internal name</label>
                    <div className="text-bright">{internalName || <span className="text-dim">—</span>}</div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Recreated by formula</label>
                    <div className="text-bright">{formulas.find((f) => f.id === formulaId)?.name || <span className="text-dim">—</span>}</div>
                    {suggestion}
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                    <div className="text-bright">{supplier || <span className="text-dim">—</span>}</div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                    <div className="text-bright">{description || <span className="text-dim">—</span>}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Vol (ML)</label>
                      <div className="text-bright">{n2(quantity)}</div>
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Cost</label>
                      <div className="text-bright">{money(price)}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                    <input value={name} onChange={e => setName(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Internal name</label>
                    <input value={internalName} onChange={e => setInternalName(e.target.value)} maxLength={120} placeholder="Your own label for this oil" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div>
                    <label htmlFor="oil-formula" className="text-[11px] font-medium text-mute mb-1 block">Recreated by formula</label>
                    <select id="oil-formula" name="formulaId" value={formulaId} onChange={e => setFormulaId(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm">
                      <option value="">None</option>
                      {formulas.filter((f) => !f.deletedAt).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                    {suggestion}
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                    <input value={supplier} onChange={e => setSupplier(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                    <input value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Vol (ML)</label>
                      <input type="number" step="0.01" value={quantity} onChange={e => setQuantity(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Cost ({SYMBOL})</label>
                      <input type="number" step="0.01" value={price} onChange={e => setPrice(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                    </div>
                  </div>
                </>
              )}
            </div>
          </Panel>

          <Panel title="Bottling Production Formula">

            <div className="space-y-4 p-4">
              <div className="text-xs text-mute leading-relaxed mb-4">
                Costing dashboard for perfumers: batch size, concentrate load, ingredient costs, packaging, overhead, and target margin.
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Total Volume (ML)</label>
                  <input type="number" value={targetVolume} onChange={e => setTargetVolume(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Concentrate (%)</label>
                  <input type="number" value={concentratePercent} onChange={e => setConcentratePercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Bottle + Cap ({SYMBOL})</label>
                  <input type="number" step="0.01" value={bottleCost} onChange={e => setBottleCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Box + Label ({SYMBOL})</label>
                  <input type="number" step="0.01" value={boxCost} onChange={e => setBoxCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Labor ({SYMBOL})</label>
                  <input type="number" step="0.01" value={laborCost} onChange={e => setLaborCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Overhead (%)</label>
                  <input type="number" value={overheadPercent} onChange={e => setOverheadPercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div className="col-span-2">
                  <label className="text-[11px] font-medium text-mute mb-1 block text-jade">Target Gross Margin (%)</label>
                  <input type="number" min="0" max="99.9" step="0.1" value={targetMargin} onChange={e => setTargetMargin(Number(e.target.value))} className="w-full bg-ink-900 border border-jade/30 rounded p-2 text-jade text-sm" />
                  <p className="mt-1 text-[11px] text-mute">Profit as a percentage of sell price. Must be at least 0% and below 100%.</p>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* RIGHT PANEL */}
        <div className="space-y-6">
          <Panel title="Material Cost Table">
            <div className="space-y-6 p-4">
              <div className="text-sm text-mute">
                Edit cost per ml for each neat material, dilution, or working stock used in production.
              </div>

              
              {/* Additive Selector */}
              <div className="space-y-3 border-b border-ink-800 pb-6">
                <div className="flex gap-2 items-start">
                  <div className="flex-1 relative">
                    <label className="text-[11px] font-medium text-mute mb-1 block">Search Additive:</label>
                    <SearchInput
                      value={selectedAdditiveId ? (ingredients.find((i) => i.id === selectedAdditiveId)?.name || "") : additiveSearch}
                      onChange={e => {
                        setSelectedAdditiveId("");
                        setAdditiveSearch(e.target.value);
                      }}
                      onClear={() => {
                        setSelectedAdditiveId("");
                        setAdditiveSearch("");
                      }}
                      placeholder="Type material name…"
                    />
                    
                    {!selectedAdditiveId && additiveSearch && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
                        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).slice(0, 10).map((i) => (
                          <div 
                            key={i.id} 
                            onClick={() => { setSelectedAdditiveId(i.id); setAdditiveSearch(""); }}
                            className="p-2 hover:bg-ink-800 cursor-pointer text-sm flex justify-between"
                          >
                            <span className="text-bright">{i.name}</span>
                            <span className="text-mute">{isPriced(i) ? `${money(i.pricePerG ?? 0)}/g` : "unpriced"}</span>
                          </div>
                        ))}
                        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).length === 0 && (
                          <div className="p-2 text-sm text-dim">No materials found. Add to Library first.</div>
                        )}
                      </div>
                    )}
                  </div>
                  
                  <div className="w-24">
                    <label className="text-[11px] font-medium text-mute mb-1 block">Dose (%)</label>
                    <input type="number" step="0.01" value={additiveDose} onChange={e => setAdditiveDose(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" placeholder="1.50" />
                  </div>
                  <div className="pt-5">
                    <Button variant="primary" onClick={handleAddAdditive}>Add</Button>
                  </div>
                </div>
                
                {/* Quick Add Fixatives */}
                <div>
                  <div className="text-[11px] font-medium text-mute mb-1.5 font-medium">Quick Select Fixatives:</div>
                  <div className="flex flex-wrap gap-2">
                    {(settings?.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((f: string) => f.trim()).filter(Boolean).map((f: string) => {
                      // Check if it exists in their library
                      const ing = ingredients.find((i) => i.name.toLowerCase() === f.toLowerCase() || i.name.toLowerCase().includes(f.toLowerCase()));
                      if (!ing) return null;
                      return (
                        <button 
                          key={f}
                          onClick={() => {
                            setSelectedAdditiveId(ing.id);
                            setAdditiveSearch("");
                          }}
                          className="px-2 py-1 text-[11px] rounded border border-ink-700 bg-ink-900 hover:bg-ink-800 text-dim hover:text-bright transition-colors"
                        >
                          {ing.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>


              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">MATERIAL COST</div>
                  <div className="text-xl text-bright font-medium">{costMoney(coreMaterialCost, unpriced)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">OVERHEAD</div>
                  <div className="text-xl text-bright font-medium">{costMoney(overheadCost, overheadPercent > 0 ? unpriced : 0)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">TOTAL BOTTLE COST</div>
                  <div className="text-xl text-bright font-medium">{costMoney(totalBottleCost, unpriced)}</div>
                </div>
                <div className="bg-ink-900 border border-jade/30 rounded p-4">
                  <div className="text-[11px] font-medium text-jade mb-1">TARGET SELL PRICE</div>
                  <div className="text-xl text-jade font-medium">
                    {targetSellPrice === null ? "—" : money(targetSellPrice)}
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-medium text-mute">
                Fixed additives: {n2(totalAdditivePercent)}% • Alcohol: {n2(alcoholPercent)}% • Ingredients shown: {2 + additives.length} • {unpriced > 0 ? `${unpriced} unpriced: add the missing ${unpriced === 1 ? "price" : "prices"} to get a sell price.` : targetSellPrice === null ? "Enter a valid gross margin to calculate sell price." : `Estimated gross profit at target price: ${money(targetSellPrice - totalBottleCost)}`}
              </div>

              {/* Table */}
              <TableWrap>
                <thead>
                  <tr>
                    <Th className="w-10"></Th>
                    <Th>INGREDIENT</Th>
                    <Th>CATEGORY</Th>
                    <Th align="right">%</Th>
                    <Th align="right" className="text-jade font-bold text-[11px] bg-jade/10">WEIGHT (ML)</Th>
                    <Th align="right">COST / ML</Th>
                    <Th align="right">LINE COST</Th>
                  </tr>
                </thead>
                <tbody>
                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Concentrated Oil ({oil.name})</Td>
                    <Td>Oil (Core)</Td>
                    <Td align="right">{n2(concentratePercent)}</Td>
                    <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(oilWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{costMoney(oilCostPerMl, oilUnpriced ? 1 : 0)}</Td>
                    <Td align="right" className="text-bright">{costMoney(oilLineCost, oilUnpriced ? 1 : 0)}</Td>
                  </Tr>
                  
                  {additiveRows.map((r) => (
                    <Tr key={r.index}>
                      <Td>
                        <button onClick={() => handleRemoveAdditive(r.index)} className="text-danger hover:text-danger font-bold">×</button>
                      </Td>
                      <Td className="font-medium text-bright">{r.ing?.name || "Unknown Material"}</Td>
                      <Td>{r.ing?.family || "Additive"}</Td>
                      <Td align="right">{n2(r.percentage)}</Td>
                      <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(r.weight)}</Td>
                      <Td align="right" className="bg-ink-900">{costMoney(r.costPerG, r.unpriced ? 1 : 0)}</Td>
                      <Td align="right" className="text-bright">{costMoney(r.lineCost, r.unpriced ? 1 : 0)}</Td>
                    </Tr>
                  ))}

                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Perfumers Alcohol</Td>
                    <Td>Solvent</Td>
                    <Td align="right">{n2(alcoholPercent)}</Td>
                    <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(alcoholWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{money(safeAlcoholPrice)}</Td>
                    <Td align="right" className="text-bright">{money(alcoholLineCost)}</Td>
                  </Tr>
                </tbody>
              </TableWrap>
            </div>
          </Panel>
        </div>
      </div>
    </Modal>
  );
}

/**
 * A label for one inspired oil, on a saved template. Its {title} is the oil's
 * internal name, or typed here when it has none.
 */
function OilLabelDialog({
  oil,
  batch,
  formulas,
  settings,
  templates,
  assets,
  onClose,
}: {
  oil: InspiredOil;
  batch: { code: string; date: string } | null;
  formulas: FormulaChoice[];
  settings?: InspiredOilSettings;
  templates: LabelTemplate[];
  assets: AssetInfo[];
  onClose: () => void;
}) {
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [copies, setCopies] = useState("1");
  const [internalName, setInternalName] = useState(oil.internalName ?? "");
  const template = templates.find((t) => t.id === templateId);
  const recreation = recreationOf({ formulaId: oil.formulaId ?? null }, formulas);
  const formula = recreation && formulas.find((f) => f.id === recreation.id);
  const values = useMemo(
    () =>
      oilLabelValues({
        oil: {
          internalName: internalName || null,
          name: oil.name,
          targetVolume: oil.targetVolume ?? settings?.defaultTargetVolume ?? 100,
          concentratePercent: oil.concentratePercent ?? settings?.defaultConcentratePercent ?? 20,
        },
        formula: formula ? { name: formula.name, version: formula.version } : null,
        made: new Date(oil.date ?? Date.now()).toLocaleDateString("en-CA"),
        batch,
        maturationDays: settings?.maturationDays ?? 0,
        macerationDays: settings?.macerationDays ?? 0,
      }),
    [oil, internalName, batch, formula, settings],
  );

  return (
    <Modal open onClose={onClose} title={`Label for ${oil.name}`} subtitle={internalName || undefined} width={template ? "md" : "sm"} footer={<Button type="button" onClick={onClose}>Close</Button>}>
      <div className="space-y-4 p-4">
        {oil.id && (
          <InternalNameField
            saved={internalName}
            save={(name) => saveOilInternalName(oil.id!, name)}
            onSaved={setInternalName}
            hint="Saved on this oil, for every label printed from it."
          />
        )}
        {templates.length === 0 ? (
          <p className="text-[12px] text-mute">
            An oil prints on a saved label template, and there are none yet.{" "}
            <Link href="/labels" className="text-dim underline hover:text-jade">Design one in Labels</Link>
          </p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Template</span>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full border border-ink-700 bg-ink-950 px-3 py-2 text-bright outline-none focus:border-jade"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Copies</span>
              <input
                type="number"
                min={1}
                max={500}
                step={1}
                value={copies}
                onChange={(e) => setCopies(e.target.value)}
                className="num w-28 border border-ink-700 bg-ink-950 px-3 py-2 text-bright outline-none focus:border-jade"
              />
            </label>
            {template && (
              <LabelTemplatePrint
                key={`${template.id}:${internalName}`}
                template={template}
                values={values}
                titleSource={values.title ? "the internal name" : "nothing: this oil has no internal name"}
                assets={assets}
                copies={clampCopies(copies)}
                onPrinted={onClose}
              />
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
