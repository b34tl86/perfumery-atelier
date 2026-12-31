"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { saveInspiredOil, saveOilInternalName, bulkDelete, restoreItems } from "@/app/actions";
import { asToast } from "@/lib/motion";
import { canBottle, remainingOilMl } from "@/lib/inspiredOilStock";
import { OilBottling, type OilRun } from "./OilBottling";
import {
  Button,
  DeleteConfirmModal,
  IdTag,
  PageHeader,
  SearchInput,
  SortField,
  SortTh,
  TableWrap,
  Td,
  Th,
  ToolField,
  Tr,
  SelectionBar,
  ViewSwitch,
  type ViewMode,
  MoneyField,
  MoneyInput,
  NumberInput,
} from "./ui";
import { PinBar } from "./PinBar";
import { amount, costMoney, exportAmount, money, rateNote, shownAmount, shownCode } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { ExportMenu } from "./ExportMenu";
import { OilImport } from "./OilImport";
import { saveOilPhoto } from "@/app/actions/photo";
import { downscale, pastedImage } from "./downscale";
import { PerfumeLookup } from "./PerfumeLookup";
import type { LotReturns } from "@/lib/finance";
import { n2 } from "@/lib/format";
import { isPriced } from "@/lib/material-costing";
import { calculateTargetSellPrice, marginFromProfit, profitFromMargin } from "@/lib/inspired-oil-costing";
import { isBatchOil, oilLabelValues, oilMatchesSearch, recreationOf, suggestRecreation, type OilBatch } from "@/lib/inspiredOils";
import type { LabelTemplate } from "@/lib/labelTemplate";
import type { AssetInfo } from "./LabelPreview";
import { LabelPrintDialog } from "./LabelPrintDialog";
import { InternalNameField } from "./InternalNameField";
import Link from "next/link";
import { Modal } from "./Modal";
import { LIST_VIEWS, useCompactRows, useLastView } from "./compact-rows-store";
import { usePageSize } from "./paging";
import { useCan } from "./bench-prefs";

