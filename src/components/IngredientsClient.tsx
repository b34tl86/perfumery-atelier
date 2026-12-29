"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { LIST_VIEWS, useCompactRows, useLastView } from "./compact-rows-store";
import { useTableRows } from "./show-count";
import { useBenchPrefs, useCan } from "./bench-prefs";
import type { Ingredient } from "@/db/schema";
import { MaterialModal } from "./MaterialModal";
import { clickRow } from "@/lib/deletedItems";
import { BulkPhotos } from "./BulkPhotos";
import { PhotoTile } from "./MaterialPhoto";
import { FamilyTile } from "./icons";
import { MaterialImport } from "./MaterialImport";
import { DilutionCalculator } from "./DilutionCalculator";
import { adjustStock, bulkDelete, restoreItems } from "@/app/actions";
import { AutoFillReview } from "./AutoFillReview";
import { readSpec } from "@/lib/materialSpec";
import { infoPage } from "@/lib/shopPrice";
import { BulkEditModal } from "./BulkEditModal";
import { ExportMenu } from "./ExportMenu";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  IdTag,
  NoteTag,
  PageHeader,
  SearchInput,
  SelectionCheck,
  SortField,
  SortTh,
  TableWrap,
  Tag,
  Td,
  Th,
  ToolField,
  Tr,
  SelectionBar,
  UndoToastBottom,
  ViewSwitch,
  type ViewMode,
} from "./ui";
import { PinBar } from "./PinBar";
import { NOTES, grams, labelize, n1, type MaterialView } from "@/lib/format";
import { familyNames, typeNames } from "@/lib/materialLists";
import { isBelowLevel, isLowStock, isRetestDue, levelOf } from "@/lib/benchCounts";
import { isPriced } from "@/lib/material-costing";
import { userTags } from "@/lib/materialSpec";
import { amount, costMoney, exportAmount, money, rateNote, shownCode } from "@/lib/currency";
import type { Column } from "@/lib/export";

type SortKey =
  | "name"
  | "maker"
  | "family"
  | "note"
  | "pricePerG"
  | "stockG"
  | "impact"
  | "dilution";

/** Grams that moved, enough to put them back. */
type StockMove = { id: string; name: string; movedG: number; unown: boolean };

/**
 * Stock as it changes at the bench: a decant out, a delivery in. Routine
 * movements are a button, not a trip through the editor.
 *
 * The step is 5 g for a material held in grams and 1 g for anything scarce,
 * because ±5 on a 12 g bottle of absolute is not an adjustment, it is a typo
 * waiting to happen. The editor remains the place for an exact figure.
 */
function StockCell({ material, onMoved }: { material: Ingredient; onMoved: (m: StockMove) => void }) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const step = material.stockG >= 50 ? 5 : 1;

  const move = (delta: number) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", material.id);
      fd.set("delta", String(delta));
      const res = await adjustStock(fd).catch(() => undefined);
      setFailed(!res?.ok);
      if (res?.ok) onMoved({ id: material.id, name: material.name, movedG: res.movedG, unown: !res.wasOwned });
    });

  const { lowStockFloorG } = useBenchPrefs();
  const can = useCan();
  const canMove = can("materials", "edit") || can("shopping", "edit");
  const low = isBelowLevel(material, lowStockFloorG);

  return (
    <>
    <div className="flex items-center gap-1">
      {canMove && (
        <button
          type="button"
          disabled={pending || material.stockG <= 0}
          onClick={(e) => {
            e.stopPropagation();
            move(-step);
          }}
          aria-label={`Take ${step} g of ${material.name} off the shelf`}
          title={`Take ${step} g off the shelf`}
          className="tap rounded border border-ink-600 bg-ink-800 num px-1.5 leading-4 text-dim transition-colors hover:border-ink-500 hover:text-bright disabled:opacity-30"
        >
          −{step}
        </button>
      )}
      <span title={grams(material.stockG)} className={`num ${canMove ? "min-w-14 text-center" : ""} text-[11.5px] ${pending ? "opacity-50" : ""} ${material.stockG <= 0 ? "text-danger" : low ? "text-warn" : ""}`}>
        {grams(material.stockG, 1)}
      </span>
      {canMove && (
        <button
          type="button"
          disabled={pending}
          onClick={(e) => {
            e.stopPropagation();
            move(step);
          }}
          aria-label={`Put ${step} g of ${material.name} on the shelf`}
          title={`Put ${step} g on the shelf`}
          className="tap rounded border border-ink-600 bg-ink-800 num px-1.5 leading-4 text-dim transition-colors hover:border-ink-500 hover:text-bright disabled:opacity-30"
        >
          +{step}
        </button>
      )}
    </div>
    {failed && <div role="alert" className="mt-1 text-[11px] text-danger">Not saved. Try again.</div>}
    </>
  );
}

