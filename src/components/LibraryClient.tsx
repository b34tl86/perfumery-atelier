"use client";

import { Icon } from "@/components/icons";
import { useState, useMemo, useEffect, useRef } from "react";
import { useBenchPrefs } from "./bench-prefs";
import { printBrand } from "@/lib/brandAssets";
import Link from "next/link";
import { Modal } from "./Modal";
import { OdourProfile, TemporalArcCard } from "./FormulaVisuals";
import { ImportClient } from "./ImportClient";
import { exportRows, type ExportFormat } from "@/lib/export";
import type { Accord, Component, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteFormula, deleteAccord, saveFormula, saveAccord, bulkDelete, restoreItems, convertFormulaToAccord, convertAccordToFormula, saveFormulaMeta } from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  LinkButton,
  Panel,
  PyramidBar,
  SearchInput,
  SelectionCheck,
  StatusTag,
  TableWrap,
  Td,
  Th,
  SortTh,
  Tr,
  UndoToastBottom,
  PageHeader,
} from "./ui";
import { CLASSIFICATIONS, FAMILIES, STATUSES, labelize, n1 } from "@/lib/format";
import { costMoney } from "@/lib/currency";

type Tab = "all" | "formulas" | "accords" | "inspired";
type ItemType = "formula" | "accord" | "inspired";

interface LibraryItem {
  id: string;
  type: ItemType;
  name: string;
  code?: string | null;
  version?: number;
  status?: string;
  classification?: string;
  family?: string;
  brief?: string | null;
  notes?: string | null;
  concentration?: number;
  components: Component[];
  createdAt: Date;
  updatedAt: Date; deletedAt?: Date | null;
  raw: FormulaSummary | Accord;
  analysis: ReturnType<typeof analyseFormula>;
}

function DeleteItem({ item, onDelete }: { item: LibraryItem; onDelete: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onDelete();
      }}
      className="tap flex items-center justify-center w-6 h-6 rounded border border-ink-700 bg-ink-900 text-mute hover:text-danger hover:border-danger/40 transition-colors"
      title={`Delete ${item.name}`}
      aria-label={`Delete ${item.name}`}
    >
      ×
    </button>
  );
}


const EXPORT_COLUMNS = [
  { key: "Type", header: "Type", value: (r: LibraryItem) => r.type },
  { key: "Name", header: "Name", value: (r: LibraryItem) => r.name },
  { key: "Status", header: "Status", value: (r: LibraryItem) => r.status },
  { key: "Version", header: "Version", value: (r: LibraryItem) => r.version },
  { key: "Class", header: "Class", value: (r: LibraryItem) => r.classification },
  { key: "Family", header: "Family", value: (r: LibraryItem) => r.family },
  { key: "Lines", header: "Lines", value: (r: LibraryItem) => r.analysis.lines.length },
  { key: "Cost (AED)", header: "Cost (AED)", value: (r: LibraryItem) => r.analysis.costPerGCompound },
  { key: "Unpriced", header: "Unpriced", value: (r: LibraryItem) => r.analysis.unpriced },
  { key: "Top %", header: "Top %", value: (r: LibraryItem) => r.analysis.pyramid.top },
  { key: "Heart %", header: "Heart %", value: (r: LibraryItem) => r.analysis.pyramid.heart },
  { key: "Base %", header: "Base %", value: (r: LibraryItem) => r.analysis.pyramid.base },
];

type InspiredOilSummary = {
  id: string;
  name: string;
  price: number;
  quantity: number;
};