type IngredientLike = {
  id: string;
  type?: string;
  name: string;
  family?: string;
  owned?: boolean;
  stockG?: number | null;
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
  usedQuantity?: number;
  concentrateOnly?: boolean;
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
              checked ? "scale-100 opacity-100 blur-[0px]" : "scale-50 opacity-0 blur-[2px]"
            }`}
          >
            <polyline points="2.5 6 4.8 8.5 9.5 3.5" />
          </svg>
        )}
      </span>
    </label>
  );
}

type OilSort = "name" | "supplier" | "batch" | "cost";

/** Two decimals at most, and none that say nothing. */
const short = (v: number) => String(Number(v.toFixed(2)));

export function InspiredOilsClient({
  oils,
  runs = [],
  returns,
  ingredients,
  formulas,
  settings,
  templates,
  assets,
  oilBatches,
  photos = {},
}: {
  oils: InspiredOil[];
  /** Which oils have a photo, and its version. */
  photos?: Record<string, number>;
  runs?: OilRun[];
  /** What each run sold and brought back, for the owner. */
  returns?: LotReturns;
  ingredients: IngredientLike[];
  /** Live formulas, sorted by name, with their cost per gram. */
  formulas: FormulaChoice[];
  settings?: InspiredOilSettings;
  /** Saved label templates: an oil prints only these, the built-in labels need a batch. */
  templates: LabelTemplate[];
  assets: AssetInfo[];
  /** For an oil a batch made, by its id. */
  oilBatches: Record<string, OilBatch>;
}) {
  const can = useCan();
  const canEdit = can("oils", "edit");
  const canDelete = can("oils", "full");
  const canLabel = can("labels", "view");
  const [selectedOilId, setSelectedOilId] = useState<string | null>(null);
  // Read from the list each time, so an open window shows what a bottling run just left.
  const selectedOil = selectedOilId === null ? null : (oils.find((o) => o.id === selectedOilId) ?? null);
  /** The new oil's id while its window is open: trying again after a lost answer updates that oil instead of adding a second. */
  const [creating, setCreating] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);
  const closeCreating = () => { if (!adding) setCreating(null); };
  const addOil = async (fd: FormData) => {
    setAdding(true);
    setAddError(false);
    try {
      await saveInspiredOil(fd);
      setCreating(null);
    } catch {
      setAddError(true);
    } finally {
      setAdding(false);
    }
  };
  const [importing, setImporting] = useState(false);
  const [view, setView] = useLastView<ViewMode>("oils", LIST_VIEWS, "list");
  const [compact, setCompactRows] = useCompactRows("oils", false);
  const [labelOil, setLabelOil] = useState<InspiredOil | null>(null);
  const [search, setSearch] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [sort, setSort] = useState<OilSort>("name");
  const [desc, setDesc] = useState(false);
  const [wantedPage, setPage] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToasts, setUndoToasts] = useState<UndoToast[]>([]);
  const [undoNow, setUndoNow] = useState(0);
  const [undoing, setUndoing] = useState(false);
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const lastSelectedId = useRef<string | null>(null);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextUndoId = useRef(0);
  const { size: PAGE_SIZE, grid: cardGrid } = usePageSize("oils", settings?.tableRowsPerPage || 25, view === "cards");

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

  const perMl = (o: InspiredOil) => (o.quantity > 0 ? o.price / o.quantity : 0);
  const filtered = oils
    .filter((oil) => oilMatchesSearch(oil, search) && (!supplierFilter || (oil.supplier || "Unknown") === supplierFilter))
    .sort((a, b) => {
      const by = { name: a.name.localeCompare(b.name), supplier: (a.supplier || "Unknown").localeCompare(b.supplier || "Unknown"), batch: a.quantity - b.quantity, cost: perMl(a) - perMl(b) }[sort];
      return desc ? -by : by;
    });
  const suppliers = [...new Set(oils.map((o) => o.supplier || "Unknown"))].sort();
  const toggleSort = (k: OilSort) => {
    setDesc(k === sort && !desc);
    setSort(k);
    setPage(1);
  };
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  /** Fuller pages can mean fewer of them, so never stay past the last one. */
  const page = Math.min(wantedPage, Math.max(1, totalPages));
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
    ...(can("formulas", "view") ? [{ key: "formula", header: "Recreated by", value: (o) => recreationOf({ formulaId: o.formulaId ?? null }, formulas)?.name }] satisfies Column<InspiredOil>[] : []),
    { key: "description", header: "Description", value: (o) => o.description },
    { key: "qty", header: "Batch ml", value: (o) => amount(o.quantity), align: "right" },
    { key: "price", header: `Total paid ${shownCode()}${rateNote()}`, value: (o) => exportAmount(o.price), align: "right" },
    { key: "perMl", header: `Cost/ml ${shownCode()}`, value: (o) => exportAmount(o.quantity > 0 ? o.price / o.quantity : 0), align: "right" },
  ];

  return (
    <div>
      <div className="space-y-[18px]">
        <PageHeader
          title="Inspired oils"
          meta={`${filtered.length} of ${oils.length} oils · open one for its costing`}
          actions={
            <>
              {selecting && (
                <span className="text-[12px] text-mute"><span className="num text-bright">{selected.size}</span> selected</span>
              )}
              <ExportMenu
                onImport={canEdit ? () => setImporting(true) : undefined}
                importDocs={false}
                rows={exportRowsList}
                columns={exportColumns}
                title="Inspired oils"
                label={selected.size > 0 ? `Export ${selected.size} selected` : "Export"}
              />
              {canEdit && <Button variant="primary" size="md" onClick={() => { setAddError(false); setCreating(crypto.randomUUID()); }}>+ New oil</Button>}
            </>
          }
        />
        <section className="ov-card m-section min-w-0" aria-label="Oils">
          <div className="m-toolbar">
            <ToolField label="Search" className="min-w-[200px] flex-1">
              <SearchInput
                showIcon={false}
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                onClear={() => handleSearchChange("")}
                placeholder="Search by name, internal name or supplier…"
              />
            </ToolField>
            <ToolField label="Supplier">
              <select value={supplierFilter} onChange={(e) => { setSupplierFilter(e.target.value); setPage(1); }}>
                <option value="">All</option>
                {suppliers.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </ToolField>
            <SortField
              options={{ name: "Name", supplier: "Supplier", batch: "Batch size", cost: "Cost / ml" }}
              sort={sort} desc={desc} onSort={toggleSort} onFlip={() => setDesc(!desc)}
            />
            <div className="m-view">
              {selecting && (
                <Button onClick={selectFiltered} disabled={filtered.length === 0}>Select filtered ({filtered.length})</Button>
              )}
              <ViewSwitch view={view} onChange={setView} compact={compact} onCompact={setCompactRows} />
            </div>
          </div>
          <PinBar title="Inspired oils" search={search} onSearch={handleSearchChange} placeholder="Search by name, internal name or supplier…">
          {view === "cards" ? (
          <div ref={cardGrid} data-arriving="" className="m-cards">
            {paginatedRows.map((oil) => {
              const counted = !!oil.id && canBottle({ id: oil.id, concentrateOnly: oil.concentrateOnly });
              const left = remainingOilMl(oil);
              const share = oil.quantity > 0 ? left / oil.quantity : 0;
              const made = recreationOf({ formulaId: oil.formulaId ?? null }, formulas);
              return (
                <article
                  key={oil.id}
                  onClick={(event) => {
                    if (selecting || event.ctrlKey || event.metaKey || event.shiftKey) {
                      if (!oil.id) return;
                      if (event.shiftKey) window.getSelection()?.removeAllRanges();
                      setSelecting(true);
                      selectRow(oil.id, event.shiftKey);
                    } else {
                      setSelectedOilId(oil.id ?? null);
                    }
                  }}
                  className="m-lot m-bevel-raised min-w-0 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {selecting && oil.id && (
                        <span onClick={(e) => e.stopPropagation()} onClickCapture={(e) => { if (e.shiftKey || e.ctrlKey || e.metaKey) { e.preventDefault(); e.stopPropagation(); if (oil.id) selectRow(oil.id, e.shiftKey); } }}>
                          <SelectionCheck ariaLabel={`Select ${oil.name}`} checked={selected.has(oil.id)} onChange={() => oil.id && selectRow(oil.id)} />
                        </span>
                      )}
                      <OilThumb oil={oil} photos={photos} />
                      <h2 className="min-w-0 truncate text-[18px] font-medium tracking-[-0.01em]" title={oil.name}>
                        <button type="button" className="max-w-full truncate text-bright hover:text-jade">{oil.name}</button>
                      </h2>
                    </div>
                    <IdTag>{money(perMl(oil))}/ml</IdTag>
                  </div>
                  <div className="truncate text-[12px] text-mute">
                    {[oil.internalName, oil.description].filter(Boolean).join(" · ") || "No description"}
                  </div>
                  <div>
                    <div className="num mb-1.5 flex items-center justify-between gap-2 text-[11.5px] text-mute">
                      <span className={!counted ? "" : left <= 0 ? "text-danger" : share <= 0.25 ? "text-warn" : "text-bright"}>
                        {counted ? `${n2(left)} ml left of ${n2(oil.quantity)}` : `${n2(oil.quantity)} ml made`}
                      </span>
                      <span>{money(oil.price)} paid</span>
                    </div>
                    {counted && (
                      <div className="m-bar h-1.5 overflow-hidden rounded-full bg-ink-800">
                        <div className={`h-full rounded-full ${share <= 0.25 ? "m-glow-pip" : "bg-dim"}`} style={{ width: `${share * 100}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="num min-w-0 truncate text-[11.5px] text-mute">
                      {oil.supplier || "Unknown"}
                      {made && <> · <Link href={`/formulas/${made.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-jade">{made.name}</Link></>}
                    </span>
                    {canLabel && (
                      <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Button type="button" onClick={() => setLabelOil(oil)} aria-label={`Print a label for ${oil.name}`}>Label</Button>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          ) : (
          <TableWrap columns="oils" fit tableClassName="!min-w-[680px]">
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
                <SortTh k="name" sort={sort} desc={desc} onSort={toggleSort} leftAccessory={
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
                }>Oil</SortTh>
                <SortTh k="supplier" sort={sort} desc={desc} onSort={toggleSort}>Supplier</SortTh>
                <SortTh k="batch" sort={sort} desc={desc} onSort={toggleSort} align="right">Batch size</SortTh>
                <SortTh k="cost" sort={sort} desc={desc} onSort={toggleSort} align="right">Cost / ml</SortTh>
                {canLabel && <Th align="right"><span className="sr-only">Label</span></Th>}
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((oil, index) => (
                <Tr
                  key={oil.id}
                  className={`group cursor-pointer transition-colors motion-reduce:transition-none hover:bg-ink-900/40 ${selecting ? "select-none" : ""}`}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).tagName.toLowerCase() === "input") return;
                    if (selecting || event.ctrlKey || event.metaKey || event.shiftKey) {
                      if (!oil.id) return;
                      if (event.shiftKey) window.getSelection()?.removeAllRanges();
                      setSelecting(true);
                      selectRow(oil.id, event.shiftKey);
                    } else {
                      setSelectedOilId(oil.id ?? null);
                    }
                  }}
                >
                  {selecting && (
                    <Td onClick={(event) => event.stopPropagation()} className="w-10 text-center">
                      <span onClickCapture={(event) => { if (event.shiftKey || event.ctrlKey || event.metaKey) { event.preventDefault(); event.stopPropagation(); if (oil.id) selectRow(oil.id, event.shiftKey); } }}>
                        <SelectionCheck
                          ariaLabel={`Select ${oil.name}`}
                          checked={selected.has(oil.id as string)}
                          delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                          onChange={() => { if (oil.id) selectRow(oil.id); }}
                        />
                      </span>
                    </Td>
                  )}
                  <Td className="max-w-[320px]">
                    <div className="flex items-center gap-2.5">
                    {!compact && <OilThumb oil={oil} photos={photos} />}
                    <div className="flex min-w-0 flex-col">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14.5px] font-medium leading-[1.3] text-bright transition-colors group-hover:text-jade">
                          {oil.name}
                        </span>
                        {oil.internalName && <span title="Internal name" className="truncate text-[11px] font-normal uppercase text-mute">— {oil.internalName}</span>}
                      </div>
                      <div className="num truncate text-[11.5px] leading-[1.3] text-mute">
                        Total paid: {money(oil.price)}
                      </div>
                      {!compact && (
                        <div className="num truncate text-[11.5px] leading-[1.5] text-mute">
                          {[
                            oil.id && canBottle({ id: oil.id, concentrateOnly: oil.concentrateOnly })
                              ? `${short(remainingOilMl(oil))} of ${short(oil.quantity)} ml left`
                              : `${short(oil.quantity)} ml made`,
                            oil.targetVolume && oil.concentratePercent && `${short(oil.targetVolume)} ml bottles at ${short(oil.concentratePercent)}%`,
                          ].filter(Boolean).join(" · ")}
                        </div>
                      )}
                      {!compact && (() => {
                        const r = recreationOf({ formulaId: oil.formulaId ?? null }, formulas);
                        const made = r && formulas.find((f) => f.id === r.id);
                        return r ? (
                          <Link href={`/formulas/${r.id}`} onClick={(e) => e.stopPropagation()} className="mt-0.5 truncate text-[11px] text-dim hover:text-jade">
                            Recreated by {r.name} · {costMoney(made?.costPerG ?? 0, made?.unpriced ?? 0, { decimals: 2 })}/g
                          </Link>
                        ) : null;
                      })()}
                    </div>
                    </div>
                  </Td>
                  <Td><IdTag>{oil.supplier || "Unknown"}</IdTag></Td>
                  <Td align="right" mono className="text-[12.5px] text-bright">
                    <div>{oil.quantity} ml</div>
                    {(oil.usedQuantity ?? 0) > 0 && (() => {
                      const left = remainingOilMl(oil);
                      return (
                        <div className={`text-[11px] ${left <= 0 ? "text-danger" : left <= oil.quantity * 0.25 ? "text-warn" : "text-mute"}`}>
                          {n2(left)} ml left
                        </div>
                      );
                    })()}
                  </Td>
                  <Td align="right" mono className="text-bright">
                    {money(oil.quantity > 0 ? oil.price / oil.quantity : 0)}
                  </Td>
                  {canLabel && (
                    <Td align="right" onClick={(event) => event.stopPropagation()}>
                      <Button type="button" onClick={() => setLabelOil(oil)} title={`Print a label for ${oil.name}`} aria-label={`Print a label for ${oil.name}`}>
                        Label
                      </Button>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </TableWrap>
          )}
          </PinBar>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-ink-700 pt-3 text-xs">
              <div className="text-mute">
                Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
              </div>
              <div className="flex gap-1">
                <Button variant="default" onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1}>Prev</Button>
                <div className="px-2 py-1.5 text-bright">Page {page} of {totalPages}</div>
                <Button variant="default" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages}>Next</Button>
              </div>
            </div>
          )}
        </section>

        {selecting && selected.size > 0 && (
          <SelectionBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={canDelete ? () => setDeleteIds(Array.from(selected)) : undefined} />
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
              ref={asToast}
              role="status"
              className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-ink-600 bg-ink-900/95 backdrop-blur-md px-4 py-3 shadow-2xl shadow-black/80"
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
                    className="flex items-center gap-1.5 rounded-md bg-jade/15 hover:bg-jade/25 text-jade px-2.5 py-1 text-xs font-semibold border border-jade/30 press disabled:opacity-50"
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
      {importing && <OilImport oils={oils} formulas={formulas} onClose={() => setImporting(false)} />}
      {/* Creation Modal */}
      {creating && (
        <Modal open={true} title="Add Inspired Oil" onClose={closeCreating}>
          {/* onSubmit, not action: React empties the boxes after an action, even one that failed. */}
          <form onSubmit={(e) => { e.preventDefault(); if (!adding) void addOil(new FormData(e.currentTarget)); }}>
            <input type="hidden" name="id" value={creating} />
            <div className="space-y-4 p-4">
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                <input name="name" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Baccarat Clone" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Internal name</label>
                <input name="internalName" maxLength={120} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="Your own label for this oil" />
              </div>
              {can("formulas", "view") && (
                <div>
                  <label htmlFor="new-oil-formula" className="text-[11px] font-medium text-mute mb-1 block">Recreated by formula</label>
                  <select id="new-oil-formula" name="formulaId" defaultValue="" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright">
                    <option value="">None</option>
                    {formulas.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                <input name="supplier" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Luzi" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                <input name="description" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Sweet, amber, floral..." />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Quantity (ml)</label>
                  <input name="quantity" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Price Paid ({shownCode()})</label>
                  <MoneyField name="price" required aria-label={`Price paid in ${shownCode()}`} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
              </div>
              {addError && <p role="alert" className="text-[12px] text-danger">Not saved. Check your connection and try again; what you typed is still here.</p>}
              <div className="pt-2 flex gap-2">
                <Button type="button" className="ml-auto" onClick={closeCreating} disabled={adding}>Cancel</Button>
                <Button variant="primary" size="md" type="submit" disabled={adding}>{adding ? "Saving…" : "Save Oil"}</Button>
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
          photoVersion={photos[selectedOil.id ?? ""]}
          runs={runs.filter((r) => r.inspiredOilId === selectedOil.id)}
          returns={returns}
          ingredients={ingredients}
          formulas={formulas}
          alcoholPrice={alcoholPrice}
          settings={settings}
          onClose={() => setSelectedOilId(null)}
          // Swaps panels rather than stacking dialogs, so one Escape never closes both.
          onPrintLabel={() => {
            setLabelOil(selectedOil);
            setSelectedOilId(null);
          }}
          onDelete={async (id: string) => {
            setSelectedOilId(null);
            setDeleteIds([id]);
          }}
        />
      )}
    </div>
  );
}

function CostingDashboard({
  oil,
  photoVersion,
  runs,
  returns,
  ingredients,
  formulas,
  alcoholPrice,
  onClose,
  onDelete,
  onPrintLabel,
  settings,
}: {
  oil: InspiredOil;
  photoVersion?: number;
  runs: OilRun[];
  returns?: LotReturns;
  formulas: FormulaChoice[];
  onDelete: (id: string) => Promise<void>;
  onPrintLabel: () => void;
  ingredients: IngredientLike[];
  alcoholPrice?: number;
  onClose: () => void;
  settings?: Omit<InspiredOilSettings, "tableRowsPerPage" | "alcoholPricePerG">;
}) {
  const can = useCan();
  const canEdit = can("oils", "edit");
  /** Without the formulas the link cannot be shown or chosen; a saved one is left as it is. */
  const seesFormulas = can("formulas", "view");
  /** An oil a batch made comes with a stand-in name and no description without Production. The server keeps the real ones. */
  const ownsWords = !isBatchOil(oil.id ?? "") || can("production", "view");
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
  const suggestion = canEdit && suggested && (
    <div className="mt-1 text-[11px] text-mute">
      Suggested: <span className="text-dim">{suggested.name}</span>{" "}
      <button type="button" onClick={() => setFormulaId(suggested.id)} className="font-medium text-jade hover:text-bright">
        Use
      </button>
    </div>
  );
  const [supplier, setSupplier] = useState(oil.supplier || "");
  const [description, setDescription] = useState(oil.description || "");
  const savedPhoto = oil.id && photoVersion ? oilPhotoSrc(oil.id, photoVersion) : null;
  const [photo, setPhoto] = useState(savedPhoto);
  const keptPhoto = useRef(savedPhoto);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await downscale(file));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Could not read that picture.");
    }
  };
  const [quantity, setQuantity] = useState(oil.quantity);
  const [price, setPrice] = useState(oil.price);
  /** As last saved here. An amount nobody touched is not sent: the batch that made this oil may have changed it. */
  const kept = useRef({ quantity, price });
  const [isEditingBase, setIsEditingBase] = useState(false);

  const [concentratePercent, setConcentratePercent] = useState(oil.concentratePercent ?? settings?.defaultConcentratePercent ?? 20);
  const [bottleCost, setBottleCost] = useState(oil.bottleCost ?? settings?.defaultBottleCost ?? 0);
  const [boxCost, setBoxCost] = useState(oil.boxCost ?? settings?.defaultBoxCost ?? 0);
  const [laborCost, setLaborCost] = useState(oil.laborCost ?? settings?.defaultLaborCost ?? 0);
  const [overheadPercent, setOverheadPercent] = useState(oil.overheadPercent ?? settings?.defaultOverheadPercent ?? 0);
  const [targetMargin, setTargetMargin] = useState(oil.targetMargin ?? settings?.defaultTargetMargin ?? 50);
  // What is typed. The margin above changes only when this is edited, so an untouched oil keeps its exact price.
  const [profitPercent, setProfitPercent] = useState(() => profitFromMargin(targetMargin));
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

  /** Everything Save Configuration sends: closing asks first while this differs from what is saved. */
  const entered = JSON.stringify([name, internalName, formulaId, supplier, description, photo, quantity, price, targetVolume, concentratePercent, bottleCost, boxCost, laborCost, overheadPercent, targetMargin, additives]);
  const [savedEntry, setSavedEntry] = useState(entered);
  const unsaved = entered !== savedEntry;
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<{ text: string; error: boolean } | null>(null);
  const leave = (go: () => void) => {
    if (saving) return;
    if (!unsaved || confirm(`Close without saving? Your changes to ${oil.name} will be lost.`)) go();
  };

  const saveConfiguration = async () => {
    setSaving(true);
    setSaveNote(null);
    try {
      await sendConfiguration();
      setSavedEntry(entered);
      setIsEditingBase(false);
      setSaveNote({ text: "Saved", error: false });
    } catch (err) {
      setSaveNote({ text: err instanceof Error && err.message.startsWith("The details are saved") ? err.message : "Not saved. Check your connection and try again; your changes are still here.", error: true });
    } finally {
      setSaving(false);
    }
  };

  const sendConfiguration = async () => {
    const fd = new FormData();
    fd.append("id", oil.id ?? "");
    fd.append("name", name);
    fd.append("internalName", internalName);
    if (formulaId !== savedFormulaId.current) fd.append("formulaId", formulaId);
    fd.append("supplier", supplier ?? "");
    fd.append("description", description ?? "");
    if (quantity !== kept.current.quantity) fd.append("quantity", String(quantity));
    if (price !== kept.current.price) fd.append("price", String(price));
    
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
    kept.current = { quantity, price };
    if (oil.id && photo !== keptPhoto.current) {
      const kept = await saveOilPhoto(oil.id, photo).catch(() => ({ ok: false as const, error: "No answer from the app." }));
      if (!kept.ok) throw new Error(`The details are saved, but the photo is not. ${kept.error}`);
      keptPhoto.current = photo;
    }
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

  const additiveMatches = ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase()));

  const materialRows: { key: string; name: string; category: string; pct: number; weight: number; costPerMl: string; lineCost: string; remove?: () => void }[] = [
    { key: "oil", name: `Concentrated Oil (${oil.name})`, category: "Oil (Core)", pct: concentratePercent, weight: oilWeight, costPerMl: costMoney(oilCostPerMl, oilUnpriced ? 1 : 0), lineCost: costMoney(oilLineCost, oilUnpriced ? 1 : 0) },
    ...additiveRows.map((r) => ({ key: `additive-${r.index}`, name: r.ing?.name || "Unknown Material", category: r.ing?.family || "Additive", pct: r.percentage, weight: r.weight, costPerMl: costMoney(r.costPerG, r.unpriced ? 1 : 0), lineCost: costMoney(r.lineCost, r.unpriced ? 1 : 0), remove: canEdit ? () => handleRemoveAdditive(r.index) : undefined })),
    { key: "alcohol", name: "Perfumers Alcohol", category: "Solvent", pct: alcoholPercent, weight: alcoholWeight, costPerMl: money(safeAlcoholPrice), lineCost: money(alcoholLineCost) },
  ];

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
    { item: `Target sell price (${n2(profitPercent)}% profit on cost)`, category: "Price", lineCost: targetSellPrice },
  ];
  const sheetColumns: Column<SheetRow>[] = [
    { key: "item", header: "Ingredient", value: (r) => r.item },
    { key: "category", header: "Category", value: (r) => r.category },
    { key: "pct", header: "%", value: (r) => (r.pct == null ? "" : n2(r.pct)), align: "right" },
    { key: "weight", header: "Weight ml", value: (r) => (r.weight == null ? "" : n2(r.weight)), align: "right" },
    { key: "costPerMl", header: `Cost/ml ${shownCode()}${rateNote()}`, value: (r) => (r.costPerMl == null ? "" : r.unpriced ? "—" : exportAmount(r.costPerMl)), align: "right" },
    { key: "lineCost", header: `Line cost ${shownCode()}`, value: (r) => (r.lineCost == null || r.unpriced ? "—" : exportAmount(r.lineCost)), align: "right" },
  ];

  return (
    <Modal
      open={true}
      onClose={() => leave(onClose)}
      title={name}
      // eslint-disable-next-line @next/next/no-img-element -- a private photo, served by the app itself
      icon={photo && <img src={photo} alt={`Photo of ${name}`} className="h-12 w-12 shrink-0 rounded-[10px] border border-ink-700 bg-white object-contain" />}
      subtitle={`${["Costing", supplier].filter(Boolean).join(" · ")} · Batch cost ${money(price)} for ${quantity} ml${quantity > 0 ? ` · ${money(price / quantity)}/ml` : ""}`}
      width="wide"
      maxHeight="max-h-[max(320px,calc(100dvh-270px))] sm:max-h-[max(320px,calc(100dvh-196px))]"
      footer={
        <div className="flex w-full flex-wrap justify-between gap-2">
          {can("oils", "full") && <Button variant="danger" onClick={() => {
            onDelete(oil.id ?? "");
          }}>Delete Oil</Button>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {saveNote?.error ? (
              <span role="alert" className="max-w-sm text-[12px] text-danger">{saveNote.text}</span>
            ) : unsaved ? (
              <span className="text-[12px] text-warn">Not saved</span>
            ) : (
              saveNote && <span role="status" className="text-[12px] text-bright">{saveNote.text}</span>
            )}
            <ExportMenu rows={sheetRows} columns={sheetColumns} title={`${name} costing`} up />
            {can("labels", "view") && <Button variant="default" onClick={() => leave(onPrintLabel)} title={canEdit ? "Prints what is saved on this oil: save changes first" : undefined}>Print label</Button>}
            <Button variant="default" onClick={() => leave(onClose)}>Close</Button>
            {canEdit && <Button variant="primary" size="md" onClick={saveConfiguration} disabled={saving}>{saving ? "Saving…" : saveNote && !saveNote.error && !unsaved ? "Saved" : "Save Configuration"}</Button>}
          </div>
        </div>
      }
    >
      <div className="px-4 pb-4 sm:px-6">
        {/* The answer: first in the window, and still in view while the numbers below change. */}
        <section aria-label="Result" className="sticky top-0 z-30 border-b border-ink-700 bg-ink-900 pb-4 pt-2">
          <dl className="flex items-end gap-x-4 sm:gap-x-8">
            <div className="mr-auto">
              <dt className="text-[12.5px] text-dim">Target sell price</dt>
              <dd className="text-[23px] leading-tight tracking-[-0.02em] sm:text-[30px] tabular-nums text-bright">{targetSellPrice === null ? "—" : money(targetSellPrice)}</dd>
            </div>
            <div className="text-right">
              <dt className="text-[12.5px] text-dim">Total bottle</dt>
              <dd className="text-[15px] tabular-nums sm:text-[18px] text-bright">{costMoney(totalBottleCost, unpriced)}</dd>
            </div>
            <div className="text-right">
              <dt className="text-[12.5px] text-dim">Gross profit</dt>
              <dd className="text-[15px] tabular-nums sm:text-[18px] text-bright">{targetSellPrice === null ? "—" : money(targetSellPrice - totalBottleCost)}</dd>
            </div>
          </dl>
          {targetSellPrice === null && (
            <p role="status" className="mt-1.5 text-[12px] text-warn">
              {unpriced > 0 ? `${unpriced} unpriced: add the missing ${unpriced === 1 ? "price" : "prices"} to get a sell price.` : "Profit on top of cost must be 0% or more to get a sell price."}
            </p>
          )}
        </section>

        <div className="grid grid-cols-1 gap-x-9 gap-y-7 py-5 md:grid-cols-[232px_minmax(0,1fr)]">
          <section aria-labelledby="costing-inputs" className="min-w-0">
            <h3 id="costing-inputs" className="mb-3 text-[14px] font-medium text-bright">Bottling Production Formula</h3>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-3">
              <CostField label="Volume (ml)" value={targetVolume} onValue={setTargetVolume} />
              <CostField label="Concentrate (%)" value={concentratePercent} onValue={setConcentratePercent} />
              <div className="col-span-2">
                <CostField label="Profit on top of cost (%)" value={profitPercent} onValue={(n) => { setProfitPercent(n); setTargetMargin(marginFromProfit(n)); }} min="0" step="any" aria-describedby="margin-help" />
                <p id="margin-help" className="mt-1.5 text-[11px] text-mute">100% sells the bottle for twice what it costs.</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-x-2.5 gap-y-3">
              <CostField label={`Bottle + cap (${shownCode()})`} value={bottleCost} onValue={setBottleCost} aed />
              <CostField label={`Box + label (${shownCode()})`} value={boxCost} onValue={setBoxCost} aed />
              <CostField label={`Labor (${shownCode()})`} value={laborCost} onValue={setLaborCost} aed />
              <CostField label="Overhead (%)" value={overheadPercent} onValue={setOverheadPercent} />
            </div>
          </section>

          <section aria-labelledby="costing-materials" className="min-w-0">
            <h3 id="costing-materials" className="mb-1 text-[14px] font-medium text-bright">Material Cost Table</h3>
            <TableWrap fit tableClassName="[&_td:nth-child(2)]:!whitespace-normal">
              <thead>
                <tr>
                  <Th className="w-6"><span className="sr-only">Remove</span></Th>
                  <Th>Ingredient</Th>
                  <Th className="max-sm:hidden">Category</Th>
                  <Th align="right">%</Th>
                  <Th align="right" className="max-sm:hidden">Weight (ml)</Th>
                  <Th align="right" className="max-sm:hidden">Cost/ml</Th>
                  <Th align="right">Line cost</Th>
                </tr>
              </thead>
              <tbody>
                {materialRows.map((r) => (
                  <Tr key={r.key}>
                    <Td>
                      {r.remove && (
                        <button type="button" onClick={r.remove} aria-label={`Remove ${r.name}`} title={`Remove ${r.name}`} className="tap relative grid h-6 w-6 place-items-center rounded text-[15px] text-mute hover:text-danger">×</button>
                      )}
                    </Td>
                    <Td className="font-medium text-bright">
                      {r.name}
                      <span className="block text-[11px] font-normal text-mute sm:hidden">{r.category}, {n2(r.weight)} ml at {r.costPerMl}/ml</span>
                    </Td>
                    <Td className="max-sm:hidden">{r.category}</Td>
                    <Td align="right" mono>{n2(r.pct)}</Td>
                    <Td align="right" mono className="max-sm:hidden">{n2(r.weight)}</Td>
                    <Td align="right" mono className="max-sm:hidden">{r.costPerMl}</Td>
                    <Td align="right" mono className="text-bright">{r.lineCost}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>

            {/* How the lines above become the bottle's cost. */}
            <dl className="mt-2 space-y-1.5 px-[5px] text-[12.5px] [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&_dd]:shrink-0 [&_dd]:tabular-nums [&_dd]:text-bright [&_dt]:text-dim">
              <div>
                <dt>Material cost <span className="text-[11.5px] text-mute">Fixed additives {n2(totalAdditivePercent)}%, alcohol {n2(alcoholPercent)}%, {2 + additives.length} ingredients</span></dt>
                <dd>{costMoney(coreMaterialCost, unpriced)}</dd>
              </div>
              <div><dt>Bottle, box and labor</dt><dd>{money(packagingCost)}</dd></div>
              <div><dt>Overhead</dt><dd>{costMoney(overheadCost, overheadPercent > 0 ? unpriced : 0)}</dd></div>
              <div className="border-t border-ink-700 pt-2 font-medium"><dt className="!text-bright">Total bottle</dt><dd>{costMoney(totalBottleCost, unpriced)}</dd></div>
            </dl>

            {canEdit && (
              <div className="mt-6 flex items-end gap-2">
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="additive-search">Search additive</label>
                  <SearchInput
                    id="additive-search"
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
                    showIcon={false}
                  />
                  {!selectedAdditiveId && additiveSearch && (
                    <div className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-48 overflow-y-auto rounded-[10px] border border-ink-700 bg-ink-900 shadow-xl">
                      {additiveMatches.slice(0, 10).map((i) => (
                        <button
                          type="button"
                          key={i.id}
                          onClick={() => { setSelectedAdditiveId(i.id); setAdditiveSearch(""); }}
                          className="flex w-full justify-between gap-3 p-2 text-left text-sm hover:bg-ink-800"
                        >
                          <span className="text-bright">{i.name}</span>
                          <span className="shrink-0 text-mute">{isPriced(i) ? `${money(i.pricePerG ?? 0)}/g` : "unpriced"}</span>
                        </button>
                      ))}
                      {additiveMatches.length === 0 && (
                        <div className="p-2 text-sm text-dim">No materials found. Add to Library first.</div>
                      )}
                    </div>
                  )}
                </div>
                <div className="w-20">
                  <label htmlFor="additive-dose">Dose (%)</label>
                  <input id="additive-dose" type="number" step="0.01" value={additiveDose} onChange={e => setAdditiveDose(e.target.value)} placeholder="1.50" />
                </div>
                <Button onClick={handleAddAdditive}>Add</Button>
              </div>
            )}
            {canEdit && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                <span className="text-mute">Quick select fixatives</span>
                {(settings?.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((f: string) => f.trim()).filter(Boolean).map((f: string) => {
                  // Check if it exists in their library
                  const ing = ingredients.find((i) => i.name.toLowerCase() === f.toLowerCase() || i.name.toLowerCase().includes(f.toLowerCase()));
                  if (!ing) return null;
                  return (
                    <button
                      type="button"
                      key={f}
                      onClick={() => {
                        setSelectedAdditiveId(ing.id);
                        setAdditiveSearch("");
                      }}
                      className="tap relative py-1 text-dim underline decoration-ink-600 underline-offset-4 hover:text-bright"
                    >
                      {ing.name}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {oil.id && canBottle({ id: oil.id, concentrateOnly: oil.concentrateOnly }) ? (
          <OilBottling
            oil={{ id: oil.id, name: oil.name, quantity: oil.quantity, usedQuantity: oil.usedQuantity }}
            runs={runs}
            returns={returns}
            ingredients={ingredients.map((i) => ({ ...i, stockG: i.stockG ?? 0, pricePerG: i.pricePerG ?? 0 }))}
            volumeMl={targetVolume}
            concentratePercent={concentratePercent}
            additives={additives}
          />
        ) : (
          <p className="border-t border-ink-700 py-3.5 text-[12px] text-mute">The batch that made this oil already took its materials from stock.</p>
        )}

        <details className="m-fold">
          <summary>
            <span>Base Oil Identity</span>
            <span className="m-fold-note">{[internalName, supplier].filter(Boolean).join(", ") || "Name, supplier, description, batch"}</span>
          </summary>
          <div className="pb-4">
              {canEdit && (
                <div className="mb-3">
                  {isEditingBase ? (
                    <Button type="button" onClick={saveConfiguration} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
                  ) : (
                    <Button type="button" onClick={() => setIsEditingBase(true)}>Edit details</Button>
                  )}
                </div>
              )}
              {!isEditingBase ? (
                <div className="m-ledger">
                  <div>
                    <span className="text-mute">Name</span>
                    <div className="text-bright font-medium">{name}</div>
                  </div>
                  <div>
                    <span className="text-mute">Internal name</span>
                    <div className="text-bright">{internalName || <span className="text-dim">—</span>}</div>
                  </div>
                  {seesFormulas && (
                    <div>
                      <span className="text-mute">Recreated by</span>
                      <div className="text-bright">{formulas.find((f) => f.id === formulaId)?.name || <span className="text-dim">—</span>}</div>
                      {suggestion}
                    </div>
                  )}
                  <div>
                    <span className="text-mute">Supplier</span>
                    <div className="text-bright">{supplier || <span className="text-dim">—</span>}</div>
                  </div>
                  {ownsWords && (
                    <div>
                      <span className="text-mute">Description</span>
                      <div className="max-w-[65ch] whitespace-pre-line leading-relaxed text-bright">{description || <span className="text-dim">—</span>}</div>
                    </div>
                  )}
                  <div>
                    <span className="text-mute">Batch vol</span>
                    <div className="text-bright">{n2(quantity)} ml</div>
                  </div>
                  {oil.id && canBottle({ id: oil.id, concentrateOnly: oil.concentrateOnly }) && (
                    <div>
                      <span className="text-mute">Remaining</span>
                      <div className={remainingOilMl(oil) <= 0 ? "text-danger" : remainingOilMl(oil) <= oil.quantity * 0.25 ? "text-warn" : "text-bright"}>
                        {n2(remainingOilMl(oil))} ml
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="text-mute">Batch cost</span>
                    <div className="text-bright">{money(price)}</div>
                  </div>
                </div>
              ) : (
                <div
                  className="grid gap-3 sm:grid-cols-2"
                  onPaste={(e) => {
                    const picture = pastedImage(e);
                    if (!picture) return;
                    e.preventDefault();
                    void choosePhoto(picture);
                  }}
                >
                  <div className="flex items-center gap-3 sm:col-span-2">
                    {photo && (
                      // eslint-disable-next-line @next/next/no-img-element -- a private photo, served by the app itself
                      <img src={photo} alt={`Photo of ${name}`} className="h-24 w-24 shrink-0 rounded-[12px] border border-ink-700 bg-white object-contain" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" onClick={() => photoRef.current?.click()}>{photo ? "Change photo" : "Add a photo"}</Button>
                        {photo && <Button type="button" onClick={() => setPhoto(null)}>Remove photo</Button>}
                      </div>
                      <p className={`mt-1.5 text-[12px] ${photoError ? "text-danger" : "text-dim"}`} role={photoError ? "alert" : undefined}>{photoError ?? "You can also paste a copied picture. Your own bottle photo is safest to show customers."}</p>
                      <input
                        ref={photoRef}
                        type="file"
                        accept="image/*"
                        hidden
                        aria-label="Oil photo"
                        onChange={(e) => {
                          void choosePhoto(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  </div>
                  {ownsWords && (
                    <div>
                      <label htmlFor="oil-name">Name</label>
                      <input id="oil-name" value={name} onChange={e => setName(e.target.value)} />
                    </div>
                  )}
                  <div>
                    <label htmlFor="oil-internal">Internal name</label>
                    <input id="oil-internal" value={internalName} onChange={e => setInternalName(e.target.value)} maxLength={120} placeholder="Your own label for this oil" />
                  </div>
                  {seesFormulas && (
                    <div>
                      <label htmlFor="oil-formula">Recreated by formula</label>
                      <select id="oil-formula" name="formulaId" value={formulaId} onChange={e => setFormulaId(e.target.value)}>
                        <option value="">None</option>
                        {formulas.filter((f) => !f.deletedAt).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                      {suggestion}
                    </div>
                  )}
                  <div>
                    <label htmlFor="oil-supplier">Supplier</label>
                    <input id="oil-supplier" value={supplier} onChange={e => setSupplier(e.target.value)} />
                  </div>
                  {ownsWords && (
                    <div className="space-y-3 sm:col-span-2">
                      <PerfumeLookup name={name} supplier={supplier} current={() => descriptionRef.current?.value ?? description} onChange={setDescription} onPhoto={(url) => { setPhotoError(null); setPhoto(url); }} />
                      <div>
                        <label htmlFor="oil-description">Description</label>
                        <textarea id="oil-description" ref={descriptionRef} rows={6} value={description} onChange={e => setDescription(e.target.value)} className="w-full" />
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="oil-quantity">Batch vol (ml)</label>
                      <NumberInput id="oil-quantity" step="0.01" value={quantity} onChange={e => setQuantity(Number(e.target.value))} />
                    </div>
                    <div>
                      <label htmlFor="oil-price">Batch cost ({shownCode()})</label>
                      <MoneyInput id="oil-price" value={price} onValue={(aed) => setPrice(aed || 0)} />
                    </div>
                  </div>
                </div>
              )}
          </div>
        </details>
      </div>
    </Modal>
  );
}

const oilPhotoSrc = (id: string, version: number) => `/api/material-photo/${id}?v=${version}`;

/** An oil's photo beside its name, when it has one. */
function OilThumb({ oil, photos }: { oil: InspiredOil; photos: Record<string, number> }) {
  if (!oil.id || !photos[oil.id]) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a private photo, served by the app itself
  return <img src={oilPhotoSrc(oil.id, photos[oil.id])} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-[8px] border border-ink-700 bg-white object-contain" />;
}

/** One number the costing is worked from. `aed`: a cost, read and typed in the currency on screen. */
function CostField({ label, value, onValue, aed = false, ...rest }: { label: string; value: number; onValue: (n: number) => void; aed?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
  const id = useId();
  const canEdit = useCan()("oils", "edit");
  if (!canEdit)
    return (
      <div className="min-w-0">
        <div className="text-[11px] text-mute">{label}</div>
        <div className="num mt-1 text-[14px] text-bright" data-money={aed || undefined}>{aed ? shownAmount(value) : n2(value)}</div>
      </div>
    );
  return (
    <div className="min-w-0">
      <label htmlFor={id}>{label}</label>
      {aed ? <MoneyInput id={id} value={value} onValue={(n) => onValue(n || 0)} /> : <NumberInput id={id} value={value} onChange={(e) => onValue(Number(e.target.value))} {...rest} />}
    </div>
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
  batch: OilBatch | null;
  formulas: FormulaChoice[];
  settings?: InspiredOilSettings;
  templates: LabelTemplate[];
  assets: AssetInfo[];
  onClose: () => void;
}) {
  const can = useCan();
  const [internalName, setInternalName] = useState(oil.internalName ?? "");
  const [today] = useState(() => new Date());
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
        made: new Date(oil.date ?? today).toLocaleDateString("en-CA"),
        batch,
      }),
    [oil, internalName, batch, formula, settings, today],
  );

  return (
    <LabelPrintDialog
      title={`Labels for ${oil.name}`}
      subtitle={internalName || undefined}
      nameField={
        oil.id && can("oils", "edit") && (
          <InternalNameField
            saved={internalName}
            save={(name) => saveOilInternalName(oil.id!, name)}
            onSaved={setInternalName}
            hint="Saved on this oil, for every label printed from it."
          />
        )
      }
      templates={templates}
      values={values}
      titleSource={values.title ? "the internal name" : "nothing: this oil has no internal name"}
      assets={assets}
      onClose={onClose}
    />
  );
}