/** Extracted, distilled or expressed from something that grew. */
const NATURAL_TYPES = ["essential-oil", "absolute", "resinoid", "tincture", "co2-extract"];

/** Within this many days of expiry a material is worth smelling again. */

type Segment = "all" | "instock" | "low" | "out" | "wishlist" | "naturals" | "retest";

/**
 * The questions asked of a shelf often enough to deserve one tap. Each is a
 * predicate rather than a combination of dropdowns, because "what is running
 * out" and "what needs smelling" are single thoughts.
 */
/** Built per render from Settings: the low-stock floor and the retest window. */
const segmentsFor = (
  lowStockFloorG: number,
  retestWindowDays: number,
): { key: Segment; label: string; match: (i: Ingredient) => boolean }[] => [
  { key: "all", label: "All", match: () => true },
  { key: "instock", label: "In stock", match: (i) => i.owned && i.stockG > 0 },
  // Low means owned and below its own level (or out): see lib/benchCounts.
  { key: "low", label: "Low stock", match: (i) => isLowStock(i, lowStockFloorG) },
  { key: "out", label: "Out of stock", match: (i) => i.owned && i.stockG <= 0 },
  { key: "wishlist", label: "Wishlist", match: (i) => !i.owned },
  { key: "naturals", label: "Naturals", match: (i) => NATURAL_TYPES.includes(i.type) },
  {
    key: "retest",
    label: "Requires retest",
    match: (i) => isRetestDue(i, retestWindowDays),
  },
];

