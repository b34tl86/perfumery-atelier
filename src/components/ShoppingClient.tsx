"use client";

import Link from "next/link";
import { useMemo, useState, useRef, useEffect } from "react";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  SearchInput,
  SelectionCheck,
  SortTh,
  Stat,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
  PageHeader,
} from "./ui";
import { grams } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount, costMoney, money } from "@/lib/currency";
import { calculateMaterialPurchase, calculatePlannedShortfall, preferredOffer } from "@/lib/material-costing";
import { levelOf, live, needsBuying, toBuyList } from "@/lib/benchCounts";
import { useBenchPrefs } from "./bench-prefs";
import { TONE_COLOUR, shoppingTone } from "@/lib/tone";
import type { Column } from "@/lib/export";
import { MaterialModal } from "./MaterialModal";
import { receiveOrder, adjustStock } from "@/app/actions";

interface Need {
  ingredient: Ingredient;
  required: number;
  /** Grams picked by hand in the plan, bought as typed. */
  picked: number;
  shortfall: number;
  reasons: string[];
}

type SupplierFilter = "all" | "with" | "without" | "ordered" | "skipped";
/** What the list holds besides the plan. It opens on what the sidebar and the Bench call "to buy". */
type Source = "restock" | "wishlist" | "both" | "plan";
type ExportFormat = "text" | "csv" | "markdown";

/**
 * Ids for the undo history. A monotonic counter rather than Math.random():
 * these only need to be unique within a session, and reading a random number
 * makes a handler impure as far as React's compiler rules are concerned.
 */
let actionSeq = 0;
const REMOVED_KEY = "perfumery_removed_materials";
const SOURCE_LABEL: Record<Source, string> = {
  restock: "Restock",
  wishlist: "Wishlist",
  both: "Restock and wishlist",
  plan: "Plan only",
};
const nextActionId = () => `action-${++actionSeq}`;

