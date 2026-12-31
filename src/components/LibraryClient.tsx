"use client";

import { FamilyTile, Icon } from "@/components/icons";
import { useState, useMemo, useEffect, useRef } from "react";
import { asDrawer } from "@/lib/motion";
import { clickRow } from "@/lib/deletedItems";
import Link from "next/link";
import { OdourProfile, TemporalArcCard } from "./FormulaVisuals";
import { ImportClient } from "./ImportClient";
import { ExportMenu } from "./ExportMenu";
import { useCan } from "./bench-prefs";
import type { Accord, Component, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteFormula, deleteAccord, saveFormula, saveAccord, bulkDelete, restoreItems, convertFormulaToAccord, convertAccordToFormula, bulkConvertFormulasToAccords, bulkConvertAccordsToFormulas, duplicateItem, saveFormulaMeta } from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  IdTag,
  IfraChip,
  LinkButton,
  PageHeader,
  PyramidBar,
  SearchInput,
  SelectionCheck,
  SortField,
  SortTh,
  Stat,
  TableWrap,
  Td,
  Th,
  ToolField,
  Tr,
  SelectionBar,
  UndoToastBottom,
  Tag,
  ViewSwitch,
  type ViewMode,
} from "./ui";
import { PinBar } from "./PinBar";
import { LIST_VIEWS, useCompactRows, useLastView } from "./compact-rows-store";
import { usePageSize } from "./paging";
import { CLASSIFICATIONS, STATUSES, ago, labelize, n1 } from "@/lib/format";
import { materialCount } from "@/lib/formulaHealth";
import { familyNames } from "@/lib/materialLists";
import { costMoney, rateNote, shownAmount, shownCode, toShown } from "@/lib/currency";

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

const moduleFor = (type: ItemType) => (type === "accord" ? "accords" : "formulas");

const missingOf = (r: LibraryItem) => materialCount(r.analysis).missing;
/** "11/3": eleven materials, three of them missing. */
function MaterialCount({ item }: { item: LibraryItem }) {
  const { all, missing } = materialCount(item.analysis);
  const words = `${all} ${all === 1 ? "material" : "materials"}, ${missing} missing`;
  return <span role="img" aria-label={words} title={words} className="num whitespace-nowrap"><span className="text-bright">{all}</span><span className="text-mute">/</span><span className={missing ? "text-danger" : "text-mute"}>{missing}</span></span>;
}
/** The tightest IFRA limit it meets, as a share of that limit. */
const ratioOf = (r: LibraryItem) => (r.analysis.ifra.length ? Math.max(...r.analysis.ifra.map((x) => x.ratio)) : null);