export function IngredientsClient({
  ingredients,
  photos,
  openId,
  startNew = false,
  startOwnership = "",
  tableRowsPerPage = 25,
  defaultView = "all",
  rates,
}: {
  ingredients: Ingredient[];
  /** Photo version by material, for those that have one. */
  photos: Record<string, number>;
  /** Deep link from the dashboard: open this material's editor on arrival. */
  openId?: string;
  /** Deep link: ?new=1 opens a blank material form. */
  startNew?: boolean;
  /** Deep link: ?own=owned|wishlist preselects the ownership filter. */
  startOwnership?: string;
  tableRowsPerPage?: number;
  /** The stock view chosen in Settings. A deep link's own filter wins over it. */
  defaultView?: MaterialView;
  rates?: Record<string, number>;
}) {
  const can = useCan();
  const canEdit = can("materials", "edit");
  const [q, setQ] = useState("");
  const [family, setFamily] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("");
  const [segment, setSegment] = useState<Segment>(
    startOwnership === "wishlist" ? "wishlist" : startOwnership ? "all" : defaultView,
  );
  /** Ticking is for exporting a subset, so the column only exists then. */
  const [selecting, setSelecting] = useState(false);
  const { lowStockFloorG, retestWindowDays } = useBenchPrefs();
  const SEGMENTS = useMemo(() => segmentsFor(lowStockFloorG, retestWindowDays), [lowStockFloorG, retestWindowDays]);
  /** One line per material instead of three; remembered on this device. */
  const [compact, setCompactRows] = useCompactRows("materials", true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [view, setView] = useLastView<ViewMode>("materials", LIST_VIEWS, "list");
  const [wantedPage, setPage] = useState(1);
  /** Cards in one row right now; the grid decides it from its width. */
  const [cardsPerRow, setCardsPerRow] = useState(1);
  const cardGrid = useCallback((grid: HTMLDivElement | null) => {
    if (!grid) return;
    const count = () => setCardsPerRow(getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    count();
    const watch = new ResizeObserver(count);
    watch.observe(grid);
    return () => watch.disconnect();
  }, []);
  /** Cards round the page up to whole rows, so only the last page can end with a gap. */
  const perPage = useTableRows("materials", tableRowsPerPage);
  const PAGE_SIZE = view === "cards" ? Math.ceil(perPage / cardsPerRow) * cardsPerRow : perPage;
  const [importing, setImporting] = useState(false);
  const [diluting, setDiluting] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [desc, setDesc] = useState(false);
  const [undoToast, setUndoToast] = useState<{ ids: string[]; message: string; expiresAt: number; count: number; stock?: StockMove } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [autoFillIds, setAutoFillIds] = useState<string[] | null>(null);
  /** Reading only the materials' own supplier links, for the Identity boxes. */
  const [fromLinks, setFromLinks] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const lastPicked = useRef<string | null>(null);
  const [photoIds, setPhotoIds] = useState<string[] | null>(null);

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
  
  const handleBulkEnrich = () => {
    if (selected.size === 0) return;
    if (!confirm(`Auto-fill ${selected.size} items from the web? You choose what is saved.`)) return;
    setFromLinks(false);
    setAutoFillIds(Array.from(selected));
  };

  const handleBulkDelete = () => {
    if (selected.size === 0) return;
    setDeleteModalOpen(true);
  };

  const handleConfirmBulkDelete = async () => {
    const ids = Array.from(selected);
    setIsDeleting(true);
    try {
      await bulkDelete("ingredients", ids);
      setUndoToast({
        ids,
        count: ids.length,
        expiresAt: Date.now() + 10000,
        message: `Deleted ${ids.length} material${ids.length === 1 ? "" : "s"}`,
      });
      setUndoNow(Date.now());
      setSelected(new Set());
      setSelecting(false);
      setDeleteModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    const { stock } = undoToast;
    if (stock) {
      const fd = new FormData();
      fd.set("id", stock.id);
      fd.set("delta", String(-stock.movedG));
      fd.set("note", "Undo of a stock change");
      if (stock.unown) fd.set("unown", "1");
      const res = await adjustStock(fd).catch(() => undefined);
      if (!res?.ok) return setUndoToast({ ...undoToast, message: `Could not undo ${stock.name}. Try again.` });
    } else await restoreItems("ingredients", undoToast.ids);
    setUndoToast(null);
  };

  /** Taps on one material add up, so a single undo takes back the whole run. */
  const handleStockMoved = (m: StockMove) => {
    setUndoNow(Date.now());
    setUndoToast((prev) => {
      const run = prev?.stock?.id === m.id ? prev.stock : null;
      const stock = { ...m, movedG: m.movedG + (run?.movedG ?? 0), unown: m.unown || !!run?.unown };
      if (Math.abs(stock.movedG) < 0.0005) return null;
      return {
        ids: [m.id],
        count: 1,
        expiresAt: Date.now() + 10000,
        message: `${m.name}: ${stock.movedG > 0 ? "+" : "−"}${grams(Math.abs(stock.movedG))}`,
        stock,
      };
    });
  };

  const [editing, setEditing] = useState<Ingredient | null>(
    () => ingredients.find((i) => i.id === openId) ?? null,
  );
  const [creating, setCreating] = useState(startNew && canEdit);

  const handleSearchChange = (value: string) => {
    setQ(value);
    setPage(1);
  };

  const handleFamilyChange = (value: string) => {
    setFamily(value);
    setPage(1);
  };

  const handleNoteChange = (value: string) => {
    setNote(value);
    setPage(1);
  };

  const handleTypeChange = (value: string) => {
    setType(value);
    setPage(1);
  };

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    const out = ingredients.filter((i) => {
      if (family && i.family !== family) return false;
      if (note && i.note !== note) return false;
      if (type && i.type !== type) return false;
      if (startOwnership === "owned" && !i.owned) return false;
      if (!SEGMENTS.find((sg) => sg.key === segment)!.match(i)) return false;
      if (!needle) return true;
      return (
        i.name.toLowerCase().includes(needle) ||
        (i.synonym ?? "").toLowerCase().includes(needle) ||
        (i.cas ?? "").toLowerCase().includes(needle) ||
        (i.supplier ?? "").toLowerCase().includes(needle) ||
        (i.maker ?? "").toLowerCase().includes(needle) ||
        (i.origin ?? "").toLowerCase().includes(needle) ||
        i.tags.some((t) => t.toLowerCase().includes(needle)) ||
        i.descriptors.some((d) => d.toLowerCase().includes(needle))
      );
    });
    out.sort((a, b) => {
      if (sort === "name") {
        const aAvail = a.owned && a.stockG > 0 ? 1 : 0;
        const bAvail = b.owned && b.stockG > 0 ? 1 : 0;
        if (aAvail !== bAvail) {
          const availCmp = bAvail - aAvail;
          return desc ? -availCmp : availCmp;
        }
      }

      const va = a[sort];
      const vb = b[sort];
      if (typeof va === "number" && typeof vb === "number") {
        return desc ? vb - va : va - vb;
      }
      const sa = va == null ? "" : String(va);
      const sb = vb == null ? "" : String(vb);
      // Blanks sink to the bottom whichever way the column is sorted.
      if (sa === "" || sb === "") return sa === sb ? 0 : sa === "" ? 1 : -1;
      const cmp = sa.localeCompare(sb);
      return desc ? -cmp : cmp;
    });
    return out;
  }, [ingredients, q, family, note, type, segment, startOwnership, sort, desc]);

  const toggleSort = (k: SortKey) => {
    if (k === sort) setDesc((d) => !d);
    else {
      setSort(k);
      setDesc(false);
    }
  };

  /** One spec, used by every export format. */
  const columns: Column<Ingredient>[] = [
    { key: "name", header: "Material", value: (i) => i.name },
    { key: "synonym", header: "Synonym", value: (i) => i.synonym ?? "" },
    { key: "cas", header: "CAS", value: (i) => i.cas ?? "" },
    { key: "maker", header: "Maker", value: (i) => i.maker ?? "" },
    { key: "type", header: "Type", value: (i) => labelize(i.type) },
    { key: "family", header: "Family", value: (i) => labelize(i.family) },
    { key: "note", header: "Note", value: (i) => labelize(i.note) },
    { key: "origin", header: "Origin", value: (i) => i.origin ?? "" },
    { key: "impact", header: "Impact", value: (i) => i.impact, align: "right" },
    { key: "tenacity", header: "Tenacity (h)", value: (i) => i.tenacity, align: "right" },
    { key: "dilution", header: "Dilution %", value: (i) => n1(i.dilution), align: "right" },
    { key: "ifra", header: "IFRA %", value: (i) => (i.ifraLimit == null ? "" : n1(i.ifraLimit)), align: "right" },
    { key: "price", header: `${shownCode()}/g${rateNote()}`, value: (i) => (isPriced(i) ? exportAmount(i.pricePerG, { fine: true }) : ""), align: "right" },
    { key: "stock", header: "Stock (g)", value: (i) => amount(i.stockG), align: "right" },
    { key: "reorder", header: "Reorder at (g)", value: (i) => amount(i.reorderG), align: "right" },
    { key: "status", header: "Status", value: (i) => (i.owned ? "Owned" : "Wishlist") },
    { key: "supplier", header: "Supplier", value: (i) => i.supplier ?? "" },
    { key: "descriptors", header: "Odour profile", value: (i) => i.descriptors.join("; ") },
    { key: "tags", header: "Tags", value: (i) => userTags(i.tags).join("; ") },
  ];

  /**
   * Only what is both ticked and currently shown. A material that a filter
   * has hidden cannot be exported by surprise.
   */
  const picked = selecting ? rows.filter((i) => selected.has(i.id)) : [];
  /** The materials whose shop page could still fill an Identity box: the ticked ones, or else all of them. */
  const linked = (picked.length > 0 ? picked : ingredients).filter(
    (i) => i.suppliers.some((s) => s.url && infoPage(s.url)) && (!i.cas || !i.synonym || !i.maker || !i.origin || !readSpec(i.tags).fema),
  );
  const allShown = rows.length > 0 && picked.length === rows.length;

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  /** Bigger pages can mean fewer of them, so never stay past the last one. */
  const page = Math.min(wantedPage, Math.max(1, totalPages));
  const paginatedRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  /** Ticks one row, or with Shift every row from the last one ticked, across pages and in the order shown. */
  const pickRow = (id: string, shift = false) => {
    const last = lastPicked.current && selected.has(lastPicked.current) ? lastPicked.current : null;
    setSelected(clickRow(rows.map((i) => i.id), selected, id, last, shift));
    if (!shift || !last) lastPicked.current = id;
  };

  /** A plain click opens a material. Ctrl or Shift starts selecting, and while selecting every click selects. */
  const clickMaterial = (i: Ingredient, e: React.MouseEvent) => {
    if (selecting || e.ctrlKey || e.metaKey || e.shiftKey) {
      // Shift also marks the text between two clicks.
      if (e.shiftKey) window.getSelection()?.removeAllRanges();
      setSelecting(true);
      pickRow(i.id, e.shiftKey);
      return;
    }
    setEditing(i);
    setCreating(false);
  };

  /** For the tick box: a click with a key held is handled here, because browsers differ on passing it to the box. */
  const clickBox = (id: string) => (e: React.MouseEvent) => {
    if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
    pickRow(id, e.shiftKey);
  };

  const toggleAllShown = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShown) rows.forEach((i) => next.delete(i.id));
      else rows.forEach((i) => next.add(i.id));
      return next;
    });
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const modalOpen = editing !== null || creating;

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Materials"
        meta={`${rows.length} shown · ${ingredients.filter((i) => i.owned).length} owned · ${ingredients.filter((i) => !i.owned).length} wishlist`}
        actions={
          <>
            {selecting && (
              <span className="flex items-center gap-1.5 text-[11px] text-mute">
                <span className="num text-jade">{picked.length}</span> selected
              </span>
            )}
            <ExportMenu
              onImport={canEdit ? () => setImporting(true) : undefined}
              rows={picked.length > 0 ? picked : rows}
              columns={columns}
              title={picked.length > 0 ? "Materials (selection)" : "Materials"}
              label={picked.length > 0 ? `Export ${picked.length} selected` : "Export"}
            />
            {canEdit && <Button size="md" onClick={() => setDiluting(true)}>Dilute</Button>}
            {canEdit && linked.length > 0 && (
              <Button size="md" title="Reads the supplier links saved on your materials, without AI. You choose what is saved." onClick={() => { setFromLinks(true); setAutoFillIds(linked.map((i) => i.id)); }}>
                Fill from links ({linked.length})
              </Button>
            )}
            {canEdit && (
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setCreating(true);
                  setEditing(null);
                }}
              >
                + New material
              </Button>
            )}
          </>
        }
      />
      <section className={view === "list" ? "ov-card m-section min-w-0" : "min-w-0 space-y-[18px]"} aria-label="Materials">
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[190px] flex-1">
            <SearchInput
              showIcon={false}
              value={q}
              onChange={(e) => handleSearchChange(e.target.value)}
              onClear={() => handleSearchChange("")}
              placeholder="name, CAS, supplier, origin, tag, descriptor…"
            />
          </ToolField>
          <ToolField label="Family">
            <select value={family} onChange={(e) => handleFamilyChange(e.target.value)}>
              <option value="">All</option>
              {familyNames().map((x) => <option key={x} value={x}>{labelize(x)}</option>)}
            </select>
          </ToolField>
          <ToolField label="Note">
            <select value={note} onChange={(e) => handleNoteChange(e.target.value)}>
              <option value="">All</option>
              {NOTES.map((x) => <option key={x} value={x}>{labelize(x)}</option>)}
            </select>
          </ToolField>
          <ToolField label="Type">
            <select value={type} onChange={(e) => handleTypeChange(e.target.value)}>
              <option value="">All</option>
              {typeNames().map((x) => <option key={x} value={x}>{labelize(x)}</option>)}
            </select>
          </ToolField>
          <ToolField label="Inventory">
            <select value={segment} onChange={(e) => { setSegment(e.target.value as Segment); setPage(1); }}>
              {SEGMENTS.map((sg) => (
                <option key={sg.key} value={sg.key}>
                  {sg.label} ({ingredients.filter(sg.match).length})
                </option>
              ))}
            </select>
          </ToolField>
          {/* The list sorts by its headings; cards have none. */}
          {view === "cards" && (
            <SortField
              options={{ name: "Name", family: "Family", maker: "Maker", note: "Note", stockG: "Stock level", dilution: "Dilution", impact: "Impact", pricePerG: "Price / g" }}
              sort={sort} desc={desc} onSort={toggleSort} onFlip={() => setDesc(!desc)}
            />
          )}
          <button
            type="button"
            className="m-reset"
            onClick={() => { setQ(""); setFamily(""); setNote(""); setType(""); setSegment("all"); setPage(1); }}
          >
            Reset
          </button>
          <div className="m-view">
            <ViewSwitch view={view} onChange={setView} compact={compact} onCompact={setCompactRows} />
          </div>
        </div>

        <PinBar title="Materials" search={q} onSearch={handleSearchChange} placeholder="name, CAS, supplier, origin, tag, descriptor…">
        {rows.length === 0 ? (
          <Empty>No materials match. Adjust the filters{canEdit && ", or add one"}.</Empty>
        ) : view === "cards" ? (
          <div ref={cardGrid} className="m-cards">
            {paginatedRows.map((i) => {
              const level = levelOf(i, lowStockFloorG);
              return (
                <article
                  key={i.id}
                  onClick={(e) => clickMaterial(i, e)}
                  className="ov-card m-section min-w-0 cursor-pointer !gap-4 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="flex gap-3.5">
                    <PhotoTile card id={i.id} version={photos[i.id]} family={i.family} />
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                      <div className="flex w-full items-start justify-between gap-2">
                        <h2 className="min-w-0 text-[17px] font-medium leading-snug tracking-[-0.01em]" title={i.name}>
                          <button type="button" className={`line-clamp-2 break-words text-left hover:text-jade ${i.owned ? "text-bright" : "text-mute"}`}>{i.name}</button>
                        </h2>
                        {selecting && (
                          <span onClickCapture={clickBox(i.id)} onClick={(e) => e.stopPropagation()}>
                            <SelectionCheck checked={selected.has(i.id)} onChange={() => pickRow(i.id)} ariaLabel={`Select ${i.name}`} />
                          </span>
                        )}
                      </div>
                      <IdTag>{isPriced(i) ? `${money(i.pricePerG)}/g` : "unpriced"}</IdTag>
                      <NoteTag note={i.note} />
                    </div>
                  </div>
                  {i.descriptors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {i.descriptors.slice(0, 4).map((d) => <Tag key={d}>{d}</Tag>)}
                    </div>
                  )}
                  <div onClick={(e) => e.stopPropagation()}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <StockCell material={i} onMoved={handleStockMoved} />
                      <span className="num text-[11.5px] text-mute">min {level} g</span>
                    </div>
                    <div className="m-bar h-1.5 overflow-hidden rounded-full bg-ink-800">
                      <div
                        className={`h-full rounded-full ${isBelowLevel(i, lowStockFloorG) ? "m-glow-pip" : "bg-dim"}`}
                        style={{ width: `${Math.min(100, (i.stockG / Math.max(level * 2, 1)) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="num mt-auto truncate text-[11.5px] text-mute">
                    {[!i.owned && "wishlist", labelize(i.family), i.maker, i.dilution >= 100 ? "neat" : `${n1(i.dilution)}%`, i.ifraLimit ? `IFRA ${n1(i.ifraLimit)}%` : ""].filter(Boolean).join(" · ")}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <TableWrap fit tableClassName="!min-w-[860px]">
            <thead>
              <tr>
                {selecting && (
                  <Th align="center" className="w-8 shrink-0">
                    <SelectionCheck
                      checked={allShown}
                      indeterminate={picked.length > 0 && !allShown}
                      onChange={toggleAllShown}
                      ariaLabel={allShown ? "Clear selection" : "Select every material shown"}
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
                      disabled={rows.length === 0}
                      title={selecting ? "Done selecting" : "Select rows. You can also Ctrl-click or Shift-click a row"}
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
                  Material
                </SortTh>
                <SortTh k="family" sort={sort} desc={desc} onSort={toggleSort}>Family</SortTh>
                <SortTh k="maker" sort={sort} desc={desc} onSort={toggleSort}>Maker</SortTh>
                <SortTh k="note" sort={sort} desc={desc} onSort={toggleSort}>Note</SortTh>
                <SortTh k="stockG" sort={sort} desc={desc} onSort={toggleSort}>Stock level</SortTh>
                <SortTh k="dilution" sort={sort} desc={desc} onSort={toggleSort} align="right">Dilution</SortTh>
                <SortTh k="impact" sort={sort} desc={desc} onSort={toggleSort} align="right">Impact</SortTh>
                <SortTh k="pricePerG" sort={sort} desc={desc} onSort={toggleSort} align="right">Price / g</SortTh>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((i, index) => {
                const low = isBelowLevel(i, lowStockFloorG);
                return (
                  <Tr
                    key={i.id}
                    title={`${selecting ? "Select" : "Open"} ${i.name}`}
                    className={selecting ? "select-none" : ""}
                    onClick={(e) => clickMaterial(i, e)}
                  >
                    {/* Ticking a material must not also open it. */}
                    {selecting && (
                      <Td align="center" onClick={(e) => e.stopPropagation()} className="w-8 shrink-0">
                        <span onClickCapture={clickBox(i.id)}>
                          <SelectionCheck
                            checked={selected.has(i.id)}
                            delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                            onChange={() => pickRow(i.id)}
                            ariaLabel={`Select ${i.name}`}
                          />
                        </span>
                      </Td>
                    )}
                    <Td className="max-w-[270px] 2xl:max-w-[340px]">
                      <div className="flex items-center gap-3">
                        <PhotoTile id={i.id} version={photos[i.id]} family={i.family} />
                        <div className="min-w-0">
                          <div className={`truncate text-[14.5px] font-medium leading-[1.3] ${i.owned ? "text-bright" : "text-mute"}`}>
                            {i.name}
                            {!i.owned && <span className="ml-2 rounded border border-ink-600 bg-ink-800 px-1 text-[11px] font-normal text-mute">wishlist</span>}
                          </div>
                          {compact && <div className="num truncate text-[11.5px] leading-[1.3] text-mute">{[i.cas, i.type.replace(/-/g, " ")].filter(Boolean).join(" · ")}</div>}
                          {!compact && (i.synonym || i.cas) && (
                            <div className="truncate text-[11.5px] text-mute">{[i.synonym, i.cas && `CAS ${i.cas}`].filter(Boolean).join(" · ")}</div>
                          )}
                          {!compact && (
                            <div className="truncate text-[11.5px] text-mute">
                              {/* A limit is a fact about the material, not a warning. Zero means none is set. */}
                              {i.ifraLimit ? `IFRA ${n1(i.ifraLimit)}%` : "No IFRA limit"} · {i.supplier ?? "No supplier"}
                              {i.suppliers.length > 1 && ` +${i.suppliers.length - 1}`}
                            </div>
                          )}
                          {!compact && i.descriptors.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {i.descriptors.slice(0, 4).map((d) => (
                                <Tag key={d}>{d}</Tag>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td className="text-[13px] text-dim">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <FamilyTile family={i.family} size="sm" />
                        {labelize(i.family)}
                      </span>
                    </Td>
                    <Td className={`text-[13px] ${i.maker ? "text-dim" : "text-mute"}`}>{i.maker ?? "—"}</Td>
                    <Td><NoteTag note={i.note} /></Td>
                    {/* The buttons swallow their clicks; the cell still opens the row. */}
                    <Td className="w-[210px]" onClick={(e) => e.stopPropagation()}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <StockCell material={i} onMoved={handleStockMoved} />
                        <span className="num text-[11.5px] text-mute">min {levelOf(i, lowStockFloorG)} g</span>
                      </div>
                      <div className="m-bar h-1.5 overflow-hidden rounded-full bg-ink-800">
                        <div
                          className={`h-full rounded-full ${low ? "m-glow-pip" : "bg-dim"}`}
                          style={{ width: `${Math.min(100, (i.stockG / Math.max(levelOf(i, lowStockFloorG) * 2, 1)) * 100)}%` }}
                        />
                      </div>
                    </Td>
                    <Td align="right" mono className="text-[12px]">{i.dilution >= 100 ? "Neat" : `${n1(i.dilution)}%`}</Td>
                    <Td align="right" mono className="text-[12px]">{i.impact}/10</Td>
                    <Td align="right" mono className="text-[12.5px]">{isPriced(i) ? money(i.pricePerG) : <span className="text-mute">unpriced</span>}</Td>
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
              Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, rows.length)} of {rows.length}
            </div>
            <div className="flex gap-1">
              <Button variant="default" onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1}>Prev</Button>
              <div className="px-2 py-1.5 text-bright">Page {page} of {totalPages}</div>
              <Button variant="default" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages}>Next</Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 px-3 py-1.5 text-[11px] text-mute">
          <span>
            Inventory value{" "}
            <span className="num text-dim">
              {costMoney(rows.reduce((s, i) => s + i.stockG * i.pricePerG, 0), rows.filter((i) => i.stockG > 0 && !isPriced(i)).length)}
            </span>{" "}
            across the {rows.length} shown
          </span>
          <span>All figures in {shownCode()}.</span>
        </div>
      </section>

      {autoFillIds && (
        <AutoFillReview
          ids={autoFillIds}
          identity={fromLinks}
          onClose={() => {
            setAutoFillIds(null);
            setSelected(new Set());
            setSelecting(false);
          }}
        />
      )}

      {photoIds && (
        <BulkPhotos
          materials={ingredients.filter((i) => photoIds.includes(i.id))}
          photos={photos}
          onClose={() => {
            setPhotoIds(null);
            setSelected(new Set());
            setSelecting(false);
          }}
        />
      )}

      {bulkEditOpen && (
        <BulkEditModal
          ids={Array.from(selected)}
          open={bulkEditOpen}
          onClose={() => setBulkEditOpen(false)}
          onComplete={() => {
            setBulkEditOpen(false);
            setSelected(new Set());
            setSelecting(false);
          }}
        />
      )}

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          submessage={undoToast.stock ? "Stock changed" : undefined}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={deleteModalOpen}
        count={selected.size}
        itemName="material"
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        loading={isDeleting}
      />

      {selecting && selected.size > 0 && (
        <SelectionBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={can("materials", "full") ? handleBulkDelete : undefined}>
          {canEdit && (
            <>
              <Button onClick={() => setBulkEditOpen(true)}>Edit</Button>
              <Button onClick={() => setPhotoIds(Array.from(selected))}>Get photos</Button>
              <Button onClick={handleBulkEnrich}>Auto-fill</Button>
            </>
          )}
        </SelectionBar>
      )}


      <DilutionCalculator
        library={ingredients}
        open={diluting}
        onClose={() => setDiluting(false)}
      />

      <MaterialImport rates={rates}
        library={ingredients}
        open={importing}
        onClose={() => setImporting(false)}
      />

      {modalOpen && (
        <MaterialModal
          rates={rates}
          key={editing?.id ?? "new"}
          material={editing}
          library={ingredients}
          open={true}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          onDeleted={(id, name) => {
            setUndoToast({
              ids: [id],
              count: 1,
              expiresAt: Date.now() + 10000,
              message: `Deleted ${name}`,
            });
            setUndoNow(Date.now());
          }}
        />
      )}
    </div>
  );
}