export function LibraryClient({
  formulas,
  accords,
  inspiredOils,
  ingredients,
  alcoholPricePerG,
  initialTab = "all",
  startNew = false,
  tableRowsPerPage = 25,
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  inspiredOils?: InspiredOilSummary[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  initialTab?: Tab;
  tableRowsPerPage?: number;
  startNew?: boolean;
}) {
  const prefs = useBenchPrefs();
  const [tab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = tableRowsPerPage;
  const [classification, setClassification] = useState("");
  const [family, setFamily] = useState("");
  const [status, setStatus] = useState("");
  const [availability, setAvailability] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState<"formula" | "accord" | null>(startNew ? (initialTab === "accords" ? "accord" : "formula") : null);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);
  const [previewEditing, setPreviewEditing] = useState(false);
  const [previewVisualMode, setPreviewVisualMode] = useState<"odour" | "temporal">("odour");

  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ ids: string[]; message: string; expiresAt: number; count: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!undoToast) return;
    const interval = setInterval(() => setUndoNow(Date.now()), 1000);
    const timeout = setTimeout(() => {
      setUndoToast(null);
    }, Math.max(0, undoToast.expiresAt - Date.now()));
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [undoToast]);

  useEffect(() => () => {
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
  }, []);

  type SortKey = "name" | "status" | "version" | "concentration" | "lines" | "cost" | "ifra" | "updatedAt";
  const [sort, setSort] = useState<SortKey>("updatedAt");
  const [desc, setDesc] = useState(true);

  const toggleSort = (k: SortKey) => {
    if (sort === k) setDesc(!desc);
    else {
      setSort(k);
      setDesc(k === "updatedAt" || k === "cost" || k === "concentration");
    }
  };

  const allItems = [
    ...formulas.map(f => ({...f, type: "formula" as ItemType})), 
    ...accords.map(a => ({...a, type: "accord" as ItemType})),
    ...(inspiredOils || []).map(o => ({...o, type: "inspired" as ItemType, analysis: { lines: [], pyramid: { top: 0, heart: 0, base: 0 }, costPerGCompound: o.price / (o.quantity || 1), unpriced: o.price > 0 ? 0 : 1 } }))
  ];

  const handleBulkDelete = () => {
    if (selected.size === 0) return;
    setDeleteIds(Array.from(selected));
  };

  const handleConfirmDelete = async () => {
    if (!deleteIds || deleteIds.length === 0) return;
    const ids = [...deleteIds];
    setIsDeleting(true);
    try {
      const formulaIds = [];
      const accordIds = [];
      for (const id of ids) {
        const item = allItems.find((i) => i.id === id);
        if (item?.type === "formula") formulaIds.push(id);
        if (item?.type === "accord") accordIds.push(id);
      }
      if (formulaIds.length > 0) await bulkDelete("formulas", formulaIds);
      if (accordIds.length > 0) await bulkDelete("accords", accordIds);

      setUndoToast({
        ids,
        count: ids.length,
        expiresAt: Date.now() + 10000,
        message: `Deleted ${ids.length} item${ids.length === 1 ? "" : "s"}`,
      });
      setUndoNow(Date.now());
      setSelected((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (selected.size <= ids.length) {
        setSelecting(false);
      }
      setDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await restoreItems("formulas", undoToast.ids);
    await restoreItems("accords", undoToast.ids);
    setUndoToast(null);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };


  const items: LibraryItem[] = useMemo(() => {
    const f: LibraryItem[] = formulas.map((f) => ({
      id: f.id,
      type: "formula",
      name: f.name,
      code: f.code,
      version: f.version,
      status: f.status,
      classification: f.classification,
      family: undefined,
      brief: f.brief,
      notes: f.notes,
      concentration: f.concentration,
      components: f.components,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt, deletedAt: f.deletedAt,
      raw: f,
      analysis: analyseFormula(f.components, ingredients, accords, {
        concentration: f.concentration,
        alcoholPricePerG,
      }),
    }));

    const a: LibraryItem[] = accords.map((a) => ({
      id: a.id,
      type: "accord",
      name: a.name,
      classification: a.classification || "Original",
      status: a.status,
      version: a.version,
      family: a.family,
      notes: a.notes,
      components: a.components,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt, deletedAt: (a as any).deletedAt,
      raw: a,
      analysis: analyseFormula(a.components, ingredients, accords, {
        concentration: 100,
        alcoholPricePerG,
      }),
    }));

    return [...f, ...a];
  }, [formulas, accords, ingredients, alcoholPricePerG]);

  const filtered = items.filter((item) => {
    if (item.deletedAt) return false;
    if (tab === "formulas" && item.type !== "formula") return false;
    if (tab === "accords" && item.type !== "accord") return false;

    if (search) {
      const q = search.toLowerCase();
      if (!item.name.toLowerCase().includes(q) && 
          !item.code?.toLowerCase().includes(q) && 
          !item.classification?.toLowerCase().includes(q) &&
          !item.brief?.toLowerCase().includes(q)) {
        return false;
      }
    }

    if (classification && item.classification !== classification) return false;
    if (family && item.family !== family) return false;
    if (status && item.status !== status) return false;
    if (availability && availability !== "all") { if (availability === "missing") return false; /* Mock */ }

    return true;
  });

  const sortedFiltered = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sort) {
        case "name": cmp = a.name.localeCompare(b.name); break;
        case "status": cmp = (a.status || "").localeCompare(b.status || ""); break;
        case "version": cmp = (a.version || 0) - (b.version || 0); break;
        case "concentration": cmp = (a.concentration || 0) - (b.concentration || 0); break;
        case "lines": {
          const aMissing = a.analysis.lines.filter(l => l.ingredient && l.ingredient.stockG <= 0).length + (a.analysis.unresolved?.length || 0);
          const bMissing = b.analysis.lines.filter(l => l.ingredient && l.ingredient.stockG <= 0).length + (b.analysis.unresolved?.length || 0);
          cmp = -(aMissing - bMissing) || a.analysis.lines.length - b.analysis.lines.length;
          break;
        }
        case "cost": cmp = a.analysis.costPerGCompound - b.analysis.costPerGCompound; break;
        case "ifra": 
          cmp = a.analysis.ifra.filter(x => x.ratio > 1).length - b.analysis.ifra.filter(x => x.ratio > 1).length; 
          break;
        case "updatedAt": cmp = a.updatedAt.getTime() - b.updatedAt.getTime(); break;
      }
      return desc ? -cmp : cmp;
    });
  }, [filtered, sort, desc]);

  const renderCreateForm = () => {
    if (creating === "formula") {
      return (
        <form action={saveFormula} className="grid grid-cols-2 gap-2.5 bg-ink-950 border-b border-ink-800 p-4 sm:grid-cols-6">
          <input type="hidden" name="components" value="[]" />
          <input type="hidden" name="version" value="1" />
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">New Formula Name</label>
            <input name="name" required autoFocus placeholder="Fougère Study" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-mute block mb-1">Code</label>
            <input name="code" placeholder="FG-01" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-mute block mb-1">Class</label>
            <select name="classification" defaultValue="Original" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-mute block mb-1">Status</label>
            <select name="status" defaultValue="concept" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-mute block mb-1">Conc %</label>
            <input type="number" step="0.5" name="concentration" defaultValue={20} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright" />
          </div>
          <div className="col-span-2 sm:col-span-6 flex gap-2 pt-1">
            <Button type="submit" variant="primary">Create formula</Button>
            <Button type="button" onClick={() => setCreating(null)}>Cancel</Button>
          </div>
        </form>
      );
    }
        if (creating === "accord") {
      return (
        <form action={saveAccord} className="grid grid-cols-2 gap-2.5 bg-ink-950 border-b border-ink-800 p-4 sm:grid-cols-6">
          <input type="hidden" name="components" value="[]" />
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">New Accord Name</label>
            <input name="name" required autoFocus placeholder="New Accord" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright" />
          </div>
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">Family</label>
            <select name="family" defaultValue="woody" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {FAMILIES.map((f) => <option key={f} value={f}>{labelize(f)}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">Class</label>
            <select name="classification" defaultValue="Original" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-6 flex gap-2 pt-1">
            <Button type="submit" variant="primary">Create accord</Button>
            <Button type="button" onClick={() => setCreating(null)}>Cancel</Button>
          </div>
        </form>
      );
    }
    return null;
  };

  
  const runExport = (format: ExportFormat) => {
    exportRows(format, filtered, EXPORT_COLUMNS, `${tab}-export`, printBrand(prefs, location.origin));
  };


  const picked = selecting ? sortedFiltered.filter((r) => selected.has(r.id)) : [];
  const allShown = sortedFiltered.length > 0 && picked.length === sortedFiltered.length;

  const totalPages = Math.ceil(sortedFiltered.length / PAGE_SIZE);
  const paginatedRows = sortedFiltered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleAllShown = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShown) sortedFiltered.forEach((r) => next.delete(r.id));
      else sortedFiltered.forEach((r) => next.add(r.id));
      return next;
    });
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const filtering = Boolean(search || classification || status);

  return (
    <div className="space-y-4">
      <PageHeader
        title={tab === "accords" ? "Accords" : tab === "formulas" ? "Formulas" : "Library"}
        meta={filtering ? `${filtered.length} matching` : filtered.length}
        actions={
          <>
            {selecting && (
              <span className="flex items-center gap-1.5 text-[11px] text-mute mr-2">
                <span className="num text-jade">{picked.length}</span> selected
              </span>
            )}

            
            <div className="relative group">
              <Button size="md" className="flex items-center gap-1.5">
                Import / Export ▾
              </Button>
              
              <div className="absolute right-0 top-full mt-1 w-48 bg-ink-900 border border-ink-700 rounded-md shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20 flex flex-col py-1">
                <div className="px-3 py-1.5 text-[11px] font-medium text-mute font-semibold tracking-wider">Import</div>
                                <button onClick={() => setImporting(true)} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">From CSV / TXT...</button>
                <button onClick={() => setImporting(true)} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">Import from image</button>
                <button onClick={() => setImporting(true)} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">Import from PDF</button>
                <div className="my-1 border-t border-ink-700"></div>
                <div className="px-3 py-1.5 text-[11px] font-medium text-mute font-semibold tracking-wider">Export</div>
                <button onClick={() => runExport("csv")} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">To CSV</button>
                <button onClick={() => runExport("txt")} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">To TXT</button>
                <button onClick={() => runExport("md")} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">To Markdown</button>
                <button onClick={() => runExport("pdf")} className="text-left px-3 py-1.5 text-[11px] hover:bg-ink-800 text-ink-300 hover:text-bright">To PDF</button>
              </div>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => setCreating(creating ? null : (tab === "accords" ? "accord" : "formula"))}
            >
              {creating ? "Cancel" : (tab === "accords" ? "+ New accord" : "+ New formula")}
            </Button>
          </>
        }
      />
      <Panel>
        <div className="m-toolbar-well m-3 flex flex-wrap items-end gap-2.5 p-3">
          <div className="min-w-[180px] flex-1">
            <label>Search</label>
            <SearchInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearch("");
                setPage(1);
              }}
              placeholder={`Search ${tab}...`}
            />
          </div>
          {tab === "formulas" && (
            <div className="w-32">
              <label>Classes</label>
              <select value={classification} onChange={(e) => {
                setClassification(e.target.value);
                setPage(1);
              }}>
                <option value="">All</option>
                {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          )}
          {tab === "accords" && (
            <>
              <div className="w-32">
                <label>Classes</label>
                <select value={classification} onChange={(e) => {
                  setClassification(e.target.value);
                  setPage(1);
                }}>
                  <option value="">All</option>
                  {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="w-32">
                <label>Families</label>
                <select value={family} onChange={(e) => {
                  setFamily(e.target.value);
                  setPage(1);
                }}>
                  <option value="">All</option>
                  {FAMILIES.map((f) => <option key={f} value={f}>{labelize(f)}</option>)}
                </select>
              </div>
            </>
          )}
          <div className="w-32">
            <label>Status</label>
            <select value={status} onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}>
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
            </select>
          </div>
          <div className="w-36">
            <label>Availability</label>
            <select value={availability} onChange={(e) => {
              setAvailability(e.target.value);
              setPage(1);
            }}>
              <option value="">All</option>
              <option value="ready">Ready</option>
              <option value="missing">Missing materials</option>
              <option value="partial">Partial availability</option>
            </select>
          </div>
          <div className="m-seg ml-auto" role="group" aria-label="View mode">
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={viewMode === "list" ? "m-bevel-raised font-medium !text-bright" : ""}
            >
              List
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
              className={viewMode === "cards" ? "m-bevel-raised font-medium !text-bright" : ""}
            >
              Cards
            </button>
          </div>

        </div>

        
        {creating && renderCreateForm()}

        {filtered.length === 0 ? (
          <Empty>No items match your criteria.</Empty>
        ) : viewMode === "cards" ? (
          <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {paginatedRows.map((r) => {
              const breaches = r.analysis.ifra.filter((x) => x.ratio > 1).length;
              return (
                <article
                  key={r.id}
                  onClick={() => setPreviewItem(r)}
                  className="ov-card cursor-pointer space-y-3 p-5 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="m-bevel-raised grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-dim">
                        <Icon name={r.type === "formula" ? "formulas" : "accords"} />
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/${r.type}s/${r.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block truncate text-[15px] font-medium text-bright hover:text-jade"
                        >
                          {r.name}
                        </Link>
                        <div className="num text-[11px] text-mute">
                          {r.version ? `v${r.version} · ` : ""}
                          {r.analysis.lines.length} lines
                          {r.concentration ? ` · ${n1(r.concentration)}%` : ""}
                        </div>
                      </div>
                    </div>
                    {r.status && <StatusTag status={r.status} />}
                  </div>
                  {(r.brief || r.notes) && (
                    <p className="line-clamp-2 text-[12.5px] leading-snug text-dim">{r.brief || r.notes}</p>
                  )}
                  <PyramidBar pyramid={r.analysis.pyramid} height={5} />
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11.5px]">
                    <span className="num text-bright">
                      {costMoney(r.analysis.costPerGCompound, r.analysis.unpriced, { decimals: 3 })}/g
                    </span>
                    <span className={breaches > 0 ? "num text-danger" : "text-mute"}>
                      {breaches > 0 ? `${breaches} IFRA over` : new Date(r.updatedAt).toISOString().split("T")[0]}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                  <Th align="center" className="w-8 shrink-0">
                    <SelectionCheck
                      checked={allShown}
                      indeterminate={picked.length > 0 && !allShown}
                      onChange={toggleAllShown}
                      ariaLabel={allShown ? "Clear selection" : "Select every item shown"}
                    />
                  </Th>
                )}
                <SortTh
                  k="name"
                  sort={sort}
                  desc={desc}
                  onSort={toggleSort}
                  leftAccessory={
                    <button
                      type="button"
                      onClick={() => {
                        setSelecting((v) => !v);
                        setSelected(new Set());
                      }}
                      disabled={sortedFiltered.length === 0}
                      title={selecting ? "Done selecting" : "Select rows"}
                      className={`tap flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-50 ${
                        selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                      </svg>
                    </button>
                  }
                >
                  {tab === "accords" ? "Accord" : tab === "formulas" ? "Formula" : "Item"}
                </SortTh>
                <SortTh k="status" sort={sort} desc={desc} onSort={toggleSort}>Status</SortTh>
                <SortTh k="version" sort={sort} desc={desc} onSort={toggleSort} align="right">Ver</SortTh>
                <SortTh k="concentration" sort={sort} desc={desc} onSort={toggleSort} align="right">Conc %</SortTh>
                <SortTh k="lines" sort={sort} desc={desc} onSort={toggleSort} align="right">Lines</SortTh>
                <Th>Structure T / H / B</Th>
                <SortTh k="cost" sort={sort} desc={desc} onSort={toggleSort} align="right">AED/g cpd</SortTh>
                <SortTh k="ifra" sort={sort} desc={desc} onSort={toggleSort} align="right">IFRA</SortTh>
                <SortTh k="updatedAt" sort={sort} desc={desc} onSort={toggleSort}>Updated</SortTh>
                <Th />
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((r, index) => {
                const breaches = r.analysis.ifra.filter((x) => x.ratio > 1).length;
                return (
                  <Tr 
                    key={r.id}
                    onClick={() => setPreviewItem(r)}
                    className={`group cursor-pointer hover:bg-ink-900/40 transition-colors ${selecting ? "select-none" : ""}`}
                  >
                    {selecting && (
                      <Td align="center" className="w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <SelectionCheck
                          checked={selected.has(r.id)}
                          delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                          onChange={() => toggleOne(r.id)}
                          ariaLabel={`Select ${r.name}`}
                        />
                      </Td>
                    )}
                    <Td className="max-w-[320px]">
                      <div className="flex items-center gap-3">
                      <span className="m-bevel-raised grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-dim"><Icon name={r.type === "formula" ? "formulas" : "accords"} /></span>
                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/${r.type}s/${r.id}`}
                            className="font-medium text-bright hover:text-jade transition-colors truncate"
                          >
                            {r.name}
                          </Link>
                          {r.code && <span className="num text-[11px] text-mute">{r.code}</span>}
                          {tab === "all" && (
                            <span className={`text-[11px] px-1 py-0.5 rounded border font-medium ${r.type === 'formula' ? 'text-jade border-jade-dim bg-jade-muted' : 'text-top border-top/30 bg-top/10'}`}>
                              {r.type === 'formula' ? 'F' : 'A'}
                            </span>
                          )}
                        </div>
                        {(r.brief || r.notes) && (
                          <div className="text-[11px] text-mute truncate mt-0.5 leading-snug">
                            {r.brief || r.notes}
                          </div>
                        )}
                      </div>
                      </div>
                    </Td>
                    <Td>
                      {r.status ? <StatusTag status={r.status} /> : <span className="text-mute">—</span>}
                    </Td>
                    <Td align="right" mono className="text-bright">{r.version || <span className="text-mute">—</span>}</Td>
                    <Td align="right" mono className="text-bright">{r.concentration ? n1(r.concentration) : <span className="text-mute">—</span>}</Td>
                    <Td align="right" mono className="text-bright">
                      {r.analysis.lines.length + (r.analysis.unresolved?.length || 0)}
                      {(() => {
                        const missing = r.analysis.lines.filter(l => l.ingredient && l.ingredient.stockG <= 0).length + (r.analysis.unresolved?.length || 0);
                        return missing > 0 ? (
                          <><span className="text-mute/50">/</span><span className="text-danger">{missing}</span></>
                        ) : (
                          <span className="text-mute/50">/0</span>
                        );
                      })()}
                    </Td>
                    <Td className="w-40">
                      <div className="flex flex-col gap-1">
                        <PyramidBar pyramid={r.analysis.pyramid} height={4} />
                        <div className="num flex gap-1.5 text-[11px] text-mute">
                          <span>{n1(r.analysis.pyramid.top)}</span>
                          <span className="text-mute/40">/</span>
                          <span>{n1(r.analysis.pyramid.heart)}</span>
                          <span className="text-mute/40">/</span>
                          <span>{n1(r.analysis.pyramid.base)}</span>
                        </div>
                      </div>
                    </Td>
                    <Td align="right" mono>
                      <span className="text-bright">{costMoney(r.analysis.costPerGCompound, r.analysis.unpriced, { decimals: 3 })}</span>
                    </Td>
                    <Td align="right">
                      {breaches > 0 ? (
                        <span className="num text-danger text-[11px]">{breaches} over</span>
                      ) : (
                        <span className="text-mute">—</span>
                      )}
                    </Td>
                    <Td className="num text-[11px] text-mute">
                      {new Date(r.updatedAt).toISOString().split('T')[0]}
                    </Td>
                    <Td align="right">
                      <DeleteItem item={r} onDelete={() => setDeleteIds([r.id])} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-700 px-3 py-2 text-xs">
            <div className="text-mute">
              Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
            </div>
            <div className="flex gap-1">
              <Button variant="default" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Prev</Button>
              <div className="px-2 py-1.5 text-bright">Page {page} of {totalPages}</div>
              <Button variant="default" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</Button>
            </div>
          </div>
        )}
      </Panel>

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={Boolean(deleteIds && deleteIds.length > 0)}
        count={deleteIds?.length ?? 0}
        itemName="item"
        onCancel={() => setDeleteIds(null)}
        onConfirm={handleConfirmDelete}
        loading={isDeleting}
      />

      {selecting && selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50">
          <span className="text-sm font-medium text-bright">{selected.size} selected</span>
          <div className="flex gap-2">
            <Button variant="danger" onClick={handleBulkDelete}>Delete</Button>
            <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}

      {/* Preview Drawer */}
      
      {/* Import Modal */}
      <Modal open={importing} onClose={() => setImporting(false)} title="Import" width="xl" requireExplicitClose={true}>
        <ImportClient ingredients={ingredients} onClose={() => setImporting(false)} />
      </Modal>

      {previewItem && (
        <div className="fixed inset-y-0 right-0 w-[400px] bg-ink-950 border-l border-ink-800 shadow-2xl flex flex-col z-50 animate-in slide-in-from-right-8 duration-200">
          <div className="px-5 py-4 border-b border-ink-800 flex items-center justify-between bg-ink-950">
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center justify-center w-8 h-8 rounded text-[11px] font-bold ${
                previewItem.type === "formula" ? "bg-jade-muted text-jade border border-jade/20" : "bg-jade/10 text-jade border border-jade/20"
              }`}>
                {previewItem.type === "formula" ? "F" : "A"}
              </span>
              <div>
                <h2 className="font-semibold text-bright text-base">{previewItem.name}</h2>
                <div className="flex gap-2 text-[11px] text-mute mt-0.5 font-mono">
                  {previewItem.code && <span>{previewItem.code}</span>}
                  {previewItem.version && <span>v{previewItem.version}</span>}
                </div>
              </div>
            </div>
            <button onClick={() => setPreviewItem(null)} className="text-mute hover:text-bright p-1 text-lg leading-none transition-colors">×</button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
            
            {/* Meta */}
            {previewEditing ? (
              <form action={async (formData: FormData) => {
                if (previewItem.type === "formula") {
                  await saveFormulaMeta(formData);
                } else if (previewItem.type === "accord") {
                  formData.append("components", JSON.stringify(previewItem.raw.components));
                  await saveAccord(formData);
                }
                setPreviewEditing(false);
              }} className="space-y-4">
                <input type="hidden" name="id" value={previewItem.id} />
                {previewItem.type === "formula" && <input type="hidden" name="concentration" value={previewItem.concentration || ""} />}
                
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-mute tracking-wider">Name</label>
                  <input type="text" name="name" defaultValue={previewItem.name} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm focus:outline-none focus:border-ink-500" required />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-mute tracking-wider">Class</label>
                    <select name="classification" defaultValue={previewItem.classification || ""} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm focus:outline-none focus:border-ink-500">
                      <option value="">—</option>
                      {CLASSIFICATIONS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-mute tracking-wider">Status</label>
                    <select name="status" defaultValue={previewItem.status || ""} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm focus:outline-none focus:border-ink-500">
                      <option value="">—</option>
                      {STATUSES.map(s => <option key={s} value={s}>{labelize(s)}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-mute tracking-wider">{previewItem.type === "formula" ? "Brief" : "Notes"}</label>
                  <textarea name={previewItem.type === "formula" ? "brief" : "notes"} defaultValue={previewItem.type === "formula" ? (previewItem.brief || "") : (previewItem.notes || "")} rows={3} className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm focus:outline-none focus:border-ink-500" />
                </div>

                <div className="flex gap-2 pt-2">
                  <Button type="submit" variant="primary" className="flex-1 justify-center">Save Details</Button>
                  <Button type="button" onClick={() => setPreviewEditing(false)} className="flex-1 justify-center">Cancel</Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 gap-4 group relative">
                <div>
                  <span className="block text-[11px] font-medium text-mute tracking-wider mb-1">Class</span>
                  <span className="text-bright">{previewItem.classification || "—"}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-mute tracking-wider mb-1">Status</span>
                  <span className="text-bright">{previewItem.status ? labelize(previewItem.status) : "—"}</span>
                </div>
                <div className="col-span-2">
                  <span className="block text-[11px] font-medium text-mute tracking-wider mb-1">Brief / Notes</span>
                  <span className="text-dim leading-relaxed">{previewItem.brief || previewItem.notes || "—"}</span>
                </div>
                <button 
                  onClick={() => setPreviewEditing(true)}
                  className="absolute -top-1 -right-1 text-[11px] bg-ink-800 hover:bg-ink-700 text-mute hover:text-bright px-2 py-1 rounded border border-ink-700 transition-colors"
                >
                  Edit Details
                </button>
              </div>
            )}

            <div className="w-full h-px bg-ink-800"></div>

            {/* Stats */}
            <div>
              <span className="block text-[11px] font-medium text-mute tracking-wider mb-3">Composition Overview</span>
              <div className="mb-4 bg-ink-900 border border-ink-800 p-3 rounded">
                <PyramidBar pyramid={previewItem.analysis.pyramid} height={8} />
                <div className="flex justify-between text-[11px] text-mute mt-2 font-mono">
                  <span>Top: {n1(previewItem.analysis.pyramid.top)}%</span>
                  <span>Heart: {n1(previewItem.analysis.pyramid.heart)}%</span>
                  <span>Base: {n1(previewItem.analysis.pyramid.base)}%</span>
                </div>
              </div>
              <div className="flex items-center justify-between mb-3 mt-4">
                <span className="block text-[11px] font-medium text-mute tracking-wider">Visual Analysis</span>
                <div className="flex bg-ink-900 border border-ink-800 rounded overflow-hidden">
                  <button 
                    type="button"
                    onClick={() => setPreviewVisualMode("odour")}
                    className={`px-3 py-1 text-[11px] font-medium transition-colors ${previewVisualMode === "odour" ? "bg-ink-700 text-bright" : "text-mute hover:text-bright"}`}
                  >
                    Odour Profile
                  </button>
                  <button 
                    type="button"
                    onClick={() => setPreviewVisualMode("temporal")}
                    className={`px-3 py-1 text-[11px] font-medium transition-colors ${previewVisualMode === "temporal" ? "bg-ink-700 text-bright" : "text-mute hover:text-bright"}`}
                  >
                    Temporal Arc
                  </button>
                </div>
              </div>

              <div className="mb-4">
                {previewVisualMode === "odour" ? (
                  <div className="bg-ink-900 border border-ink-800 rounded">
                    <OdourProfile families={previewItem.analysis.families} />
                  </div>
                ) : (
                  <TemporalArcCard analysis={previewItem.analysis} />
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="block text-[11px] font-medium text-mute tracking-wider mb-1">Total Lines</span>
                  <span className="text-bright font-mono text-lg">{previewItem.analysis.lines.length}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-mute tracking-wider mb-1">Cost / g</span>
                  <div className="font-mono text-lg text-bright">
                    {costMoney(previewItem.analysis.costPerGCompound, previewItem.analysis.unpriced, { decimals: 3 })}
                  </div>
                </div>
              </div>
            </div>

            <div className="w-full h-px bg-ink-800"></div>

            {/* Quick Actions */}
            <div>
              <span className="block text-[11px] font-medium text-mute tracking-wider mb-2">Actions</span>
              <div className="flex flex-col -space-y-px">
                <Link 
                  href={`/${previewItem.type}s/${previewItem.id}`}
                  className="flex items-center relative justify-center h-8 px-3 text-xs font-medium rounded-none rounded-t-md focus:z-10 bg-ink-900 border border-ink-700 text-bright hover:bg-ink-800 transition-colors"
                >
                  Edit on Bench
                </Link>
                
                {previewItem.type === "formula" ? (
                  <form action={convertFormulaToAccord} className="flex flex-col m-0" onSubmit={() => setPreviewItem(null)}>
                    <input type="hidden" name="id" value={previewItem.id} />
                    <Button type="submit" className="relative justify-center rounded-none focus:z-10 w-full">Convert to Accord</Button>
                  </form>
                ) : (
                  <form action={convertAccordToFormula} className="flex flex-col m-0" onSubmit={() => setPreviewItem(null)}>
                    <input type="hidden" name="id" value={previewItem.id} />
                    <Button type="submit" className="relative justify-center rounded-none focus:z-10 w-full">Convert to Formula</Button>
                  </form>
                )}

                <Button className="relative justify-center rounded-none focus:z-10">Duplicate</Button>
                
                <Button
                  type="button"
                  className="relative justify-center rounded-none rounded-b-md text-danger hover:bg-danger/10 hover:border-danger/30 hover:z-10 w-full"
                  onClick={() => {
                    const id = previewItem.id;
                    setPreviewItem(null);
                    setDeleteIds([id]);
                  }}
                >
                  Archive
                </Button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