function FormulaFigures({ items, summary }: { items: LibraryItem[]; summary?: { newThisMonth: number; /** Null for somebody who may not see Production. */ macerating: number | null; nextReadyDays: number | null } }) {
  const ratios = items.map(ratioOf);
  const over = ratios.filter((x) => x !== null && x > 1).length;
  const unchecked = ratios.filter((x) => x === null).length;
  const priced = items.filter((i) => i.analysis.unpriced === 0 && i.analysis.costPerGCompound > 0);
  const average = priced.reduce((s, i) => s + i.analysis.costPerGCompound, 0) / (priced.length || 1);
  return (
    <div className="m-kpis">
      <Stat label="Live formulas" value={items.length} sub={summary && `${summary.newThisMonth} new this month`} />
      <Stat
        label="Within IFRA"
        value={<>{items.length - over - unchecked}<span className="text-[20px] text-mute"> / {items.length}</span></>}
        sub={over ? <span className="text-danger">{over} over a limit</span> : unchecked ? `${unchecked} not checked` : "all checked"}
      />
      <Stat label="Avg cost / g" value={priced.length ? <span data-money>{shownAmount(average)}</span> : "—"} sub={`${shownCode()}, over the ${priced.length} fully priced`} />
      {summary && summary.macerating !== null && (
        <Stat label="In maceration" value={summary.macerating} sub={summary.nextReadyDays === null ? "nothing resting" : `next ready in ${summary.nextReadyDays}d`} />
      )}
    </div>
  );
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
  { key: "cost", get header() { return `Cost/g (${shownCode()})${rateNote()}`; }, value: (r: LibraryItem) => toShown(r.analysis.costPerGCompound) },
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
  summary,
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  inspiredOils?: InspiredOilSummary[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  initialTab?: Tab;
  tableRowsPerPage?: number;
  startNew?: boolean;
  /** What the page read from the clock and the batches, for the figures over the formulas. */
  summary?: { newThisMonth: number; /** Null for somebody who may not see Production. */ macerating: number | null; nextReadyDays: number | null };
}) {
  const can = useCan();
  /** Moving takes an item out of one list, which is a delete, and puts it in the other. */
  const canMove = (type: ItemType) => (type === "accord" ? can("accords", "full") && can("formulas", "edit") : can("formulas", "full") && can("accords", "edit"));
  const canUndoMove = can("formulas", "full") && can("accords", "full");
  /** The list on this page. */
  const own = initialTab === "accords" ? "accords" : "formulas";
  const canEdit = can(own, "edit");
  const canDelete = can(own, "full");
  const [tab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState("");
  const [wantedPage, setPage] = useState(1);
  const [classification, setClassification] = useState("");
  const [family, setFamily] = useState("");
  const [status, setStatus] = useState("");
  const [availability, setAvailability] = useState("");
  const [compact, setCompactRows] = useCompactRows(initialTab === "accords" ? "accords" : "formulas", true);
  const [viewMode, setViewMode] = useLastView<ViewMode>(initialTab === "accords" ? "accords" : "formulas", LIST_VIEWS, initialTab === "accords" ? "cards" : "list");
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState<"formula" | "accord" | null>(startNew && canEdit ? (initialTab === "accords" ? "accord" : "formula") : null);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);
  const [previewEditing, setPreviewEditing] = useState(false);
  const [previewRefused, setPreviewRefused] = useState<{ item: LibraryItem; error: string } | null>(null);
  const [previewVisualMode, setPreviewVisualMode] = useState<"odour" | "temporal">("odour");

  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ ids: string[]; message: string; expiresAt: number; count: number; undo?: () => Promise<void> } | null>(null);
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

  type SortKey = "name" | "family" | "status" | "version" | "concentration" | "lines" | "cost" | "ifra" | "updatedAt";
  const [sort, setSort] = useState<SortKey>(initialTab === "accords" ? "name" : "updatedAt");
  const [desc, setDesc] = useState(initialTab !== "accords");

  const toggleSort = (k: SortKey) => {
    if (sort === k) setDesc(!desc);
    else {
      setSort(k);
      setDesc(k === "updatedAt" || k === "cost" || k === "concentration" || k === "lines");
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
      const formulaIds: string[] = [];
      const accordIds: string[] = [];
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
        // Only the kinds that were deleted: asking for the other needs access to it.
        undo: async () => {
          if (formulaIds.length > 0) await restoreItems("formulas", formulaIds);
          if (accordIds.length > 0) await restoreItems("accords", accordIds);
        },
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
    if (!undoToast?.undo) return;
    await undoToast.undo();
    setUndoToast(null);
  };

  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState(false);
  const pickedOf = (type: ItemType) => allItems.filter((i) => i.type === type && selected.has(i.id)).map((i) => i.id);

  const handleMove = async (from: "formulas" | "accords") => {
    const to = from === "formulas" ? "accords" : "formulas";
    const ids = pickedOf(from === "formulas" ? "formula" : "accord");
    if (moving || ids.length === 0) return;
    setMoving(true);
    setMoveError(false);
    try {
      const moved = await (from === "formulas" ? bulkConvertFormulasToAccords : bulkConvertAccordsToFormulas)(ids);
      const at = new Date().getTime();
      setUndoToast({
        ids: moved.map((m) => m.id),
        count: moved.length,
        expiresAt: at + 10000,
        message: `Moved ${moved.length} to ${to}`,
        undo: !canUndoMove ? undefined : async () => {
          await restoreItems(from, moved.map((m) => m.id));
          await bulkDelete(to, moved.map((m) => m.newId));
        },
      });
      setUndoNow(at);
      const left = new Set([...selected].filter((id) => !ids.includes(id)));
      setSelected(left);
      if (left.size === 0) setSelecting(false);
    } catch {
      setMoveError(true);
    } finally {
      setMoving(false);
    }
  };

  // Ctrl/Shift multi-select, the same as Materials: Ctrl toggles one, Shift takes
  // the range from the last pick, in the order shown.
  const lastPicked = useRef<string | null>(null);
  const pickRow = (id: string, shift = false) => {
    const last = lastPicked.current && selected.has(lastPicked.current) ? lastPicked.current : null;
    setSelected(clickRow(sortedFiltered.map((r) => r.id), selected, id, last, shift));
    if (!shift || !last) lastPicked.current = id;
  };
  /** True when the click was a selection (selecting mode, or a modifier held); the row then does not open. */
  const selectClick = (id: string, e: React.MouseEvent): boolean => {
    if (!(selecting || e.ctrlKey || e.metaKey || e.shiftKey)) return false;
    if (e.shiftKey) window.getSelection()?.removeAllRanges();
    setSelecting(true);
    pickRow(id, e.shiftKey);
    return true;
  };
  /** The tick box (capture phase, the same as Materials): a modifier click ranges/toggles here; a plain click falls through to the box's own onChange. */
  const pickBox = (id: string) => (e: React.MouseEvent) => {
    if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
    pickRow(id, e.shiftKey);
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
        case "family": cmp = (a.family || "").localeCompare(b.family || ""); break;
        case "status": cmp = (a.status || "").localeCompare(b.status || ""); break;
        case "version": cmp = (a.version || 0) - (b.version || 0); break;
        case "concentration": cmp = (a.concentration || 0) - (b.concentration || 0); break;
        case "lines": cmp = missingOf(a) - missingOf(b) || a.analysis.lines.length - b.analysis.lines.length; break;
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
        <form action={async (fd) => { await saveFormula(fd); }} className="grid grid-cols-2 gap-2.5 bg-ink-950 border-b border-ink-800 p-4 sm:grid-cols-6">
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
            <Button type="button" className="ml-auto" onClick={() => setCreating(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="md">Create formula</Button>
          </div>
        </form>
      );
    }
        if (creating === "accord") {
      return (
        <form action={async (fd) => { await saveAccord(fd); }} className="grid grid-cols-2 gap-2.5 bg-ink-950 border-b border-ink-800 p-4 sm:grid-cols-6">
          <input type="hidden" name="components" value="[]" />
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">New Accord Name</label>
            <input name="name" required autoFocus placeholder="New Accord" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright" />
          </div>
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">Family</label>
            <select name="family" defaultValue="woody" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {familyNames().map((f) => <option key={f} value={f}>{labelize(f)}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-[11px] font-medium text-mute block mb-1">Class</label>
            <select name="classification" defaultValue="Original" className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-bright text-sm">
              {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-6 flex gap-2 pt-1">
            <Button type="button" className="ml-auto" onClick={() => setCreating(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="md">Create accord</Button>
          </div>
        </form>
      );
    }
    return null;
  };

  
  const picked = selecting ? sortedFiltered.filter((r) => selected.has(r.id)) : [];
  const allShown = sortedFiltered.length > 0 && picked.length === sortedFiltered.length;

  const { size: PAGE_SIZE, grid: cardGrid } = usePageSize(initialTab === "accords" ? "accords" : "formulas", tableRowsPerPage, viewMode === "cards");
  const totalPages = Math.ceil(sortedFiltered.length / PAGE_SIZE);
  /** Fuller pages can mean fewer of them, so never stay past the last one. */
  const page = Math.min(wantedPage, Math.max(1, totalPages));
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

  const shownItems = items.filter((i) => !i.deletedAt && (tab === "all" || `${i.type}s` === tab));
  const noun = tab === "accords" ? "accord" : "formula";
  const sorts: Partial<Record<SortKey, string>> = {
    name: "Name", cost: "Cost / g", ...(tab === "accords" ? { family: "Family" } : { concentration: "Concentration" }),
    updatedAt: "Updated", status: "Status", version: "Version", lines: "Missing materials", ifra: "Over IFRA",
  };
  const resetFilters = () => {
    setSearch(""); setClassification(""); setFamily(""); setStatus(""); setAvailability(""); setPage(1);
  };

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title={tab === "accords" ? "Accords" : tab === "formulas" ? "Formulas" : "Library"}
        meta={`${filtered.length} of ${shownItems.length} ${tab === "accords" ? "accords" : tab === "formulas" ? "formulas" : "items"}`}
        actions={
          <>
            {selecting && (
              <span className="flex items-center gap-1.5 text-[11px] text-mute mr-2">
                <span className="num text-jade">{picked.length}</span> selected
              </span>
            )}

            <ExportMenu
              onImport={canEdit ? () => setImporting(true) : undefined}
              rows={picked.length > 0 ? picked : sortedFiltered}
              columns={EXPORT_COLUMNS}
              title={tab === "accords" ? "Accords" : "Formulas"}
              label={picked.length > 0 ? `Export ${picked.length} selected` : "Export"}
            />
            <LinkButton href={`/${noun}s/compare`}>Compare</LinkButton>
            {canEdit && <Button
              variant="primary"
              size="md"
              onClick={() => setCreating(creating ? null : (tab === "accords" ? "accord" : "formula"))}
            >
              {creating ? "Cancel" : (tab === "accords" ? "+ New accord" : "+ New formula")}
            </Button>}
          </>
        }
      />

      {tab === "formulas" && <FormulaFigures items={shownItems} summary={summary} />}

      <div className="ov-card m-section min-w-0">
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[180px] flex-1">
            <SearchInput
              showIcon={false}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearch("");
                setPage(1);
              }}
              placeholder={`Search ${tab}…`}
            />
          </ToolField>
          <ToolField label="Classes">
            <select value={classification} onChange={(e) => { setClassification(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {CLASSIFICATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </ToolField>
          {tab === "accords" && (
          <ToolField label="Families">
            <select value={family} onChange={(e) => { setFamily(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {familyNames().map((f) => <option key={f} value={f}>{labelize(f)}</option>)}
            </select>
          </ToolField>
          )}
          <ToolField label="Status">
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
            </select>
          </ToolField>
          <ToolField label="Availability">
            <select value={availability} onChange={(e) => { setAvailability(e.target.value); setPage(1); }}>
              <option value="">All</option>
              <option value="ready">Ready</option>
              <option value="missing">Missing materials</option>
              <option value="partial">Partial availability</option>
            </select>
          </ToolField>
          <SortField options={sorts} sort={sort} desc={desc} onSort={toggleSort} onFlip={() => setDesc(!desc)} />
          <button type="button" onClick={resetFilters} className="m-reset">Reset</button>
          <div className="m-view">
            <ViewSwitch view={viewMode} onChange={setViewMode} compact={compact} onCompact={setCompactRows} />
          </div>
        </div>

        {creating && renderCreateForm()}

        <PinBar title={tab === "accords" ? "Accords" : tab === "formulas" ? "Formulas" : "Library"} search={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder={`Search ${tab}…`}>
        {filtered.length === 0 ? (
          <Empty>No items match your criteria.</Empty>
        ) : viewMode === "cards" ? (
          <div ref={cardGrid} data-arriving="" className="m-cards">
            {paginatedRows.map((r) => {
              const breaches = r.analysis.ifra.filter((x) => x.ratio > 1).length;
              // The materials that make up most of it, by share.
              const members = [...r.analysis.lines].sort((a, b) => b.pct - a.pct);
              return (
                <article
                  key={r.id}
                  onClick={() => setPreviewItem(r)}
                  className="m-lot m-bevel-raised min-w-0 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {r.family ? <FamilyTile family={r.family} /> : (
                        <span className="m-bevel-raised grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-dim">
                          <Icon name={r.type === "formula" ? "formulas" : "accords"} />
                        </span>
                      )}
                      <h2 className="min-w-0 truncate text-[18px] font-medium tracking-[-0.01em]" title={r.brief || r.notes || r.name}>
                        <Link href={`/${r.type}s/${r.id}`} onClick={(e) => e.stopPropagation()} className="text-bright hover:text-jade">
                          {r.name}
                        </Link>
                      </h2>
                    </div>
                    <IdTag>{costMoney(r.analysis.costPerGCompound, r.analysis.unpriced, { decimals: 2 })}/g</IdTag>
                  </div>
                  <PyramidBar pyramid={r.analysis.pyramid} height={6} />
                  <div className="flex flex-wrap gap-1.5">
                    {members.slice(0, 4).map((l, i) => (
                      <span key={i} className="num inline-flex h-[26px] max-w-full items-center truncate rounded-full border border-ink-700 bg-ink-850 px-2.5 text-[11.5px] text-bright">
                        {l.ingredient.name}{l.dilution < 100 ? ` (${l.dilution}%)` : ""}
                      </span>
                    ))}
                    {members.length > 4 && <span className="num inline-flex h-[26px] items-center px-1 text-[11.5px] text-mute">+{members.length - 4} more</span>}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="num text-[11.5px] text-mute">
                      <MaterialCount item={r} />{(r.version || r.status) && " · "}
                      {[r.version && `v${r.version}`, r.status && labelize(r.status)].filter(Boolean).join(" · ")}
                      {breaches > 0 && <span className="text-danger"> · {breaches} over IFRA</span>}
                    </span>
                    <span className="shrink-0 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <LinkButton href={`/${r.type}s/${r.id}`}>{r.type === "accord" ? "Open builder →" : "Open sheet →"}</LinkButton>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <TableWrap columns="library" fit tableClassName="!min-w-[760px]">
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
                {tab === "accords" ? (
                  <>
                    <SortTh k="family" sort={sort} desc={desc} onSort={toggleSort}>Family</SortTh>
                    <Th>Members</Th>
                  </>
                ) : (
                  <SortTh k="concentration" sort={sort} desc={desc} onSort={toggleSort}>Conc.</SortTh>
                )}
                <SortTh k="lines" className="!pr-3.5" sort={sort} desc={desc} onSort={toggleSort} align="right">Materials</SortTh>
                <Th>Volatility</Th>
                <SortTh k="cost" sort={sort} desc={desc} onSort={toggleSort} align="right">Cost / g</SortTh>
                <SortTh k="updatedAt" sort={sort} desc={desc} onSort={toggleSort} align="right">Updated</SortTh>
                <SortTh k="ifra" sort={sort} desc={desc} onSort={toggleSort} align="right">Safety</SortTh>
                {canDelete && <Th />}
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((r, index) => {
                return (
                  <Tr
                    key={r.id}
                    onClick={(e) => { if (!selectClick(r.id, e)) setPreviewItem(r); }}
                    className={`group cursor-pointer hover:bg-ink-900/40 transition-colors ${selecting ? "select-none" : ""}`}
                  >
                    {selecting && (
                      <Td align="center" className="w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <span onClickCapture={pickBox(r.id)}>
                          <SelectionCheck
                            checked={selected.has(r.id)}
                            delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                            onChange={() => pickRow(r.id)}
                            ariaLabel={`Select ${r.name}`}
                          />
                        </span>
                      </Td>
                    )}
                    <Td className="max-w-[320px]">
                      <div className="flex items-center gap-3">
                        {r.family ? <FamilyTile family={r.family} /> : (
                          <span className="m-bevel-raised grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-dim"><Icon name={r.type === "formula" ? "formulas" : "accords"} /></span>
                        )}
                        <div className="min-w-0">
                          <Link
                            href={`/${r.type}s/${r.id}`}
                            title={r.brief || r.notes || undefined}
                            className="block truncate text-[14.5px] font-medium leading-[1.3] text-bright transition-colors hover:text-jade"
                          >
                            {r.name}
                          </Link>
                          <div className="num truncate text-[11.5px] leading-[1.3] text-mute">
                            {[r.code, r.version && `v${r.version}`, r.status && labelize(r.status)].filter(Boolean).join(" · ")}
                          </div>
                          {!compact && (r.brief || r.notes) && (
                            <p className="mt-1 line-clamp-2 whitespace-normal text-[11.5px] leading-[1.4] text-dim">{r.brief || r.notes}</p>
                          )}
                          {!compact && r.analysis.lines.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {[...r.analysis.lines].sort((a, b) => b.pct - a.pct).slice(0, 4).map((l, i) => (
                                <Tag key={i}>{l.ingredient.name}{l.dilution < 100 ? ` (${l.dilution}%)` : ""}</Tag>
                              ))}
                              {r.analysis.lines.length > 4 && <span className="num self-center px-1 text-[11px] text-mute">+{r.analysis.lines.length - 4} more</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    </Td>
                    {tab === "accords" ? (
                      <>
                        <Td className="text-[13px] text-dim">{r.family ? labelize(r.family) : "—"}</Td>
                        <Td className="max-w-[150px] truncate text-[12px] text-mute">{r.analysis.lines.map((l) => l.ingredient.name).join(", ")}</Td>
                      </>
                    ) : (
                      <Td mono className="text-[12.5px] text-bright">{r.concentration ? `${n1(r.concentration)}%` : <span className="text-mute">—</span>}</Td>
                    )}
                    <Td align="right" className="!pr-3.5 text-[12.5px]"><MaterialCount item={r} /></Td>
                    <Td className="w-40"><PyramidBar pyramid={r.analysis.pyramid} height={6} /></Td>
                    <Td align="right" mono className="text-[12.5px] text-bright">{costMoney(r.analysis.costPerGCompound, r.analysis.unpriced, { decimals: 2 })}</Td>
                    <Td align="right" mono className="text-[12px] text-mute">
                      <time dateTime={r.updatedAt.toISOString()} title={r.updatedAt.toISOString().split("T")[0]} suppressHydrationWarning>{ago(r.updatedAt)}</time>
                    </Td>
                    <Td align="right"><IfraChip ratio={ratioOf(r)} /></Td>
                    {canDelete && <Td align="right">
                      <DeleteItem item={r} onDelete={() => setDeleteIds([r.id])} />
                    </Td>}
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        </PinBar>
      
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-700 px-3 py-2 text-xs">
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
      </div>

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={undoToast.undo && handleUndo}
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
        <SelectionBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={canDelete ? handleBulkDelete : undefined}>
          {moveError && <span role="alert" className="text-xs text-danger">Not everything was moved. Try again.</span>}
          {canMove("formula") && pickedOf("formula").length > 0 && <Button onClick={() => handleMove("formulas")} disabled={moving}>{moving ? "Moving…" : "Move to accords"}</Button>}
          {canMove("accord") && pickedOf("accord").length > 0 && <Button onClick={() => handleMove("accords")} disabled={moving}>{moving ? "Moving…" : "Move to formulas"}</Button>}
        </SelectionBar>
      )}

      {/* Preview Drawer */}
      
      {/* Import Modal */}
      {importing && (
        <ImportClient ingredients={ingredients} onClose={() => setImporting(false)} initialTarget={tab === "accords" ? "accord" : "formula"} />
      )}

      {previewItem && (
        <div ref={asDrawer} className="fixed inset-y-0 right-0 w-[400px] bg-ink-950 border-l border-ink-800 shadow-2xl flex flex-col z-50">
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
                formData.set("rev", previewItem.raw.rev ?? "");
                if (previewItem.type === "accord") formData.append("components", JSON.stringify(previewItem.raw.components));
                const res = await (previewItem.type === "accord" ? saveAccord(formData) : saveFormulaMeta(formData));
                if (!res.ok) return setPreviewRefused({ item: previewItem, error: res.error });
                // The panel goes on from what was saved, so it can be edited again.
                setPreviewItem((now) => (now === previewItem ? { ...now, ...res.saved, classification: res.saved.classification ?? undefined, raw: res.saved } : now));
                setPreviewEditing(false);
              }} // After an action React puts a form back as it was. A refused save keeps what was typed.
              onReset={(e) => e.preventDefault()} className="space-y-4">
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

                {previewRefused?.item === previewItem && <p role="alert" className="text-[12px] text-danger">{previewRefused.error}</p>}
                <div className="flex gap-2 pt-2">
                  <Button type="button" onClick={() => setPreviewEditing(false)} className="flex-1 justify-center">Cancel</Button>
                  <Button type="submit" variant="primary" size="md" className="flex-1 justify-center">Save Details</Button>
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
                {can(moduleFor(previewItem.type), "edit") && <button 
                  onClick={() => setPreviewEditing(true)}
                  className="absolute -top-1 -right-1 text-[11px] bg-ink-800 hover:bg-ink-700 text-mute hover:text-bright px-2 py-1 rounded border border-ink-700 transition-colors"
                >
                  Edit Details
                </button>}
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
                  className={`flex items-center relative justify-center h-8 px-3 text-xs font-medium ${can(moduleFor(previewItem.type), "edit") ? "rounded-none rounded-t-md" : "rounded-md"} focus:z-10 bg-ink-900 border border-ink-700 text-bright hover:bg-ink-800 transition-colors`}
                >
                  {can(moduleFor(previewItem.type), "edit") ? "Edit on Bench" : "Open on Bench"}
                </Link>
                
                {canMove(previewItem.type) && (previewItem.type === "formula" ? (
                  <form action={convertFormulaToAccord} className="flex flex-col m-0" onSubmit={() => setPreviewItem(null)}>
                    <input type="hidden" name="id" value={previewItem.id} />
                    <Button type="submit" className="relative justify-center rounded-none focus:z-10 w-full">Move to accords</Button>
                  </form>
                ) : (
                  <form action={convertAccordToFormula} className="flex flex-col m-0" onSubmit={() => setPreviewItem(null)}>
                    <input type="hidden" name="id" value={previewItem.id} />
                    <Button type="submit" className="relative justify-center rounded-none focus:z-10 w-full">Move to formulas</Button>
                  </form>
                ))}

                {can(moduleFor(previewItem.type), "edit") && <form action={duplicateItem} className="flex flex-col m-0" onSubmit={() => setPreviewItem(null)}>
                  <input type="hidden" name="id" value={previewItem.id} />
                  <input type="hidden" name="type" value={previewItem.type} />
                  <Button type="submit" className="relative justify-center rounded-none rounded-b-md focus:z-10 w-full">Duplicate</Button>
                </form>}
                
                {can(moduleFor(previewItem.type), "full") && <Button
                  type="button"
                  className="relative !mt-4 justify-center rounded-md text-danger hover:bg-danger/10 hover:border-danger/30 hover:z-10 w-full"
                  onClick={() => {
                    const id = previewItem.id;
                    setPreviewItem(null);
                    setDeleteIds([id]);
                  }}
                >
                  Archive
                </Button>}
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