// ─── Order list popup ──────────────────────────────────────────────────────────
function OrderListModal({
  needs,
  bySupplier,
  total,
  onClose,
}: {
  needs: (Need & { packs: number; buyG: number; cost: number; supplier: string })[];
  bySupplier: { supplier: string; lines: (Need & { packs: number; buyG: number; cost: number })[] }[];
  total: number;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("text");
  const textRef = useRef<HTMLPreElement>(null);
  const unpriced = needs.filter((l) => l.cost <= 0).length;

  const plainText = useMemo(() => {
    const lines: string[] = [];
    for (const g of bySupplier) {
      lines.push(g.supplier);
      lines.push("─".repeat(Math.min(g.supplier.length + 2, 40)));
      for (const l of g.lines) {
        const packNote = l.packs ? ` (${l.packs} pack${l.packs > 1 ? "s" : ""})` : "";
        lines.push(`  ${l.ingredient.name}  ·  ${grams(l.buyG)}${packNote}`);
      }
      lines.push("");
    }
    if (total > 0) lines.push(`Total: ${costMoney(total, unpriced)}`);
    return lines.join("\n");
  }, [bySupplier, total, unpriced]);

  const csvText = useMemo(() => {
    const header = "Supplier,Material,Shortfall (g),Order (g),Packs,Cost,Reasons";
    const rows = bySupplier.flatMap((g) =>
      g.lines.map((l) =>
        [
          `"${g.supplier}"`,
          `"${l.ingredient.name}"`,
          amount(l.shortfall),
          amount(l.buyG),
          l.packs || "",
          l.cost > 0 ? amount(l.cost) : "",
          `"${l.reasons.join("; ")}"`,
        ].join(",")
      )
    );
    return [header, ...rows].join("\n");
  }, [bySupplier]);

  const markdownText = useMemo(() => {
    const lines: string[] = ["# Purchase Order", ""];
    for (const g of bySupplier) {
      const subtotal = g.lines.reduce((s, l) => s + l.cost, 0);
      lines.push(`## ${g.supplier} — ${money(subtotal)}`);
      lines.push("");
      lines.push("| Material | Shortfall | Order | Packs | Cost |");
      lines.push("|---|---:|---:|---:|---:|");
      for (const l of g.lines) {
        lines.push(
          `| ${l.ingredient.name} | ${grams(l.shortfall)} | ${grams(l.buyG)} | ${l.packs || "—"} | ${costMoney(l.cost, l.cost > 0 ? 0 : 1)} |`
        );
      }
      lines.push("");
    }
    lines.push(`**Total: ${costMoney(total, unpriced)}**`);
    return lines.join("\n");
  }, [bySupplier, total, unpriced]);

  const text = format === "csv" ? csvText : format === "markdown" ? markdownText : plainText;
  const filename = format === "csv" ? "purchase-order.csv" : format === "markdown" ? "purchase-order.md" : "purchase-order.txt";

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
  };

  const handleDownload = () => {
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl rounded border border-ink-700 bg-ink-950 shadow-2xl flex flex-col max-h-[85vh]">
        {/* Modal header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-ink-800 shrink-0">
          <h2 className="text-[12px] font-semibold text-bright">Export order list</h2>
          <div className="flex items-center gap-3">
            {/* Format toggle */}
            <div className="inline-flex items-center rounded border border-ink-700 bg-ink-900 p-0.5 text-[11px]">
              {(
                [
                  { key: "text", label: "Text" },
                  { key: "csv", label: "CSV" },
                  { key: "markdown", label: "Markdown" },
                ] as { key: ExportFormat; label: string }[]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFormat(f.key)}
                  className={`rounded px-2.5 py-1 transition-colors font-medium ${
                    format === f.key
                      ? "bg-ink-700 text-bright"
                      : "text-mute hover:text-dim"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              className="text-mute hover:text-bright text-lg leading-none px-1 transition-colors"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        {/* Preview */}
        <pre
          ref={textRef}
          className="flex-1 overflow-auto p-4 text-[11px] font-mono leading-relaxed text-dim bg-ink-950 whitespace-pre"
        >
          {text}
        </pre>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-ink-800 bg-ink-900/60 shrink-0">
          <span className="text-[11px] text-mute">
            {bySupplier.reduce((s, g) => s + g.lines.length, 0)} items · {bySupplier.length} supplier{bySupplier.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-[11px] font-medium text-bright hover:border-jade hover:text-jade transition-colors"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded bg-jade px-3 py-1.5 text-[11px] font-medium text-ink-950 hover:brightness-110 transition-all"
            >
              Download {format === "csv" ? ".csv" : ".md"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────
export function ShoppingClient({
  formulas,
  accords,
  ingredients,
  alcoholPricePerG,
  tableRowsPerPage = 25,
  rates,
  focusId,
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  ingredients: Ingredient[];
  alcoholPricePerG: number;
  tableRowsPerPage?: number;
  rates?: Record<string, number>;
  /** A material another page sent here to be ordered: first in the list, and marked. */
  focusId?: string;
}) {
  const { lowStockFloorG } = useBenchPrefs();
  const focus = focusId ? live(ingredients).find((i) => i.id === focusId) : undefined;
  // Batch plan state — maps id → {mass, type}. A material's mass is grams to buy.
  const [plan, setPlan] = useState<Record<string, { mass: number; type: "formula" | "accord" | "material" }>>(() =>
    // Owned but with no shortfall (out of stock, no level set): picked, so the link still finds it.
    focus && focus.owned && !needsBuying(focus, lowStockFloorG)
      ? { [focus.id]: { mass: preferredOffer(focus)?.packSizeG || 100, type: "material" } }
      : {},
  );
  const [source, setSource] = useState<Source>(focus && !focus.owned ? "wishlist" : "restock");
  const [editingMaterial, setEditingMaterial] = useState<Ingredient | null>(null);
  const [selectedSuppliers, setSelectedSuppliers] = useState<Record<string, string>>({});
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  /**
   * Materials deleted from the order list, kept in this browser so a reload does
   * not bring them back. Picking one again, or Restore, brings it back.
   */
  const [removedIds, setRemovedIdsState] = useState<Set<string>>(new Set());
  // Saved where it changes, not from an effect: an effect would also run on mount
  // and could write the empty list over the stored one.
  const setRemovedIds = (update: Set<string> | ((prev: Set<string>) => Set<string>)) =>
    setRemovedIdsState((prev) => {
      const next = typeof update === "function" ? update(prev) : update;
      try {
        localStorage.setItem(REMOVED_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  const [history, setHistory] = useState<Array<{ id: string; label: string; undo: () => void }>>([]);
  const [lastToast, setLastToast] = useState<{ id: string; message: string; undo: () => void; expiresAt: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const [page, setPage] = useState(1);

  // Multi-selection state
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isBulkActing, setIsBulkActing] = useState(false);

  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<"name" | "shortfall" | "order" | "supplier">("shortfall");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [batchSearch, setBatchSearch] = useState("");
  const [materialSearch, setMaterialSearch] = useState("");
  const [receivingIds, setReceivingIds] = useState<Set<string>>(new Set());
  const [orderedIds, setOrderedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const stored = localStorage.getItem(REMOVED_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored) setRemovedIdsState(new Set(JSON.parse(stored)));
    } catch {}
  }, []);

  useEffect(() => {
    if (focusId) document.getElementById("shopping-focus")?.scrollIntoView({ block: "center" });
  }, [focusId]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("perfumery_ordered_materials");
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOrderedIds(new Set(JSON.parse(stored)));
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("perfumery_ordered_materials", JSON.stringify([...orderedIds]));
    } catch {}
  }, [orderedIds]);

  useEffect(() => {
    if (!lastToast) return;
    const interval = setInterval(() => setUndoNow(Date.now()), 1000);
    const timeout = setTimeout(() => {
      setLastToast(null);
    }, Math.max(0, lastToast.expiresAt - Date.now()));
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [lastToast]);

  useEffect(() => () => {
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
  }, []);

  const showToast = (id: string, message: string, undo: () => void) => {
    setLastToast({
      id,
      message,
      undo,
      expiresAt: Date.now() + 10000,
    });
    setUndoNow(Date.now());
  };

  // ─── Mark as Ordered Handler ──────────────────────────────────────────────
  const handleToggleOrdered = (id: string, name: string) => {
    const isNowOrdered = !orderedIds.has(id);
    setOrderedIds((prev) => {
      const next = new Set(prev);
      if (isNowOrdered) next.add(id);
      else next.delete(id);
      return next;
    });

    const action = {
      id: nextActionId(),
      label: isNowOrdered ? `Marked ${name} as Ordered` : `Unmarked ${name} as Ordered`,
      undo: () => {
        setOrderedIds((prev) => {
          const next = new Set(prev);
          if (isNowOrdered) next.delete(id);
          else next.add(id);
          return next;
        });
      },
    };
    setHistory((h) => [...h, action]);
    showToast(
      action.id,
      isNowOrdered ? `Marked ${name} as Ordered (pending delivery)` : `Unmarked ${name} as Ordered`,
      action.undo,
    );
  };

  // ─── Order Received Handler (Propagates to DB and Stock) ──────────────────
  const handleReceiveOrder = async (id: string, name: string, buyG: number) => {
    if (receivingIds.has(id) || buyG <= 0) return;
    setReceivingIds((prev) => new Set(prev).add(id));
    const wasOrdered = orderedIds.has(id);
    try {
      const res = await receiveOrder(id, buyG);
      if (res.ok) {
        // Clear ordered status
        if (wasOrdered) {
          setOrderedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }
        // Also skip it from the current order list since it is now delivered
        setSkippedIds((prev) => new Set(prev).add(id));
        const action = {
          id: nextActionId(),
          label: `Received ${grams(buyG)} of ${name} (Added to stock)`,
          undo: async () => {
            const fd = new FormData();
            fd.set("id", id);
            fd.set("delta", String(-buyG));
            await adjustStock(fd);
            if (wasOrdered) {
              setOrderedIds((prev) => new Set(prev).add(id));
            }
            setSkippedIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          },
        };
        setHistory((h) => [...h, action]);
        showToast(
          action.id,
          `Received ${grams(buyG)} of ${name} · Stock updated to ${grams(res.newStock ?? 0)}`,
          action.undo,
        );
      }
    } finally {
      setReceivingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // ─── Undo management ──────────────────────────────────────────────────────
  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    last.undo();
    setHistory((prev) => prev.slice(0, -1));
    setLastToast(null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (history.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [history]);

  const handleToggleSkip = (id: string, name: string) => {
    const isCurrentlySkipped = skippedIds.has(id);
    if (!isCurrentlySkipped) {
      setSkippedIds((prev) => new Set(prev).add(id));
      const action = {
        id: nextActionId(),
        label: `Skipped ${name}`,
        undo: () => {
          setSkippedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        },
      };
      setHistory((h) => [...h, action]);
      showToast(action.id, `Skipped ${name}`, action.undo);
    } else {
      setSkippedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      const action = {
        id: nextActionId(),
        label: `Restored ${name}`,
        undo: () => {
          setSkippedIds((prev) => new Set(prev).add(id));
        },
      };
      setHistory((h) => [...h, action]);
      showToast(action.id, `Restored ${name}`, action.undo);
    }
  };

  const handleRemoveBatchItem = (id: string, name: string) => {
    const existing = plan[id];
    if (!existing) return;
    setPlan((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
    const action = {
      id: nextActionId(),
      label: `Removed ${name}`,
      undo: () => {
        setPlan((p) => ({ ...p, [id]: existing }));
      },
    };
    setHistory((h) => [...h, action]);
    showToast(action.id, `Removed ${name} from plan`, action.undo);
  };

  const handleSupplierChange = (ingredientId: string, ingredientName: string, newSupplier: string) => {
    const prev = selectedSuppliers[ingredientId];
    setSelectedSuppliers((p) => ({ ...p, [ingredientId]: newSupplier }));
    const action = {
      id: nextActionId(),
      label: `Supplier for ${ingredientName}`,
      undo: () => {
        setSelectedSuppliers((p) => {
          const next = { ...p };
          if (prev !== undefined) next[ingredientId] = prev;
          else delete next[ingredientId];
          return next;
        });
      },
    };
    setHistory((h) => [...h, action]);
  };

  // ─── Needs computation ───────────────────────────────────────────────────
  const needs = useMemo(() => {
    const acc = new Map<string, Need>();
    const touch = (ing: Ingredient) =>
      acc.get(ing.id) ??
      acc.set(ing.id, { ingredient: ing, required: 0, picked: 0, shortfall: 0, reasons: [] }).get(ing.id)!;

    // A deleted material stays loaded so a formula can still resolve it, but
    // it is not something to restock or to buy for the first time.
    if (source === "restock" || source === "both")
      for (const i of toBuyList(ingredients, lowStockFloorG)) touch(i).reasons.push("Low stock");
    if (source === "wishlist" || source === "both")
      for (const i of live(ingredients)) if (!i.owned) touch(i).reasons.push("Wishlist");

    for (const [id, { mass, type }] of Object.entries(plan)) {
      if (!mass) continue;
      if (type === "material") {
        const ing = ingredients.find((i) => i.id === id);
        if (!ing) continue;
        const n = touch(ing);
        n.picked += mass;
        if (!n.reasons.includes("Picked")) n.reasons.push("Picked");
        continue;
      }
      let components: import("@/db/schema").Component[];
      let concentration: number;
      let label: string;

      if (type === "formula") {
        const f = formulas.find((f) => f.id === id);
        if (!f) continue;
        components = f.components;
        concentration = f.concentration;
        label = f.name;
      } else {
        const a = accords.find((a) => a.id === id);
        if (!a) continue;
        components = a.components;
        concentration = 100;
        label = a.name;
      }

      const analysis = analyseFormula(components, ingredients, accords, {
        concentration,
        alcoholPricePerG,
      });
      for (const { line, grams: g } of scaleToMass(analysis, mass)) {
        const n = touch(line.ingredient);
        n.required += (g * line.dilution) / 100;
        if (!n.reasons.includes(label)) n.reasons.push(label);
      }
    }

    for (const n of acc.values()) {
      n.shortfall = calculatePlannedShortfall({
        requiredG: n.required,
        pickedG: n.picked,
        // Only picked: buy exactly that, with no top-up to the reorder level.
        needsTopUp: n.reasons.some((r) => r !== "Picked"),
        stockG: n.ingredient.stockG,
        reorderG: levelOf(n.ingredient, lowStockFloorG),
        owned: n.ingredient.owned,
      });
    }

    return [...acc.values()].filter((n) => n.shortfall > 0 && (n.ingredient.id === focusId || !removedIds.has(n.ingredient.id)));
  }, [plan, source, focusId, formulas, accords, ingredients, alcoholPricePerG, lowStockFloorG, removedIds]);

  const bySupplier = useMemo(() => {
    const groups = new Map<
      string,
      { supplier: string; lines: (Need & { packs: number; buyG: number; cost: number })[] }
    >();
    for (const n of needs) {
      if (skippedIds.has(n.ingredient.id)) continue;
      const explicit = selectedSuppliers[n.ingredient.id];
      if (explicit === "SKIP") continue;
      const offer = explicit
        ? n.ingredient.suppliers.find((o) => o.name === explicit)
        : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
      const key = offer?.name || "· no supplier ·";
      const purchase = calculateMaterialPurchase(n.shortfall, offer, n.ingredient.pricePerG);
      const g = groups.get(key) ?? { supplier: key, lines: [] };
      g.lines.push({ ...n, ...purchase });
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => a.supplier.localeCompare(b.supplier));
  }, [needs, selectedSuppliers, skippedIds]);

  const total = bySupplier.reduce((s, g) => s + g.lines.reduce((t, l) => t + l.cost, 0), 0);
  const unpriced = bySupplier.reduce((s, g) => s + g.lines.filter((l) => l.cost <= 0).length, 0);
  const restockCount = toBuyList(ingredients, lowStockFloorG).length;
  const wishlistCount = live(ingredients).filter((i) => !i.owned).length;

  // Supplier filter counts
  const unskippedNeeds = needs.filter((n) => !skippedIds.has(n.ingredient.id));
  const withSupplier = unskippedNeeds.filter((n) => n.ingredient.suppliers.length > 0).length;
  const withoutSupplier = unskippedNeeds.filter((n) => n.ingredient.suppliers.length === 0).length;
  const orderedCount = unskippedNeeds.filter((n) => orderedIds.has(n.ingredient.id)).length;
  const skippedCount = needs.filter((n) => skippedIds.has(n.ingredient.id)).length;

  // Filtered + sorted needs for the materials list
  const allReasons = useMemo(() => {
    const r = new Set<string>();
    for (const n of needs) {
      for (const reason of n.reasons) r.add(reason);
    }
    return Array.from(r).sort();
  }, [needs]);

  const allFamilies = useMemo(() => {
    const f = new Set<string>();
    for (const n of needs) {
      if (n.ingredient.family) f.add(n.ingredient.family);
    }
    return Array.from(f).sort();
  }, [needs]);

  const filteredNeeds = useMemo(() => {
    let list = [...needs];

    // Reason filter
    if (reasonFilter !== "all") {
      list = list.filter((n) => n.reasons.includes(reasonFilter));
    }

    // Family filter
    if (familyFilter !== "all") {
      list = list.filter((n) => n.ingredient.family === familyFilter);
    }

    // Supplier filter (status or specific name)
    if (supplierFilter === "with") list = list.filter((n) => !skippedIds.has(n.ingredient.id) && n.ingredient.suppliers.length > 0);
    else if (supplierFilter === "without") list = list.filter((n) => !skippedIds.has(n.ingredient.id) && n.ingredient.suppliers.length === 0);
    else if (supplierFilter === "ordered") list = list.filter((n) => !skippedIds.has(n.ingredient.id) && orderedIds.has(n.ingredient.id));
    else if (supplierFilter === "skipped") list = list.filter((n) => skippedIds.has(n.ingredient.id));
    else if (supplierFilter !== "all") {
      list = list.filter((n) => {
        const explicit = selectedSuppliers[n.ingredient.id];
        const offer = explicit
          ? n.ingredient.suppliers.find((o) => o.name === explicit)
          : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
        return (offer?.name ?? "· no supplier ·") === supplierFilter;
      });
    }

    // Material Search filter
    if (materialSearch) {
      const q = materialSearch.toLowerCase();
      list = list.filter((n) => n.ingredient.name.toLowerCase().includes(q) || (n.ingredient.cas || "").toLowerCase().includes(q));
    }

    // Sort
    list.sort((a, b) => {
      if (a.ingredient.id === focusId) return -1;
      if (b.ingredient.id === focusId) return 1;
      let cmp = 0;
      if (sortField === "name") {
        cmp = a.ingredient.name.localeCompare(b.ingredient.name);
      } else if (sortField === "shortfall") {
        cmp = a.shortfall - b.shortfall;
      } else if (sortField === "order") {
        const getOrder = (n: Need) => {
          const exp = selectedSuppliers[n.ingredient.id];
          const offer = exp
            ? n.ingredient.suppliers.find((o) => o.name === exp)
            : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
          return calculateMaterialPurchase(n.shortfall, offer).buyG;
        };
        cmp = getOrder(a) - getOrder(b);
      } else if (sortField === "supplier") {
        const getName = (n: Need) => {
          const exp = selectedSuppliers[n.ingredient.id];
          const offer = exp
            ? n.ingredient.suppliers.find((o) => o.name === exp)
            : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
          return offer?.name ?? "zzz";
        };
        cmp = getName(a).localeCompare(getName(b));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [needs, supplierFilter, materialSearch, reasonFilter, familyFilter, sortField, sortDir, selectedSuppliers, skippedIds, orderedIds, focusId]);

  const PAGE_SIZE = tableRowsPerPage;
  const totalPages = Math.ceil(filteredNeeds.length / PAGE_SIZE);
  const paginatedNeeds = filteredNeeds.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const picked = selecting ? paginatedNeeds.filter((n) => selected.has(n.ingredient.id)) : [];
  const allShown = paginatedNeeds.length > 0 && picked.length === paginatedNeeds.length;

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllShown = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShown) paginatedNeeds.forEach((n) => next.delete(n.ingredient.id));
      else paginatedNeeds.forEach((n) => next.add(n.ingredient.id));
      return next;
    });
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "name" ? "asc" : "desc");
    }
  };

  const handleBulkMarkOrdered = () => {
    if (selected.size === 0) return;
    const targetIds = Array.from(selected);
    const prevOrdered = new Set(orderedIds);
    setOrderedIds((prev) => {
      const next = new Set(prev);
      for (const id of targetIds) next.add(id);
      return next;
    });
    const action = {
      id: nextActionId(),
      label: `Marked ${targetIds.length} materials as Ordered`,
      undo: () => {
        setOrderedIds(prevOrdered);
      },
    };
    setHistory((h) => [...h, action]);
    showToast(action.id, `Marked ${targetIds.length} materials as Ordered`, action.undo);
    setSelected(new Set());
    setSelecting(false);
  };

  const handleBulkReceive = async () => {
    if (selected.size === 0) return;
    const selectedList = filteredNeeds.filter((n) => selected.has(n.ingredient.id));
    if (selectedList.length === 0) return;
    setIsBulkActing(true);
    try {
      const receivedItems: { id: string; name: string; buyG: number; wasOrdered: boolean }[] = [];
      for (const n of selectedList) {
        const explicit = selectedSuppliers[n.ingredient.id];
        const offer = explicit
          ? n.ingredient.suppliers.find((o) => o.name === explicit)
          : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
        const { buyG } = calculateMaterialPurchase(n.shortfall, offer);
        if (buyG <= 0) continue;
        const wasOrdered = orderedIds.has(n.ingredient.id);
        const res = await receiveOrder(n.ingredient.id, buyG);
        if (res.ok) {
          receivedItems.push({ id: n.ingredient.id, name: n.ingredient.name, buyG, wasOrdered });
        }
      }
      if (receivedItems.length > 0) {
        const recIds = new Set(receivedItems.map((r) => r.id));
        setOrderedIds((prev) => {
          const next = new Set(prev);
          for (const id of recIds) next.delete(id);
          return next;
        });
        setSkippedIds((prev) => {
          const next = new Set(prev);
          for (const id of recIds) next.add(id);
          return next;
        });
        const action = {
          id: nextActionId(),
          label: `Received ${receivedItems.length} materials into stock`,
          undo: async () => {
            for (const item of receivedItems) {
              const fd = new FormData();
              fd.set("id", item.id);
              fd.set("delta", String(-item.buyG));
              await adjustStock(fd);
            }
            setOrderedIds((prev) => {
              const next = new Set(prev);
              for (const item of receivedItems) {
                if (item.wasOrdered) next.add(item.id);
              }
              return next;
            });
            setSkippedIds((prev) => {
              const next = new Set(prev);
              for (const item of receivedItems) next.delete(item.id);
              return next;
            });
          },
        };
        setHistory((h) => [...h, action]);
        showToast(action.id, `Received ${receivedItems.length} materials into stock`, action.undo);
      }
      setSelected(new Set());
      setSelecting(false);
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleConfirmBulkSkip = () => {
    const targetIds = Array.from(selected);
    const prevSkipped = new Set(skippedIds);
    setSkippedIds((prev) => {
      const next = new Set(prev);
      for (const id of targetIds) next.add(id);
      return next;
    });
    const action = {
      id: nextActionId(),
      label: `Skipped ${targetIds.length} materials`,
      undo: () => {
        setSkippedIds(prevSkipped);
      },
    };
    setHistory((h) => [...h, action]);
    showToast(action.id, `Skipped ${targetIds.length} materials from order`, action.undo);
    setSelected(new Set());
    setSelecting(false);
    setDeleteModalOpen(false);
  };

  /** Takes the selected rows off the list; a picked material also leaves the plan. */
  const handleConfirmBulkDelete = () => {
    const targetIds = Array.from(selected);
    const prevRemoved = removedIds;
    const prevPlan = plan;
    setRemovedIds((prev) => new Set([...prev, ...targetIds]));
    setPlan((p) => {
      const next = { ...p };
      for (const id of targetIds) if (next[id]?.type === "material") delete next[id];
      return next;
    });
    const action = {
      id: nextActionId(),
      label: `Deleted ${targetIds.length} materials`,
      undo: () => {
        setRemovedIds(prevRemoved);
        setPlan(prevPlan);
      },
    };
    setHistory((h) => [...h, action]);
    showToast(action.id, `Deleted ${targetIds.length} material${targetIds.length === 1 ? "" : "s"} from the list`, action.undo);
    setSelected(new Set());
    setSelecting(false);
    setDeleteModalOpen(false);
  };

  // Batch plan helpers
  const plannedIds = new Set(Object.keys(plan).filter((id) => plan[id]?.mass > 0));
  const formulaOptions = formulas.filter(
    (f) =>
      !plannedIds.has(f.id) &&
      (!batchSearch || f.name.toLowerCase().includes(batchSearch.toLowerCase()))
  );
  const accordOptions = accords.filter(
    (a) =>
      !plannedIds.has(a.id) &&
      (!batchSearch || a.name.toLowerCase().includes(batchSearch.toLowerCase()))
  );

  const materialOptions = live(ingredients).filter(
    (i) =>
      !plannedIds.has(i.id) &&
      (!batchSearch || i.name.toLowerCase().includes(batchSearch.toLowerCase()))
  );
  /** A picked material starts at one pack from its preferred supplier, else 100 g. */
  const packOf = (i: Ingredient) =>
    (i.suppliers.find((o) => o.preferred) ?? i.suppliers[0])?.packSizeG || 0;

  const plannedItems = [
    ...formulas
      .filter((f) => plannedIds.has(f.id))
      .map((f) => ({ id: f.id, name: f.name, sub: `v${f.version}`, type: "formula" as const })),
    ...accords
      .filter((a) => plannedIds.has(a.id))
      .map((a) => ({ id: a.id, name: a.name, sub: a.family, type: "accord" as const })),
    ...ingredients
      .filter((i) => plan[i.id]?.type === "material" && plannedIds.has(i.id))
      .map((i) => ({ id: i.id, name: i.name, sub: i.family, type: "material" as const })),
  ];

  const [batchPickerOpen, setBatchPickerOpen] = useState(false);

  const orderRows = bySupplier.flatMap((g) =>
    g.lines.map((l) => ({ ...l, supplier: g.supplier }))
  );

  type ExportLine = typeof orderRows[number];
  const orderColumns: Column<ExportLine>[] = [
    { key: "supplier", header: "Supplier", value: (l) => l.supplier },
    { key: "material", header: "Material", value: (l) => l.ingredient.name },
    { key: "short", header: "Short (g)", value: (l) => amount(l.shortfall), align: "right" },
    { key: "order", header: "Order (g)", value: (l) => amount(l.buyG), align: "right" },
    { key: "packs", header: "Packs", value: (l) => l.packs || "", align: "right" },
    { key: "cost", header: "Cost", value: (l) => (l.cost > 0 ? amount(l.cost) : ""), align: "right" },
    { key: "why", header: "Reason", value: (l) => l.reasons.join("; ") },
  ];

  return (
    <div className="space-y-3 pb-8">
      {editingMaterial && (
        <MaterialModal
          material={editingMaterial}
          library={ingredients}
          open={!!editingMaterial}
          onClose={() => setEditingMaterial(null)}
          defaultTab="purchasing"
          shoppingMode={true}
          rates={rates}
        />
      )}

      {showOrderModal && bySupplier.length > 0 && (
        <OrderListModal
          needs={orderRows}
          bySupplier={bySupplier}
          total={total}
          onClose={() => setShowOrderModal(false)}
        />
      )}

      {/* ── Page header ── */}
      <PageHeader
        title="Shopping"
        meta="Purchase order: plan batch runs, restock inventory"
        actions={
          <>
          {history.length > 0 && (
            <Button
              type="button"
              size="md"
              onClick={handleUndo}
              className="flex items-center gap-1.5"
              title={`Undo: ${history[history.length - 1]?.label} (⌘Z)`}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h7a4 4 0 0 1 4 4v1" />
                <path d="M7 4L4 7l3 3" />
              </svg>
              <span>Undo</span>
              <span className="text-[11px] text-mute font-mono">({history.length})</span>
            </Button>
          )}
          {bySupplier.length > 0 && (
            <Button type="button" size="md" onClick={() => setShowOrderModal(true)}>
              Export list
            </Button>
          )}
          <ExportMenu rows={orderRows} columns={orderColumns} title="Purchase order" />
          </>
        }
      />

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Items in plan" value={plannedItems.length} />
        <Stat
          label="Materials needed"
          value={unskippedNeeds.length}
          sub={skippedCount > 0 ? `${skippedCount} skipped (session)` : SOURCE_LABEL[source].toLowerCase()}
          tone={unskippedNeeds.length ? "warn" : "ok"}
        />
        <Stat
          label="Missing supplier"
          value={withoutSupplier}
          tone={withoutSupplier ? "warn" : "ok"}
        />
        <Stat label="Est. cost" value={costMoney(total, unpriced)} sub={unpriced ? `${unpriced} unpriced, left out` : "at recorded prices"} />
      </div>

      {/* ── Batch plan panel ── */}
      <div className="rounded border border-ink-800 bg-ink-950">
        {/* Panel header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-ink-800">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-bright">Batch plan</span>
            {source === "plan" && (
              <span className="rounded bg-jade-muted px-1.5 py-0.5 text-[11px] font-semibold text-jade">
                Custom plan only
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value as Source);
                setReasonFilter("all"); // the reasons offered change with the list
                setPage(1);
              }}
              aria-label="What to list besides the plan"
              className="w-auto"
            >
              <option value="restock">Restock ({restockCount})</option>
              <option value="wishlist">Wishlist ({wishlistCount})</option>
              <option value="both">Restock and wishlist ({restockCount + wishlistCount})</option>
              <option value="plan">Plan only</option>
            </select>

            {/* Add to plan button */}
            <button
              type="button"
              onClick={() => setBatchPickerOpen(true)}
              className="flex items-center gap-1.5 rounded border border-jade bg-ink-900 px-2.5 py-1 text-[11px] font-semibold text-jade hover:bg-jade hover:text-ink-950 transition-colors"
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M6 2v8M2 6h8" />
              </svg>
              Add formula, accord or material
            </button>
          </div>
        </div>

        {/* Selected pills */}
        <div className="px-3 py-2.5 min-h-[44px]">
          {plannedItems.length === 0 ? (
            <p className="text-[11px] text-mute italic">
              No items planned yet — add formulas, accords or materials above.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {plannedItems.map((item) => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-1 rounded border border-ink-700 bg-ink-900 pl-2 pr-1 py-1"
                >
                  <span
                    className={`shrink-0 text-[11px] font-medium px-1 py-0.5 rounded ${
                      item.type === "material"
                        ? "bg-jade text-ink-950"
                        : item.type === "accord"
                          ? "bg-ink-700 text-jade"
                          : "bg-ink-700 text-dim"
                    }`}
                  >
                    {item.type === "material" ? "MAT" : item.type === "accord" ? "ACC" : "FML"}
                  </span>
                  <span className="text-[11px] font-medium text-bright whitespace-nowrap">
                    {item.name}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={plan[item.id]?.mass ?? ""}
                    onChange={(e) =>
                      setPlan((p) => ({
                        ...p,
                        [item.id]: { ...p[item.id], mass: Number(e.target.value) },
                      }))
                    }
                    className="num w-11 text-right bg-ink-800 border border-ink-700 rounded px-1 py-0.5 text-[11px] focus:border-jade outline-none ml-1"
                    placeholder="g"
                    aria-label={item.type === "material" ? `${item.name} grams to buy` : `${item.name} batch size in grams`}
                  />
                  <span className="text-[11px] text-mute shrink-0">g</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBatchItem(item.id, item.name)}
                    className="text-ink-600 hover:text-danger transition-colors leading-none px-0.5"
                    title={`Remove ${item.name}`}
                    aria-label={`Remove ${item.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          {source === "plan" && (
            <p className="mt-2 text-[11px] text-mute">
              Only what&apos;s in this plan is ordered. Low-stock and wishlist materials are left out.
            </p>
          )}
        </div>
      </div>

      {/* ── Add to plan modal ── */}
      {batchPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => { setBatchPickerOpen(false); setBatchSearch(""); }}
          />
          <div className="relative z-10 w-full max-w-md rounded border border-ink-700 bg-ink-950 shadow-2xl flex flex-col max-h-[80vh]">
            {/* Modal header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-800 shrink-0">
              <h2 className="text-[12px] font-semibold text-bright">Add to batch plan</h2>
              <button
                type="button"
                onClick={() => { setBatchPickerOpen(false); setBatchSearch(""); }}
                className="text-mute hover:text-bright text-lg leading-none px-1 transition-colors"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Search input */}
            <div className="px-4 py-2.5 border-b border-ink-800 shrink-0">
              <SearchInput
                autoFocus
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                onClear={() => setBatchSearch("")}
                placeholder="Search formulas, accords and materials…"
                aria-label="Search formulas, accords and materials"
              />
            </div>

            {/* Results list */}
            <div className="flex-1 overflow-y-auto">
              {formulaOptions.length === 0 && accordOptions.length === 0 && materialOptions.length === 0 ? (
                <div className="px-4 py-10 text-center text-[11px] text-mute">
                  {batchSearch ? `No results for "${batchSearch}"` : "All items are already in the plan."}
                </div>
              ) : null}

              {formulaOptions.length > 0 && (
                <div>
                  <div className="sticky top-0 px-4 py-1.5 text-[11px] font-semibold text-mute bg-ink-950/90 backdrop-blur-sm border-b border-ink-800/50 tracking-wide">
                    FORMULAS — {formulaOptions.length}
                  </div>
                  {formulaOptions.map((f) => {
                    const inPlan = plannedIds.has(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={inPlan}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-ink-900 transition-colors border-b border-ink-800/30 last:border-0 group disabled:opacity-40"
                        onClick={() => {
                          setPlan((p) => ({ ...p, [f.id]: { mass: 100, type: "formula" } }));
                        }}
                      >
                        <div>
                          <span className="text-[11px] font-medium text-bright group-hover:text-jade transition-colors">
                            {f.name}
                          </span>
                          <span className="text-[11px] text-mute ml-2">v{f.version}</span>
                        </div>
                        {inPlan ? (
                          <span className="text-[11px] text-jade">Added</span>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-ink-600 group-hover:text-jade transition-colors">
                            <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {accordOptions.length > 0 && (
                <div>
                  <div className="sticky top-0 px-4 py-1.5 text-[11px] font-semibold text-mute bg-ink-950/90 backdrop-blur-sm border-b border-ink-800/50 tracking-wide">
                    ACCORDS — {accordOptions.length}
                  </div>
                  {accordOptions.map((a) => {
                    const inPlan = plannedIds.has(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        disabled={inPlan}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-ink-900 transition-colors border-b border-ink-800/30 last:border-0 group disabled:opacity-40"
                        onClick={() => {
                          setPlan((p) => ({ ...p, [a.id]: { mass: 100, type: "accord" } }));
                        }}
                      >
                        <div>
                          <span className="text-[11px] font-medium text-bright group-hover:text-jade transition-colors">
                            {a.name}
                          </span>
                          <span className="text-[11px] text-mute ml-2">{a.family}</span>
                        </div>
                        {inPlan ? (
                          <span className="text-[11px] text-jade">Added</span>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-ink-600 group-hover:text-jade transition-colors">
                            <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              {materialOptions.length > 0 && (
                <div>
                  <div className="sticky top-0 px-4 py-1.5 text-[11px] font-semibold text-mute bg-ink-950/90 backdrop-blur-sm border-b border-ink-800/50 tracking-wide">
                    MATERIALS — {materialOptions.length}
                  </div>
                  {materialOptions.map((i) => {
                    const pack = packOf(i);
                    return (
                      <button
                        key={i.id}
                        type="button"
                        className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-ink-900 transition-colors border-b border-ink-800/30 last:border-0 group"
                        onClick={() => {
                          setPlan((p) => ({ ...p, [i.id]: { mass: pack || 100, type: "material" } }));
                          setRemovedIds((prev) => {
                            const next = new Set(prev);
                            next.delete(i.id);
                            return next;
                          });
                        }}
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-bright group-hover:text-jade transition-colors">
                            {i.name}
                          </span>
                          <span className="text-[11px] text-mute ml-2">{i.family}</span>
                          <div className="num text-[11px] text-mute">
                            {i.owned ? `In stock ${grams(i.stockG)}` : "Wishlist"}
                            {pack ? ` · ${grams(pack)} pack` : ""}
                          </div>
                        </div>
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="shrink-0 text-ink-600 group-hover:text-jade transition-colors">
                          <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                        </svg>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-ink-800 bg-ink-900/60 shrink-0">
              <span className="text-[11px] text-mute">
                {plannedItems.length} item{plannedItems.length !== 1 ? "s" : ""} in plan
              </span>
              <button
                type="button"
                onClick={() => { setBatchPickerOpen(false); setBatchSearch(""); }}
                className="rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-[11px] font-medium text-bright hover:border-jade hover:text-jade transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Materials order list ── */}
      <div className="ov-card overflow-hidden">
        {/* Single compact filter bar */}
        <div className="flex flex-wrap items-end gap-3 px-3 py-2 bg-ink-900 border-b border-ink-700">
          <div className="min-w-[140px] flex-1">
            <label>Search</label>
            <SearchInput
              value={materialSearch}
              onChange={(e) => {
                setMaterialSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setMaterialSearch("");
                setPage(1);
              }}
              placeholder="Search materials…"
            />
          </div>
          <div className="w-44">
            <label>Supplier / Status</label>
            <select
              value={supplierFilter}
              onChange={(e) => {
                setSupplierFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses & suppliers</option>
              <optgroup label="Status">
                <option value="with">With supplier ({withSupplier})</option>
                <option value="without">No supplier ({withoutSupplier})</option>
                {orderedCount > 0 && <option value="ordered">Ordered ({orderedCount})</option>}
                {skippedCount > 0 && <option value="skipped">Skipped ({skippedCount})</option>}
              </optgroup>
              <optgroup label="Specific Suppliers">
                {bySupplier.map((g) => (
                  <option key={g.supplier} value={g.supplier}>
                    {g.supplier} ({g.lines.length})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="w-28">
            <label>Family</label>
            <select
              value={familyFilter}
              onChange={(e) => {
                setFamilyFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              {allFamilies.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="w-28">
            <label>Reason</label>
            <select
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              {allReasons.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col justify-end pb-[7px] pl-1">
            <span className="text-[11px] text-mute tabular-nums leading-none">
              {filteredNeeds.length}/{needs.length}
            </span>
          </div>
          {removedIds.size > 0 && (
            <div className="flex flex-col justify-end pb-[5px] pl-1">
              <button
                type="button"
                onClick={() => setRemovedIds(new Set())}
                className="text-[11px] text-mute underline hover:text-jade leading-none"
              >
                {removedIds.size} deleted · Restore
              </button>
            </div>
          )}
        </div>

        {filteredNeeds.length === 0 ? (
          <Empty>
            {needs.length === 0
              ? "Nothing to order. Add items to the batch plan above."
              : "No materials match the current filter."}
          </Empty>
        ) : (
          <TableWrap fit>
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-8 shrink-0" align="center">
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
                  sort={sortField}
                  desc={sortDir === "desc"}
                  onSort={handleSort}
                  leftAccessory={
                    <button
                      type="button"
                      onClick={() => {
                        if (selecting) setSelected(new Set());
                        setSelecting(!selecting);
                      }}
                      disabled={filteredNeeds.length === 0}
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
                  Material
                </SortTh>
                <SortTh k="shortfall" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} align="right">
                  Short
                </SortTh>
                <SortTh k="order" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} align="right">
                  Order
                </SortTh>
                <SortTh k="supplier" sort={sortField} desc={sortDir === "desc"} onSort={handleSort}>
                  Supplier
                </SortTh>
                <Th align="right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {paginatedNeeds.map((n, index) => {
                const isSkipped = skippedIds.has(n.ingredient.id);
                const isOrdered = orderedIds.has(n.ingredient.id);
                // One colour signal per row, on the bar: see lib/tone.
                const barColor =
                  TONE_COLOUR[
                    shoppingTone({
                      owned: n.ingredient.owned,
                      stockG: n.ingredient.stockG,
                      skipped: isSkipped,
                      ordered: isOrdered,
                    })
                  ];
                const isReceiving = receivingIds.has(n.ingredient.id);
                const explicit = selectedSuppliers[n.ingredient.id];
                const offer = explicit
                  ? n.ingredient.suppliers.find((o) => o.name === explicit)
                  : (n.ingredient.suppliers.find((o) => o.preferred) ?? n.ingredient.suppliers[0]);
                const { buyG, packs } = calculateMaterialPurchase(n.shortfall, offer);
                const noSupplier = n.ingredient.suppliers.length === 0;

                return (
                  <Tr
                    key={n.ingredient.id}
                    id={n.ingredient.id === focusId ? "shopping-focus" : undefined}
                    className={`
                      ${n.ingredient.id === focusId ? "bg-jade-muted outline outline-2 -outline-offset-2 outline-jade" : ""}
                      ${selecting ? "select-none" : ""}
                      ${isSkipped ? "opacity-40 bg-ink-950/50" : ""}
                    `}
                    onClick={selecting ? () => toggleOne(n.ingredient.id) : undefined}
                  >
                    {selecting && (
                      <Td align="center" className="w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <SelectionCheck
                          checked={selected.has(n.ingredient.id)}
                          delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                          onChange={() => toggleOne(n.ingredient.id)}
                          ariaLabel={`Select ${n.ingredient.name}`}
                        />
                      </Td>
                    )}

                    {/* Material Name + meta */}
                    <Td>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-3.5 shrink-0"
                          style={{
                            backgroundColor: barColor,
                            opacity: isSkipped ? 0.3 : 0.85,
                          }}
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            if (selecting) {
                              e.stopPropagation();
                              toggleOne(n.ingredient.id);
                            } else {
                              setEditingMaterial(n.ingredient);
                            }
                          }}
                          className={`font-display text-[14px] italic text-left leading-tight transition-colors truncate max-w-md ${
                            isSkipped ? "line-through text-mute" : "text-bright hover:text-jade"
                          }`}
                        >
                          {n.ingredient.name}
                        </button>
                        {isOrdered && !isSkipped && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded border border-warn/40 bg-warn/15 text-warn font-semibold">
                            Ordered
                          </span>
                        )}
                        {isSkipped && (
                          <span className="text-[11px] px-1 py-0.5 rounded bg-ink-800 text-mute">
                            Skipped
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 pl-3.5 flex-wrap">
                        {noSupplier ? (
                          <span className="text-[11px] text-dim font-medium">No supplier</span>
                        ) : (
                          <span className="text-[11px] text-mute truncate">
                            {offer?.name ?? n.ingredient.suppliers[0]?.name}
                          </span>
                        )}
                        {n.reasons.map((r) => (
                          <span key={r} className="text-[11px] text-mute">
                            {r}
                          </span>
                        ))}
                      </div>
                    </Td>

                    {/* Shortfall */}
                    <Td align="right">
                      <div
                        className={`text-xs num font-medium ${isSkipped ? "line-through text-mute" : "text-bright"}`}
                      >
                        −{grams(n.shortfall)}
                      </div>
                      <div className="text-[11px] text-mute">short</div>
                    </Td>

                    {/* Order amount */}
                    <Td align="right">
                      <div className={`text-xs font-medium num ${isSkipped ? "line-through text-mute" : "text-jade"}`}>
                        {grams(buyG)}
                      </div>
                      {packs > 0 && (
                        <div className="text-[11px] text-mute">{packs} pk</div>
                      )}
                    </Td>

                    {/* Supplier picker */}
                    <Td onClick={(e) => e.stopPropagation()} className="w-40">
                      {noSupplier ? (
                        <button
                          type="button"
                          onClick={() => setEditingMaterial(n.ingredient)}
                          className="tap text-[11px] text-jade hover:underline flex items-center gap-1"
                        >
                          + Add supplier
                        </button>
                      ) : (
                        <select
                          disabled={isSkipped}
                          className="w-full bg-ink-900 border border-ink-700 rounded px-1.5 py-1 text-[11px] text-dim focus:border-jade outline-none disabled:opacity-40"
                          value={explicit ?? (offer?.name ?? "")}
                          onChange={(e) => handleSupplierChange(n.ingredient.id, n.ingredient.name, e.target.value)}
                          aria-label={`Supplier for ${n.ingredient.name}`}
                        >
                          {n.ingredient.suppliers.map((s) => (
                            <option key={s.name} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </Td>

                    {/* Action buttons */}
                    <Td align="right" onClick={(e) => e.stopPropagation()} className="w-36">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isSkipped && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleOrdered(n.ingredient.id, n.ingredient.name)}
                              className={`tap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                isOrdered
                                  ? "border border-warn/30 bg-warn/20 text-warn hover:bg-warn/30"
                                  : "border border-ink-700 bg-ink-900 text-mute hover:text-dim hover:border-ink-600"
                              }`}
                              title={isOrdered ? "Click to unmark as ordered" : "Mark as ordered with supplier (pending delivery)"}
                            >
                              {isOrdered ? "Ordered" : "Order"}
                            </button>

                            <button
                              type="button"
                              disabled={isReceiving}
                              onClick={() => handleReceiveOrder(n.ingredient.id, n.ingredient.name, buyG)}
                              className="tap rounded border border-jade/40 bg-jade/10 px-2 py-0.5 text-[11px] font-medium text-jade hover:bg-jade/20 hover:border-jade transition-colors disabled:opacity-50"
                              title={`Mark ${grams(buyG)} received and propagate directly into laboratory stock`}
                            >
                              {isReceiving ? "…" : "Received"}
                            </button>
                          </>
                        )}

                        {isSkipped ? (
                          <button
                            type="button"
                            onClick={() => handleToggleSkip(n.ingredient.id, n.ingredient.name)}
                            className="tap rounded px-1.5 py-0.5 text-[11px] font-medium text-jade hover:bg-jade/10 border border-jade/30 transition-colors"
                            title="Restore material to order"
                            aria-label={`Restore ${n.ingredient.name}`}
                          >
                            Undo
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleSkip(n.ingredient.id, n.ingredient.name)}
                            className="tap h-6 w-6 flex items-center justify-center rounded text-mute hover:text-danger hover:bg-danger/10 transition-colors text-sm font-medium leading-none"
                            title="Skip this material (session only)"
                            aria-label={`Skip ${n.ingredient.name}`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}

        {/* Table footer total */}
        {needs.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-ink-700 bg-ink-850/60">
            <span className="text-[11px] text-mute">
              {withoutSupplier > 0 && (
                <span className="text-danger mr-2">
                  {withoutSupplier} missing supplier
                </span>
              )}
              {unskippedNeeds.length} active materials
              {skippedCount > 0 && ` · ${skippedCount} skipped`}
            </span>
            <span className="num text-[12px] font-semibold text-bright">{costMoney(total, unpriced)}</span>
          </div>
        )}

        {/* Pagination controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-700 bg-ink-850/60 px-4 py-3 text-xs">
            <span className="text-mute">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredNeeds.length)} of {filteredNeeds.length}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="default" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="px-2 text-mute">
                {page} / {totalPages}
              </span>
              <Button variant="default" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Floating Undo Toast ── */}
      {lastToast && (
        <UndoToastBottom
          message={lastToast.message}
          submessage="Order list and stock only; your library is unchanged"
          secondsLeft={Math.max(0, Math.ceil((lastToast.expiresAt - undoNow) / 1000))}
          onUndo={() => {
            lastToast.undo();
            setLastToast(null);
            setHistory((h) => h.slice(0, -1));
          }}
          onDismiss={() => setLastToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={deleteModalOpen}
        count={selected.size}
        itemName="material"
        subtitle="They leave this order list, and picked amounts leave the plan. Nothing is deleted from your library. You can undo for 10 seconds."
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        loading={isBulkActing}
      />

      {selecting && selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50">
          <span className="text-sm font-medium text-bright">{selected.size} selected</span>
          <div className="flex gap-2">
            <Button variant="default" onClick={handleBulkMarkOrdered}>Mark Ordered</Button>
            <Button variant="default" onClick={handleBulkReceive} disabled={isBulkActing}>
              {isBulkActing ? "Receiving…" : "Receive"}
            </Button>
            <Button variant="default" onClick={handleConfirmBulkSkip}>Skip</Button>
            <Button variant="danger" onClick={() => setDeleteModalOpen(true)}>Delete</Button>
            <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}
    </div>
  );
}
