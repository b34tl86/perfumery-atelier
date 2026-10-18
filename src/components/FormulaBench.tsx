"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Accord, Component, Formula, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import { addMaterialDilution, branchFormula, saveFormula, bulkEnrichIngredient, createQuickIngredient, convertFormulaToAccord } from "@/app/actions";
import { FormulaVisuals, OdourProfile } from "./FormulaVisuals";
import { calculateMaterialPurchase, calculateMaterialShortfall } from "@/lib/material-costing";
import { WeighMode, type WeighLine } from "./WeighMode";
import { useBenchPrefs } from "./bench-prefs";
import { MaterialHover } from "./MaterialHover";
import { MaterialModal } from "./MaterialModal";
import { PutBackButton } from "./PutBackButton";
import { AttachmentPanel } from "./AttachmentPanel";
import { ComponentPicker } from "./ComponentPicker";
import { LINE_FLAG_LABEL, costNote, ifraStatus, lineFlags, liveCopyOf } from "@/lib/formulaHealth";
import {
  getCostQtyServerSnapshot,
  getCostQtySnapshot,
  setCostQty,
  subscribeCostQty,
} from "./cost-qty-store";
import { BulkEditModal } from "./BulkEditModal";
import { Modal } from "./Modal";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  LinkButton,
  Meter,
  NoteTag,
  Panel,
  DataSection,
  SearchInput,
  SelectionCheck,
  Stat,
  StatusTag,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
} from "./ui";
import { FAMILIES, STATUSES, grams, labelize, n1, n2 } from "@/lib/format";
import { money } from "@/lib/currency";

/**
 * The strength a line is dosed at, chosen from the solutions the material is
 * actually kept at.
 *
 * Anything else is a custom strength, and a custom strength that gets used is
 * a bottle that now exists on the shelf — so it is written back to the
 * material, where the next formula will find it offered.
 */
function DilutionPicker({
  material,
  value,
  onChange,
}: {
  material: Ingredient;
  value: number;
  onChange: (next: number, previous: number) => void;
}) {
  const [custom, setCustom] = useState(false);
  const offered = [...new Set([100, material.dilution, ...material.dilutions])]
    .filter((d) => Number.isFinite(d) && d > 0 && d <= 100)
    .sort((a, b) => b - a);
  const known = offered.includes(value);

  if (custom || !known) {
    return (
      <span className="flex items-center justify-end gap-1">
        <input
          type="number"
          step="0.1"
          min="0.01"
          max="100"
          value={value}
          autoFocus={custom}
          onChange={(e) => onChange(Number(e.target.value), value)}
          onBlur={() => {
            setCustom(false);
            // Record the bottle this implies against the material itself.
            if (!offered.includes(value)) void addMaterialDilution(material.id, value);
          }}
          aria-label={`Dilution percent for ${material.name}`}
          className="num w-16 sm:w-20 text-right px-1.5 py-0.5 text-xs rounded border border-ink-700 bg-ink-900 focus:border-jade outline-none"
        />
      </span>
    );
  }

  return (
    <select
      value={String(value)}
      onChange={(e) => {
        if (e.target.value === "custom") {
          setCustom(true);
          return;
        }
        onChange(Number(e.target.value), value);
      }}
      aria-label={`Dilution for ${material.name}`}
      className="num w-16 sm:w-20 text-right px-1 py-0.5 text-xs rounded border border-ink-700 bg-ink-900 focus:border-jade outline-none"
    >
      {offered.map((d) => (
        <option key={d} value={d}>
          {d === 100 ? "—" : `${d}%`}
        </option>
      ))}
      <option value="custom">custom…</option>
    </select>
  );
}

/** The batch sizes a personal balance is actually used at. */
const BATCH_PRESETS = [5, 10, 25, 50, 100];

export function FormulaBench({
  formula,
  formulas = [],
  ingredients,
  accords,
  alcoholPricePerG,
  asideLead,
  aside,
}: {
  formula: Formula;
  formulas?: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  alcoholPricePerG: number;
  /**
   * Panels for the analysis column. They belong beside the sheet they
   * describe rather than a screen below it: the brief leads the column, the
   * rest follows the IFRA table.
   */
  asideLead?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const [components, setComponents] = useState<Component[]>(() => {
    return [...formula.components].sort((a, b) => {
      const nameA = a.kind === "accord"
        ? accords.find((x) => x.id === a.refId)?.name ?? "z"
        : ingredients.find((x) => x.id === a.refId)?.name ?? "z";
      const nameB = b.kind === "accord"
        ? accords.find((x) => x.id === b.refId)?.name ?? "z"
        : ingredients.find((x) => x.id === b.refId)?.name ?? "z";
      const ingA = a.kind === "ingredient" ? ingredients.find((i) => i.id === a.refId) : undefined;
      const ingB = b.kind === "ingredient" ? ingredients.find((i) => i.id === b.refId) : undefined;
      
      const val = (n: string | null | undefined) => n === "base" ? 1 : n === "heart" ? 2 : n === "top" ? 3 : 4;
      const pA = val(ingA?.note);
      const pB = val(ingB?.note);
      if (pA !== pB) return pA - pB;
      return nameA.localeCompare(nameB);
    });
  });
  const [concentration, setConcentration] = useState(formula.concentration);
  const { defaultBatchG } = useBenchPrefs();
  const [batchSize, setBatchSize] = useState(defaultBatchG);
  const [dirty, setDirty] = useState(false);
  /**
   * With this on, changing a line's dilution keeps the neat material constant
   * by rescaling its parts: 1 part at 100% becomes 10 parts at 10%, which is
   * the same aromatic dose in a larger volume of solution.
   */
  const [holdNeat, setHoldNeat] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("perfumery_hold_neat");
    if (saved !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHoldNeat(saved === "true");
    }
  }, []);

  const handleSetHoldNeat = (val: boolean) => {
    setHoldNeat(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("perfumery_hold_neat", String(val));
    }
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [filterValue, setFilterValue] = useState("");
  
  let filterNote = "";
  let filterFamily = "";
  let filterStock = "";
  if (filterValue.startsWith("note:")) filterNote = filterValue.split(":")[1];
  else if (filterValue.startsWith("family:")) filterFamily = filterValue.split(":")[1];
  else if (filterValue.startsWith("stock:")) filterStock = filterValue.split(":")[1];
  
  const [weighing, setWeighing] = useState(false);
  /** Index of the row a normalisation should pivot around, and its new parts. */
  const [anchor, setAnchor] = useState<{ idx: number; parts: number } | null>(null);
  /**
   * The field only appears for a size off the presets. Re-scaling after an
   * overdose lands on a figure like 102.4 g, so the field has to open itself
   * when the size stops being one of the buttons.
   */
  const [customBatch, setCustomBatch] = useState(false);
  const showBatchField = customBatch || !BATCH_PRESETS.includes(batchSize);
  const [saving, setSaving] = useState(false);
  /**
   * Read through an external store rather than an effect: the server renders
   * the per-gram default, the client picks up the saved quantity after
   * hydration, and the two agree in between.
   */
  const costQty = useSyncExternalStore(
    subscribeCostQty,
    getCostQtySnapshot,
    getCostQtyServerSnapshot,
  );

  const analysis = useMemo(
    () => analyseFormula(components, ingredients, accords, { concentration, alcoholPricePerG }),
    [components, ingredients, accords, concentration, alcoholPricePerG],
  );

  const totalParts = useMemo(
    () => components.reduce((s, c) => s + (c.parts || 0), 0),
    [components],
  );

  const scaled = useMemo(
    () => scaleToMass(analysis, batchSize, totalParts),
    [analysis, batchSize, totalParts],
  );

  const mutate = (fn: (draft: Component[]) => Component[]) => {
    setComponents((c) => fn([...c]));
    setDirty(true);
  };

  const [selecting, setSelecting] = useState(false);
  const [swappingTarget, setSwappingTarget] = useState<{ idx: number; refId: string } | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [sortOption, setSortOption] = useState<string>("mass");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [normOption, setNormOption] = useState<string>("");
  const [fullWidthSheet, setFullWidthSheet] = useState(false);
  const [enrichingProgress, setEnrichingProgress] = useState<{ current: number; total: number } | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTargetIdx, setDeleteTargetIdx] = useState<number | null>(null);
  const [undoToast, setUndoToast] = useState<{
    items: { index: number; component: Component }[];
    message: string;
    expiresAt: number;
  } | null>(null);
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

  const [diffMode, setDiffMode] = useState(false);
  const [diffTargetId, setDiffTargetId] = useState<string | null>(formula.parentId ?? null);
  /** Open the full MaterialModal in create mode (from shortfall panel or component picker). */
  const [createMaterialOpen, setCreateMaterialOpen] = useState(false);

  const diffCandidates = useMemo(() => {
    return formulas.filter((f) => f.id !== formula.id);
  }, [formulas, formula.id]);

  const diffTarget = useMemo(() => {
    const targetId = diffTargetId ?? formula.parentId;
    if (!targetId) return null;
    return formulas.find((f) => f.id === targetId) ?? null;
  }, [formulas, diffTargetId, formula.parentId]);

  const diffAnalysis = useMemo(() => {
    if (!diffTarget) return null;
    return analyseFormula(diffTarget.components, ingredients, accords, {
      concentration: diffTarget.concentration,
      alcoholPricePerG,
    });
  }, [diffTarget, ingredients, accords, alcoholPricePerG]);

  const diffTargetTotalParts = useMemo(() => {
    if (!diffTarget) return 0;
    return diffTarget.components.reduce((s, c) => s + (c.parts || 0), 0);
  }, [diffTarget]);

  const componentDiffMap = useMemo(() => {
    if (!diffTarget) return new Map();
    const map = new Map<string, {
      parentComp: Component | undefined;
      deltaParts: number;
      pctDelta: number;
      isNew: boolean;
      dilutionChanged: boolean;
    }>();

    for (const c of components) {
      const parentComp = diffTarget.components.find(
        (pc) => pc.kind === c.kind && pc.refId === c.refId,
      );
      if (!parentComp) {
        const cPct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
        map.set(`${c.kind}-${c.refId}`, {
          parentComp: undefined,
          deltaParts: c.parts || 0,
          pctDelta: cPct,
          isNew: true,
          dilutionChanged: false,
        });
      } else {
        const deltaParts = (c.parts || 0) - (parentComp.parts || 0);
        const cPct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
        const pPct = diffTargetTotalParts > 0 ? ((parentComp.parts || 0) / diffTargetTotalParts) * 100 : 0;
        const pctDelta = cPct - pPct;
        const dilutionChanged = (c.dilution ?? 100) !== (parentComp.dilution ?? 100);
        map.set(`${c.kind}-${c.refId}`, {
          parentComp,
          deltaParts,
          pctDelta,
          isNew: false,
          dilutionChanged,
        });
      }
    }
    return map;
  }, [components, diffTarget, totalParts, diffTargetTotalParts]);

  const removedComponents = useMemo(() => {
    if (!diffTarget) return [];
    return diffTarget.components.filter(
      (pc) => !components.some((c) => c.kind === pc.kind && c.refId === pc.refId),
    );
  }, [diffTarget, components]);

  const diffStats = useMemo(() => {
    if (!diffTarget || !diffAnalysis) return null;
    let modified = 0;
    let added = 0;
    for (const diff of componentDiffMap.values()) {
      if (diff.isNew) added++;
      else if (Math.abs(diff.deltaParts) > 1e-4 || diff.dilutionChanged) modified++;
    }
    const deltaTotalParts = totalParts - diffTargetTotalParts;
    const deltaCost = analysis.costPerGCompound - diffAnalysis.costPerGCompound;

    return {
      modified,
      added,
      removed: removedComponents.length,
      deltaTotalParts,
      deltaCost,
    };
  }, [diffTarget, diffAnalysis, componentDiffMap, removedComponents, totalParts, diffTargetTotalParts, analysis.costPerGCompound]);

  const selectedIngredientIds = useMemo(() => {
    const ids: string[] = [];
    for (const idx of selected) {
      const c = components[idx];
      if (c && c.kind === "ingredient") {
        ids.push(c.refId);
      }
    }
    return Array.from(new Set(ids));
  }, [selected, components]);

  const handleBulkEnrich = async () => {
    if (selectedIngredientIds.length === 0) {
      alert("Auto-fill AI applies to raw materials. No raw materials selected.");
      return;
    }
    if (!confirm(`Auto-fill ${selectedIngredientIds.length} items from the web? This may take a moment.`)) return;

    setEnrichingProgress({ current: 0, total: selectedIngredientIds.length });
    for (let i = 0; i < selectedIngredientIds.length; i++) {
      await bulkEnrichIngredient(selectedIngredientIds[i]);
      setEnrichingProgress({ current: i + 1, total: selectedIngredientIds.length });
    }

    setTimeout(() => {
      setEnrichingProgress(null);
      setSelected(new Set());
      setSelecting(false);
    }, 1500);
  };

  const toggleSelectAll = () => {
    if (selected.size === components.length && components.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(components.map((_, i) => i)));
    }
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const handleBulkDelete = () => {
    if (selected.size === 0) return;
    setDeleteModalOpen(true);
  };

  const handleConfirmBulkDelete = () => {
    const indices = Array.from(selected).sort((a, b) => a - b);
    const removed = indices.map((idx) => ({ index: idx, component: components[idx] }));
    mutate((d) => d.filter((_, idx) => !selected.has(idx)));
    setUndoToast({
      items: removed,
      message: `Removed ${removed.length} item${removed.length === 1 ? "" : "s"} from formula`,
      expiresAt: Date.now() + 10000,
    });
    setUndoNow(Date.now());
    setSelected(new Set());
    setSelecting(false);
    setDeleteModalOpen(false);
  };

  const handleUndo = () => {
    if (!undoToast) return;
    mutate((d) => {
      const next = [...d];
      for (const item of undoToast.items) {
        if (item.index <= next.length) {
          next.splice(item.index, 0, item.component);
        } else {
          next.push(item.component);
        }
      }
      return next;
    });
    setUndoToast(null);
  };

  /** Scales every line so the parts add up to `target`, keeping all ratios. */
  const normaliseTo = (target: number) => {
    const total = components.reduce((sum, c) => sum + (c.parts || 0), 0);
    if (total <= 0) return;
    const factor = target / total;
    mutate((d) =>
      d.map((c) => ({ ...c, parts: Number(((c.parts || 0) * factor).toFixed(3)) })),
    );
  };

  /**
   * Scales the formula so one chosen line lands on an exact figure, keeping
   * every ratio. A perfumer reads a formula against its benchmark — Iso E
   * Super at 100, the musk at 200 — and the rest follows from there, which is
   * a different question from what the parts add up to.
   */
  const normaliseAround = (idx: number, targetParts: number) => {
    const current = components[idx]?.parts || 0;
    if (current <= 0 || targetParts <= 0) return;
    const factor = targetParts / current;
    mutate((d) =>
      d.map((c) => ({ ...c, parts: Number(((c.parts || 0) * factor).toFixed(3)) })),
    );
  };

  const [expandedAccords, setExpandedAccords] = useState<Set<string>>(new Set());

  const toggleAccordExpand = (refId: string) => {
    setExpandedAccords((prev) => {
      const next = new Set(prev);
      if (next.has(refId)) next.delete(refId);
      else next.add(refId);
      return next;
    });
  };

  const sortComponents = (by: string, dir: "asc" | "desc" = "asc") => {
    mutate((d) => {
      return d.sort((a, b) => {
        const nameA = a.kind === "accord"
          ? accords.find((x) => x.id === a.refId)?.name ?? "z"
          : ingredients.find((x) => x.id === a.refId)?.name ?? "z";
        const nameB = b.kind === "accord"
          ? accords.find((x) => x.id === b.refId)?.name ?? "z"
          : ingredients.find((x) => x.id === b.refId)?.name ?? "z";
        const ingA = a.kind === "ingredient" ? ingredients.find((i) => i.id === a.refId) : undefined;
        const ingB = b.kind === "ingredient" ? ingredients.find((i) => i.id === b.refId) : undefined;
        
        let cmp = 0;
        switch (by) {
          case "alpha":
            cmp = nameA.localeCompare(nameB);
            break;
          case "mass": {
            const val = (n: string | null | undefined) => n === "base" ? 1 : n === "heart" ? 2 : n === "top" ? 3 : 4;
            const pA = val(ingA?.note);
            const pB = val(ingB?.note);
            cmp = pA !== pB ? pA - pB : nameA.localeCompare(nameB);
            break;
          }
          case "family": {
            const fA = ingA?.family || "zz_accord";
            const fB = ingB?.family || "zz_accord";
            cmp = fA !== fB ? fA.localeCompare(fB) : nameA.localeCompare(nameB);
            break;
          }
          case "tenacity": {
            const tA = ingA?.tenacity || 0;
            const tB = ingB?.tenacity || 0;
            cmp = tA !== tB ? tA - tB : nameA.localeCompare(nameB);
            break;
          }
          case "cost": {
            const costA = (a.parts || 0) * (ingA?.pricePerG || 0);
            const costB = (b.parts || 0) * (ingB?.pricePerG || 0);
            cmp = costA !== costB ? costA - costB : nameA.localeCompare(nameB);
            break;
          }
          case "parts": {
            const pA = a.parts || 0;
            const pB = b.parts || 0;
            cmp = pA !== pB ? pA - pB : nameA.localeCompare(nameB);
            break;
          }
          case "dilution": {
            const dA = a.dilution ?? 100;
            const dB = b.dilution ?? 100;
            cmp = dA !== dB ? dA - dB : nameA.localeCompare(nameB);
            break;
          }
          default:
            cmp = 0;
        }
        return dir === "asc" ? cmp : -cmp;
      });
    });
  };

  const handleSort = (field: string) => {
    let newDir: "asc" | "desc" = "asc";
    if (sortOption === field) {
      newDir = sortDirection === "asc" ? "desc" : "asc";
    }
    setSortOption(field);
    setSortDirection(newDir);
    sortComponents(field, newDir);
  };

  /**
   * The largest parts this line may hold before it breaches its IFRA limit,
   * at the formula's concentration. Solution parts, so a dilution is honoured.
   */
  const maxSafeParts = (ingredientId: string) => {
    const entry = analysis.ifra.find((f) => f.ingredientId === ingredientId);
    const idx = components.findIndex(
      (c) => c.kind === "ingredient" && c.refId === ingredientId,
    );
    if (!entry || idx === -1 || entry.ratio <= 0) return null;
    const c = components[idx];
    const others = totalParts - (c.parts || 0);
    // inProduct is proportional to this line's share of the whole, so solve
    // the share that lands exactly on the limit and convert it back to parts.
    const targetShare = ((c.parts || 0) / totalParts) / entry.ratio;
    if (targetShare >= 1) return null;
    return { idx, parts: Number(((targetShare * others) / (1 - targetShare)).toFixed(3)) };
  };

  /** Puts `replacementId` wherever `targetId` is dosed directly on the sheet. */
  const swapMaterial = (targetId: string, replacementId: string) =>
    mutate((d) =>
      d.map((c) =>
        c.kind === "ingredient" && c.refId === targetId ? { ...c, refId: replacementId } : c,
      ),
    );

  const nameOf = (c: Component) =>
    c.kind === "accord"
      ? accords.find((a) => a.id === c.refId)?.name ?? "· missing accord ·"
      : ingredients.find((i) => i.id === c.refId)?.name ?? "· missing material ·";

  const handleRemoveSingle = (idx: number) => {
    const c = components[idx];
    if (!c) return;
    const name = nameOf(c);
    const removed = [{ index: idx, component: c }];
    mutate((d) => d.filter((_, k) => k !== idx));
    setUndoToast({
      items: removed,
      message: `Removed ${name} from formula`,
      expiresAt: Date.now() + 10000,
    });
    setUndoNow(Date.now());
  };

  const breaches = analysis.ifra.filter((f) => f.ratio > 1);
  const nearLimit = analysis.ifra.filter((f) => f.ratio > 0.8 && f.ratio <= 1);
  const ifra = ifraStatus(analysis.lines, breaches.length, nearLimit.length);
  const unpriced = costNote(analysis.lines);
  const missingCount =
    analysis.lines.filter((l) => l.ingredient.stockG <= 0).length +
    (analysis.unresolved?.length || 0);

  // Stock is held as neat material, so compare against neat grams needed.
  const neededByIng = new Map<
    string,
    {
      ingredient: Ingredient;
      needed: number;
      solutionG: number;
      hasDilution: boolean;
    }
  >();
  for (const { line, grams: g } of scaled) {
    const needed = (g * line.dilution) / 100;
    const existing = neededByIng.get(line.ingredient.id);
    if (existing) {
      existing.needed += needed;
      existing.solutionG += g;
      if (line.dilution < 100) existing.hasDilution = true;
    } else {
      neededByIng.set(line.ingredient.id, {
        ingredient: line.ingredient,
        needed,
        solutionG: g,
        hasDilution: line.dilution < 100,
      });
    }
  }
  const shortages = Array.from(neededByIng.values()).filter(
    (s) => s.needed > s.ingredient.stockG,
  );

  /** What the sheet says to weigh, in sheet order, at the current batch size. */
  const weighLines: WeighLine[] = components.map((c, idx) => {
    const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
    return {
      key: `${c.refId}-${idx}`,
      refId: c.refId,
      kind: c.kind,
      name: nameOf(c),
      note: ing?.note ?? null,
      isAccord: c.kind === "accord",
      dilution: c.kind === "ingredient" ? (c.dilution ?? ing?.dilution ?? 100) : null,
      targetG: totalParts > 0 ? ((c.parts || 0) / totalParts) * batchSize : 0,
    };
  });

  async function persist(extra?: Record<string, string>) {
    setSaving(true);
    const fd = new FormData();
    fd.set("id", formula.id);
    fd.set("name", formula.name);
    fd.set("code", formula.code ?? "");
    fd.set("version", String(formula.version));
    fd.set("parentId", formula.parentId ?? "");
    fd.set("status", formula.status);
    fd.set("classification", formula.classification ?? "Original");
    fd.set("brief", formula.brief ?? "");
    fd.set("notes", formula.notes ?? "");
    fd.set("concentration", String(concentration));
    fd.set("components", JSON.stringify(components));
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    await saveFormula(fd);
    setDirty(false);
    setSaving(false);
  }

  return (
    <div className="space-y-3.5">
      {/* ---------------------------------------------------------- atelier header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-800 bg-ink-900/80 p-3.5 backdrop-blur-sm shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-jade shadow-[0_0_8px_rgba(212,175,55,0.6)]" />
            <h1 className="text-lg font-semibold tracking-tight text-bright">{formula.name}</h1>
          </div>
          <span className="rounded border border-ink-700 bg-ink-850 px-2 py-0.5 font-mono text-xs text-mute">
            v{formula.version}
          </span>
          {formula.code && (
            <span className="rounded border border-ink-700 bg-ink-850 px-2 py-0.5 font-mono text-xs text-dim">
              {formula.code}
            </span>
          )}
          <StatusTag status={formula.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Status"
            defaultValue={formula.status}
            onChange={(e) => persist({ status: e.target.value })}
            className="w-28 rounded border border-ink-700 bg-ink-800 px-2.5 py-1 text-xs text-bright transition-colors hover:border-ink-600 focus:border-jade outline-none"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {labelize(s)}
              </option>
            ))}
          </select>
          <form action={branchFormula}>
            <input type="hidden" name="id" value={formula.id} />
            <Button type="submit">Branch v{formula.version + 1}</Button>
          </form>
          {diffCandidates.length > 0 && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant={diffMode ? "primary" : "default"}
                onClick={() => {
                  if (!diffMode && !diffTargetId && diffCandidates[0]) {
                    setDiffTargetId(diffCandidates[0].id);
                  }
                  setDiffMode((v) => !v);
                }}
                className={diffMode ? "shadow-[0_0_10px_rgba(212,175,55,0.3)] ring-1 ring-jade" : ""}
              >
                {diffMode ? "✕ Exit Diff" : `⇄ Diff ${diffTarget ? `v${diffTarget.version}` : "Mod"}`}
              </Button>
              {diffMode && diffCandidates.length > 1 && (
                <select
                  value={diffTargetId ?? ""}
                  onChange={(e) => setDiffTargetId(e.target.value)}
                  className="rounded border border-ink-700 bg-ink-800 px-2 py-1 text-xs text-bright outline-none focus:border-jade"
                >
                  {diffCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      vs v{c.version} ({c.name})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          <LinkButton href={`/production?formula=${formula.id}`}>Record batch</LinkButton>
          <LinkButton
            href={
              formula.parentId
                ? `/formulas/compare?a=${formula.parentId}&b=${formula.id}`
                : `/formulas/compare?b=${formula.id}`
            }
          >
            Compare
          </LinkButton>
          {/* The page's one main action; everything else on it is secondary. */}
          <Button
            variant="primary"
            size="md"
            disabled={(!dirty || saving) ? true : undefined}
            onClick={() => persist()}
            className={dirty ? "shadow-[0_0_12px_rgba(212,175,55,0.3)] ring-1 ring-jade/50" : ""}
          >
            {saving ? "Saving…" : dirty ? "Save formula" : "Saved"}
          </Button>
        </div>
      </div>

      {/* ----------------------------------------------------------- laboratory ledger stats */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat
          label="Materials"
          value={<span className="font-mono">{analysis.lines.length}</span>}
          // A broken reference is a problem with the formula; a material being
          // out of stock is said once, in the line below, not by colouring the count.
          tone={analysis.unresolved.length > 0 ? "danger" : "default"}
          sub={
            <div className="flex flex-col">
              <span className="font-mono text-mute">{components.length} dosed</span>
              {(analysis.unresolved.length > 0 || missingCount > 0) ? (
                 <span className="text-danger leading-tight mt-0.5">
                   {analysis.unresolved.length > 0 && `${analysis.unresolved.length} unresolved`}
                   {analysis.unresolved.length > 0 && missingCount > 0 && <br/>}
                   {missingCount > 0 && `${missingCount} out of stock`}
                 </span>
              ) : (
                 <span className="text-ok leading-tight mt-0.5 flex items-center gap-1">
                   <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                   All in stock
                 </span>
              )}
            </div>
          }
        />
        <Stat
          label="Total parts"
          value={<span className="font-mono">{n1(analysis.totalParts)}</span>}
          sub="solution basis"
        />
        <Stat
          label="Neat material"
          value={
            <span className="font-mono">
              {n1(
                analysis.totalParts > 0
                  ? (analysis.totalNeatParts / analysis.totalParts) * 100
                  : 0,
              )}%
            </span>
          }
          sub={<span className="font-mono">{n2(analysis.totalNeatParts)} parts neat</span>}
        />
        <Stat
          label="Compound cost"
          value={
            <span className="font-mono text-jade">
              {money(analysis.costPerGCompound * costQty, { decimals: 3 })}
            </span>
          }
          sub={
            <span className="flex flex-col items-start">
              <select
                value={costQty}
                onChange={(e) => setCostQty(Number(e.target.value))}
                className="bg-transparent text-mute hover:text-bright outline-none cursor-pointer border-b border-dashed border-ink-600 hover:border-bright p-0 m-0 w-auto text-left font-mono text-[11px]"
                style={{ paddingBottom: '1px' }}
              >
                <option value="1">per 1 g</option>
                <option value="10">per 10 g</option>
                <option value="30">per 30 g</option>
                <option value="50">per 50 g</option>
                <option value="100">per 100 g</option>
                <option value="1000">per 1 kg</option>
              </select>
              {unpriced && <span className="mt-0.5 text-warn">{unpriced}</span>}
            </span>
          }
        />
        <Stat
          label="IFRA Safety"
          value={<span className="font-mono">{ifra.headline}</span>}
          tone={ifra.tone}
          sub={
            <span className="flex flex-col">
              <span>at {n1(concentration)}% in product</span>
              <span className={ifra.tone === "ok" ? "text-mute" : "text-dim"}>{ifra.detail}</span>
            </span>
          }
        />
        <Stat
          label="Batch Stock"
          value={
            <span className="font-mono">
              {shortages.length > 0 ? `${shortages.length} short` : "Sufficient"}
            </span>
          }
          tone={shortages.length > 0 ? "warn" : "ok"}
          sub={`for ${n1(batchSize)} g batch`}
        />
      </div>

      {/* --------------------------------------- normalise around a line */}
      <Modal
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        width="sm"
        title="Normalise around a material"
        subtitle="Everything scales with it, so the balance of the formula does not move"
        footer={
          <div key="anchor-actions" className="contents">
            <Button
              type="button"
              variant="primary"
              disabled={
                (!anchor || (components[anchor.idx]?.parts || 0) <= 0 || anchor.parts <= 0) ? true : undefined
              }
              onClick={() => {
                if (!anchor) return;
                normaliseAround(anchor.idx, anchor.parts);
                setAnchor(null);
              }}
            >
              Apply
            </Button>
            <Button type="button" onClick={() => setAnchor(null)}>
              Cancel
            </Button>
          </div>
        }
      >
        {anchor && (
          <div className="space-y-3 p-4">
            <div>
              <label htmlFor="anchor-line">Material</label>
              <select
                id="anchor-line"
                value={anchor.idx}
                onChange={(e) => setAnchor({ ...anchor, idx: Number(e.target.value) })}
              >
                {components.map((c, k) => (
                  <option key={`${c.refId}-${k}`} value={k}>
                    {nameOf(c)} — {n2(c.parts || 0)} parts
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="anchor-parts">Set it to</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="anchor-parts"
                  type="number"
                  step="0.1"
                  min="0"
                  value={anchor.parts}
                  onChange={(e) => setAnchor({ ...anchor, parts: Number(e.target.value) })}
                  className="num w-24 text-right"
                />
                <span className="text-[11px] text-mute">parts</span>
                {[10, 100, 200, 1000].map((v) => (
                  <Button key={v} type="button" onClick={() => setAnchor({ ...anchor, parts: v })}>
                    {v}
                  </Button>
                ))}
              </div>
            </div>

            {(components[anchor.idx]?.parts || 0) <= 0 ? (
              <p className="text-[11px] text-danger">
                {nameOf(components[anchor.idx])} is dosed at nothing, so there is no ratio to
                scale from. Give it some parts first, or pick another line.
              </p>
            ) : (
              <p className="text-[11px] text-mute">
                Every line multiplies by{" "}
                <span className="num text-dim">
                  {n2(anchor.parts / (components[anchor.idx]?.parts || 1))}×
                </span>
                . The sheet totals{" "}
                <span className="num text-dim">
                  {n2((totalParts * anchor.parts) / (components[anchor.idx]?.parts || 1))}
                </span>{" "}
                parts afterwards, and every percentage stays where it is.
              </p>
            )}
          </div>
        )}
      </Modal>

      <WeighMode
        open={weighing}
        onClose={() => setWeighing(false)}
        lines={weighLines}
        batchSize={batchSize}
        formulaName={formula.name}
        formulaId={formula.id}
        recordHref={`/production?formula=${formula.id}`}
        onRescale={setBatchSize}
      />

      <FormulaVisuals analysis={analysis} meta={asideLead} />

      <div className={`grid gap-3 transition-all ${
        fullWidthSheet
          ? "grid-cols-1"
          : "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]"
      }`}>
        {/* ------------------------------------------------------ the sheet */}
        <div className="min-w-0 space-y-3">
          {diffMode && diffTarget && diffStats && (
            <div className="rounded border border-jade/50 bg-ink-900/95 p-3 shadow-md space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-jade animate-pulse" />
                  <span className="text-xs font-semibold text-bright">
                    Inline Mod Diffing vs v{diffTarget.version} ({diffTarget.name})
                  </span>
                  <Link
                    href={`/formulas/compare?a=${diffTarget.id}&b=${formula.id}`}
                    className="text-[11px] text-jade hover:underline ml-2"
                  >
                    Open side-by-side view →
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => setDiffMode(false)}
                  className="text-xs text-mute hover:text-bright"
                >
                  Close Diff ✕
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                <div className="rounded bg-ink-950/70 p-2 border border-ink-800">
                  <span className="text-[11px] text-mute block font-mono uppercase">Delta Parts</span>
                  <span className={`num font-semibold font-mono ${
                    diffStats.deltaTotalParts > 0 ? "text-emerald-400" : diffStats.deltaTotalParts < 0 ? "text-rose-400" : "text-bright"
                  }`}>
                    {diffStats.deltaTotalParts >= 0 ? "+" : ""}{diffStats.deltaTotalParts.toFixed(2)} pts
                  </span>
                </div>
                <div className="rounded bg-ink-950/70 p-2 border border-ink-800">
                  <span className="text-[11px] text-mute block font-mono uppercase">Delta Cost/g</span>
                  <span className={`num font-semibold ${
                    diffStats.deltaCost > 0 ? "text-rose-400" : diffStats.deltaCost < 0 ? "text-emerald-400" : "text-bright"
                  }`}>
                    {diffStats.deltaCost >= 0 ? "+" : ""}{money(diffStats.deltaCost)}/g
                  </span>
                </div>
                <div className="rounded bg-ink-950/70 p-2 border border-ink-800">
                  <span className="text-[11px] text-mute block font-mono uppercase">Modified Lines</span>
                  <span className="font-semibold text-bright">
                    {diffStats.modified} changed, {diffStats.added} added
                  </span>
                </div>
                <div className="rounded bg-ink-950/70 p-2 border border-ink-800">
                  <span className="text-[11px] text-mute block font-mono uppercase">Removed Lines</span>
                  <span className={`font-semibold ${diffStats.removed > 0 ? "text-warn" : "text-dim"}`}>
                    {diffStats.removed} removed from parent
                  </span>
                </div>
              </div>
            </div>
          )}

          <Panel
            title="Formula sheet"
            right={
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Button
                  type="button"
                  variant="default"
                  onClick={() => setFullWidthSheet((v) => !v)}
                  title={fullWidthSheet ? "Split view with side panel" : "Expand formula sheet to full width"}
                  className="hidden xl:inline-flex items-center gap-1.5"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {fullWidthSheet ? (
                      <>
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                        <line x1="15" y1="3" x2="15" y2="21"/>
                      </>
                    ) : (
                      <>
                        <polyline points="15 3 21 3 21 9"/>
                        <polyline points="9 21 3 21 3 15"/>
                        <line x1="21" y1="3" x2="14" y2="10"/>
                        <line x1="3" y1="21" x2="10" y2="14"/>
                      </>
                    )}
                  </svg>
                  <span>{fullWidthSheet ? "Side panel" : "Full width"}</span>
                </Button>
                <Button onClick={() => window.print()}>Print</Button>
                <Button
                  size="md"
                  onClick={() => setWeighing(true)}
                  disabled={components.length === 0}
                >
                  Weigh batch
                </Button>
              </div>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-ink-800 bg-ink-850/50 px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                <SearchInput
                  id="formula-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClear={() => setSearchQuery("")}
                  placeholder="Filter materials..."
                  containerClassName="w-32 sm:w-40 shrink-0"
                />
                <select
                  value={filterValue}
                  onChange={(e) => setFilterValue(e.target.value)}
                  className="w-28 sm:w-32 rounded border border-ink-700 bg-ink-900 px-2 py-1 text-xs outline-none focus:border-jade"
                  aria-label="Filter formula"
                >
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
                <select
                  value={sortOption}
                  aria-label="Sort the formula"
                  onChange={(e) => {
                    const choice = e.target.value;
                    setSortOption(choice);
                    setSortDirection("asc");
                    if (!choice) return;
                    sortComponents(choice, "asc");
                  }}
                  disabled={components.length === 0}
                  className="w-28 sm:w-32 rounded border border-ink-700 bg-ink-900 px-2 py-1 text-xs outline-none focus:border-jade"
                >
                  <option value="">Sort by…</option>
                  <option value="mass">Mixing order</option>
                  <option value="alpha">Alphabetical</option>
                  <option value="family">Odor family</option>
                  <option value="tenacity">Tenacity</option>
                  <option value="cost">Cost contribution</option>
                </select>
                <select
                  value={normOption}
                  aria-label="Normalise the parts"
                  onChange={(e) => {
                    const choice = e.target.value;
                    setNormOption(choice);
                    if (!choice) return;
                    if (choice === "anchor") {
                      const biggest = components.reduce(
                        (best, c, k) => ((c.parts || 0) > (components[best]?.parts || 0) ? k : best),
                        0,
                      );
                      setAnchor({ idx: biggest, parts: 100 });
                      return;
                    }
                    normaliseTo(Number(choice));
                  }}
                  disabled={totalParts === 0}
                  className="w-28 sm:w-32 rounded border border-ink-700 bg-ink-900 px-2 py-1 text-xs outline-none focus:border-jade"
                >
                  <option value="">Normalise…</option>
                  <option value="1000">to 1000 parts</option>
                  <option value="100">to 100%</option>
                  <option value="anchor">around a material…</option>
                </select>
              </div>

              {/* right group: lock toggles, batch sizes */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <div className="flex items-center rounded border border-ink-700 bg-ink-900/90 p-0.5 text-xs shadow-inner">
                  <button
                    type="button"
                    onClick={() => handleSetHoldNeat(true)}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                      holdNeat
                        ? "bg-jade-muted text-jade shadow-sm border border-jade/40"
                        : "text-mute hover:text-bright border border-transparent"
                    }`}
                    title="Lock Neat %: Changing a line's dilution will auto-adjust its parts so the final neat material amount remains exactly the same."
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={holdNeat ? "text-jade" : "text-mute"}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Neat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetHoldNeat(false)}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                      !holdNeat
                        ? "bg-jade-muted text-jade shadow-sm border border-jade/40"
                        : "text-mute hover:text-bright border border-transparent"
                    }`}
                    title="Lock Line Weight: Changing a line's dilution will NOT adjust its parts. The line will weigh the same, but contain more/less neat material."
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={!holdNeat ? "text-jade" : "text-mute"}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Weigh</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] font-medium text-mute">Batch</span>
                  <select
                    value={!showBatchField ? batchSize : "custom"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "custom") {
                        setCustomBatch(true);
                      } else {
                        setBatchSize(Number(val));
                        setCustomBatch(false);
                      }
                    }}
                    className="w-20 sm:w-24 text-xs"
                  >
                    {BATCH_PRESETS.map((size) => (
                      <option key={size} value={size}>{size} g</option>
                    ))}
                    {!BATCH_PRESETS.includes(batchSize) && !showBatchField && (
                      <option value={batchSize}>{batchSize} g</option>
                    )}
                    <option value="custom">Custom…</option>
                  </select>
                  {showBatchField && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={batchSize}
                        onChange={(e) => setBatchSize(Number(e.target.value))}
                        aria-label="Batch size in grams"
                        autoFocus
                        className="num w-16 sm:w-20 text-right text-xs"
                      />
                      <span className="text-[11px] text-mute">g</span>
                    </div>
                  )}
                </div>

                {/* A property of the whole formula, so it sits with the batch, not with adding a line. */}
                <label className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] font-medium text-mute">Concentration %</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    max="100"
                    value={concentration}
                    onChange={(e) => {
                      setConcentration(Number(e.target.value));
                      setDirty(true);
                    }}
                    className="num w-16 sm:w-20 text-right text-xs"
                  />
                </label>
              </div>
            </div>
            {components.length === 0 ? (
              <Empty>Nothing dosed yet. Add a material or an accord below.</Empty>
            ) : (
              <TableWrap fit className="sheet-wrap" tableClassName="sheet">
                <thead>
                  <tr>
                    {selecting && (
                      <Th align="center" dense className="sheet-check w-8 shrink-0">
                        <SelectionCheck
                          checked={components.length > 0 && selected.size === components.length}
                          indeterminate={selected.size > 0 && selected.size < components.length}
                          onChange={toggleSelectAll}
                          ariaLabel={selected.size === components.length ? "Clear selection" : "Select all lines"}
                        />
                      </Th>
                    )}
                    <Th dense className="sheet-name min-w-[130px] sm:min-w-[180px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelecting((v) => !v);
                            setSelected(new Set());
                          }}
                          disabled={components.length === 0}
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
                        <button type="button" className="hover:text-bright flex items-center gap-1" onClick={() => handleSort("alpha")}>
                          Component {sortOption === "alpha" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th align="right" dense className="sheet-parts w-16 sm:w-20 shrink-0">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="hover:text-bright flex items-center gap-1" onClick={() => handleSort("parts")}>
                          Parts {sortOption === "parts" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th align="right" dense className="sheet-dil w-16 sm:w-20 shrink-0">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="hover:text-bright flex items-center gap-1" onClick={() => handleSort("dilution")}>
                          Dil % {sortOption === "dilution" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th align="right" dense className="sheet-pct hidden sm:table-cell w-14 sm:w-16 shrink-0 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="hover:text-bright flex items-center gap-1" onClick={() => handleSort("parts")}>
                          % cpd {sortOption === "parts" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th dense className="sheet-share hidden lg:table-cell w-16 xl:w-20 2xl:w-24 shrink-0">Share</Th>
                    <Th align="right" dense className="sheet-weigh w-16 sm:w-20 shrink-0 whitespace-nowrap bg-jade/10 text-jade font-semibold border-x border-jade/20">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="hover:text-jade-300 flex items-center gap-1" onClick={() => handleSort("parts")}>
                          Weigh {sortOption === "parts" && <span>{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th align="right" dense className="sheet-cost w-16 sm:w-20 shrink-0 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="hover:text-bright flex items-center gap-1" onClick={() => handleSort("cost")}>
                          Cost {sortOption === "cost" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th dense className="sheet-comment hidden sm:table-cell min-w-[70px] max-w-[130px]">Comment</Th>
                    <Th dense className="sheet-actions w-12 sm:w-14 shrink-0" />
                  </tr>
                </thead>
                <tbody>
                  {components.map((c, idx) => ({ c, idx })).filter(({ c, idx }) => {
                    const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
                    const acc = c.kind === "accord" ? accords.find((a) => a.id === c.refId) : undefined;
                    
                    const name = (ing?.name || acc?.name || "").toLowerCase();
                    const syn = (ing?.synonym || "").toLowerCase();
                    const cas = (ing?.cas || "").toLowerCase();
                    
                    if (searchQuery) {
                      const q = searchQuery.toLowerCase();
                      if (!name.includes(q) && !syn.includes(q) && !cas.includes(q)) return false;
                    }
                    if (filterNote && ing && ing.note !== filterNote) return false;
                    if (filterNote && acc) return false;
                    
                    if (filterFamily) {
                      if (ing && ing.family !== filterFamily) return false;
                      if (acc && acc.family !== filterFamily) return false;
                    }
                    
                    if (filterStock === "in" && ing && (!ing.owned || ing.stockG <= 0)) return false;
                    if (filterStock === "in" && acc) return false;
                    if (filterStock === "missing" && ing && (ing.owned && ing.stockG > 0)) return false;
                    if (filterStock === "missing" && acc) return false;
                    
                    return true;
                  }).map(({ c, idx }) => {
                    const ing =
                      c.kind === "ingredient"
                        ? ingredients.find((i) => i.id === c.refId)
                        : undefined;
                    const pct = totalParts > 0 ? ((c.parts || 0) / totalParts) * 100 : 0;
                    /*
                     * A row weighs its own share of the batch. Reading it back
                     * out of the analysis double-counted: expand() merges
                     * repeated doses of one material at one dilution into a
                     * single line, so two rows of the same material each
                     * matched that merged line and each claimed the total.
                     */
                    const g = totalParts > 0 ? ((c.parts || 0) / totalParts) * batchSize : 0;
                    const matched =
                      c.kind === "accord"
                        ? analysis.lines.filter(
                            (l) => l.via[0] === accords.find((a) => a.id === c.refId)?.name,
                          )
                        : analysis.lines.filter(
                            (l) => l.ingredient.id === c.refId && l.via.length === 0,
                          );
                    // Cost is shared the same way, for the same reason.
                    const matchedParts = matched.reduce((sum, l) => sum + l.parts, 0);
                    const share = matchedParts > 0 ? (c.parts || 0) / matchedParts : 0;
                    const batchFactor = totalParts > 0 ? batchSize / totalParts : 0;
                    const cost = matched.reduce((sum, l) => sum + l.cost, 0) * share * batchFactor;
                    const diff = diffMode ? componentDiffMap.get(`${c.kind}-${c.refId}`) : undefined;

                    return (
                      <Fragment key={`frag-${c.refId}-${idx}`}>
                        <Tr
                          key={`${c.refId}-${idx}`}
                          className={`
                            ${selecting ? "select-none" : ""}
                            ${
                              diffMode && diff
                                ? diff.isNew
                                  ? "bg-emerald-950/20"
                                  : diff.deltaParts > 0.001
                                  ? "bg-emerald-950/15"
                                  : diff.deltaParts < -0.001
                                  ? "bg-rose-950/15"
                                  : ""
                                : ""
                            }
                          `}
                        >
                          {selecting && (
                            <Td align="center" dense className="sheet-check w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <SelectionCheck
                                checked={selected.has(idx)}
                                delayMs={cascadingSelection ? Math.min(idx * 24, 480) : 0}
                                onChange={() => {
                                  setSelected((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(idx)) next.delete(idx);
                                    else next.add(idx);
                                    return next;
                                  });
                                }}
                                ariaLabel={`Select ${nameOf(c)}`}
                              />
                            </Td>
                          )}
                          <Td dense className="sheet-name min-w-[130px] sm:min-w-[180px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {c.kind === "accord" && (
                                <span className="rounded border border-jade-dim bg-jade-muted px-1 text-[11px] uppercase text-jade shrink-0">
                                  acc
                                </span>
                              )}
                              {diffMode && diff?.isNew && (
                                <span className="rounded border border-emerald-500/40 bg-emerald-500/20 px-1 py-0.5 text-[11px] font-mono uppercase text-emerald-400 font-semibold shrink-0">
                                  NEW
                                </span>
                              )}
                              {ing ? (
                                <MaterialHover material={ing} library={ingredients}>
                                  <span 
                                    className={`font-medium underline decoration-ink-600 decoration-dotted underline-offset-2 truncate block max-w-[120px] xs:max-w-[160px] sm:max-w-[200px] md:max-w-none ${ing.deletedAt ? 'text-danger' : 'text-bright'}`} 
                                    title={ing.deletedAt ? "Not in your library" : nameOf(c)}
                                  >
                                    {nameOf(c)}
                                  </span>
                                </MaterialHover>
                              ) : (
                                <span className="font-medium text-bright truncate block max-w-[120px] xs:max-w-[160px] sm:max-w-[200px] md:max-w-none" title={nameOf(c)}>
                                  {nameOf(c)}
                                </span>
                              )}
                              {ing && <NoteTag note={ing.note} />}
                              {diffMode && diff?.dilutionChanged && (
                                <span className="text-[11px] text-mute font-mono">
                                  ({diff.parentComp?.dilution}% → {c.dilution}%)
                                </span>
                              )}
                            </div>
                            {ing && (
                              <div className="text-[11px] text-mute truncate max-w-[130px] xs:max-w-[170px] sm:max-w-[210px] md:max-w-none">
                                {lineFlags(ing).map((flag) => (
                                  <span key={flag} className={flag === "wishlist" ? "text-dim" : "text-danger"}>
                                    {LINE_FLAG_LABEL[flag]} ·{" "}
                                  </span>
                                ))}
                                {labelize(ing.family)} · impact {ing.impact} · {ing.tenacity}h
                              </div>
                            )}
                            {ing && ing.deletedAt && (() => {
                              const twin = liveCopyOf(ing, ingredients);
                              return twin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    mutate((d) => {
                                      d[idx] = { ...d[idx], refId: twin.id };
                                      return d;
                                    })
                                  }
                                  title={`Your library has ${twin.name}. Dose it on this line in place of the deleted record; parts and dilution stay as they are. Save the formula to keep it.`}
                                  className="tap mt-1 rounded border border-jade-dim bg-jade-muted px-1.5 py-0.5 text-[11px] text-jade transition-colors hover:brightness-110"
                                >
                                  Use {twin.name} instead
                                </button>
                              ) : (
                                <PutBackButton material={ing} className="mt-1" />
                              );
                            })()}
                          </Td>
                          <Td align="right" dense className="sheet-parts w-16 sm:w-20 shrink-0">
                            <input
                              aria-label={`Parts for ${nameOf(c)}`}
                              type="number"
                              step="0.01"
                              min="0"
                              value={c.parts}
                              onChange={(e) =>
                                mutate((d) => {
                                  d[idx] = { ...d[idx], parts: Number(e.target.value) };
                                  return d;
                                })
                              }
                              className={`num w-16 sm:w-20 text-right px-1.5 py-0.5 text-xs rounded border bg-ink-900 focus:border-jade outline-none ${
                                diffMode && diff
                                  ? diff.isNew
                                    ? "border-emerald-500/50 text-emerald-300"
                                    : diff.deltaParts > 0.001
                                    ? "border-emerald-500/40 text-emerald-300"
                                    : diff.deltaParts < -0.001
                                    ? "border-rose-500/40 text-rose-300"
                                    : "border-ink-700"
                                  : "border-ink-700"
                              }`}
                            />
                            {diffMode && diff && (
                              <div
                                className={`num text-[11px] font-mono leading-none mt-1 text-right whitespace-nowrap ${
                                  diff.isNew
                                    ? "text-emerald-400"
                                    : diff.deltaParts > 0.001
                                    ? "text-emerald-400"
                                    : diff.deltaParts < -0.001
                                    ? "text-rose-400"
                                    : "text-mute/40"
                                }`}
                              >
                                {diff.isNew
                                  ? "+NEW"
                                  : Math.abs(diff.deltaParts) > 0.001
                                  ? `${diff.deltaParts > 0 ? "+" : ""}${n2(diff.deltaParts)} (${diff.pctDelta >= 0 ? "+" : ""}${n1(diff.pctDelta)}%)`
                                  : "= 0.00"}
                              </div>
                            )}
                          </Td>
                          <Td align="right" dense className="sheet-dil w-16 sm:w-20 shrink-0">
                            {c.kind === "ingredient" && ing ? (
                              <DilutionPicker
                                material={ing}
                                value={c.dilution ?? 100}
                                onChange={(next, previous) =>
                                  mutate((d) => {
                                    const parts =
                                      holdNeat && next > 0 && previous > 0
                                        ? Number((((d[idx].parts || 0) * previous) / next).toFixed(3))
                                        : d[idx].parts;
                                    d[idx] = { ...d[idx], dilution: next, parts };
                                    return d;
                                  })
                                }
                              />
                            ) : (
                              <span className="text-mute">—</span>
                            )}
                          </Td>
                          <Td align="right" mono dense className="sheet-pct hidden sm:table-cell w-14 sm:w-16 shrink-0 whitespace-nowrap">
                            <div>{n2(pct)}</div>
                            {diffMode && diff && !diff.isNew && Math.abs(diff.pctDelta) > 0.05 && (
                              <div className={`text-[11px] font-mono leading-none ${diff.pctDelta > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {diff.pctDelta > 0 ? "+" : ""}{n1(diff.pctDelta)}%
                              </div>
                            )}
                          </Td>
                          <Td dense className="sheet-share hidden lg:table-cell w-16 xl:w-20 2xl:w-24 shrink-0">
                            <Meter value={pct} max={100} tone="jade" />
                          </Td>
                          <Td align="right" mono dense className="sheet-weigh text-jade font-bold bg-jade/10 border-x border-jade/20 whitespace-nowrap w-16 sm:w-20 shrink-0">{grams(g)}</Td>
                          <Td align="right" mono dense className="sheet-cost text-dim whitespace-nowrap w-16 sm:w-20 shrink-0">{money(cost)}</Td>
                          <Td dense className="sheet-comment hidden sm:table-cell min-w-[70px] max-w-[130px]">
                            <input
                              aria-label={`Comment on ${nameOf(c)}`}
                              value={c.comment ?? ""}
                              onChange={(e) =>
                                mutate((d) => {
                                  d[idx] = { ...d[idx], comment: e.target.value };
                                  return d;
                                })
                              }
                              className="w-full px-1.5 py-0.5 text-xs truncate rounded border border-ink-700 bg-ink-900 focus:border-jade outline-none"
                              placeholder="—"
                            />
                          </Td>
                          <Td align="right" dense className="sheet-actions w-12 sm:w-14 shrink-0">
                            <div className="flex items-center justify-end gap-1">
                              {c.kind === "accord" && (
                                <button
                                  type="button"
                                  onClick={() => toggleAccordExpand(c.refId)}
                                  title="Show or hide materials in this accord"
                                  className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 text-[11px] text-mute hover:text-bright hover:border-jade"
                                >
                                  {expandedAccords.has(c.refId) ? "Hide" : "Show"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSwappingTarget({ idx, refId: c.refId })}
                                className="tap h-6 w-6 flex items-center justify-center rounded text-mute hover:text-jade hover:bg-jade/10 transition-colors text-sm font-medium leading-none"
                                title={`Replace ${nameOf(c)}`}
                              >
                                ⇄
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetIdx(idx)}
                                className="tap h-6 w-6 flex items-center justify-center rounded text-mute hover:text-danger hover:bg-danger/10 transition-colors text-sm font-medium leading-none"
                                title={`Remove ${nameOf(c)} from formula`}
                              >
                                ×
                              </button>
                            </div>
                          </Td>
                        </Tr>
                        {c.kind === "accord" && expandedAccords.has(c.refId) && (
                          matched.length > 0 ? (
                            matched.map((subLine, subK) => {
                              const subG = totalParts > 0 ? ((subLine.parts * share) / totalParts) * batchSize : 0;
                              return (
                                <Tr key={`sub-${idx}-${subLine.ingredient.id}-${subK}`} className="sheet-sub bg-ink-900/50">
                                  {selecting && <Td dense className="sheet-check w-8 shrink-0" />}
                                  <Td dense className="sheet-name pl-4 sm:pl-6 text-[11px] min-w-[130px] sm:min-w-[180px]">
                                    <div className="flex items-center gap-1.5 pl-2 sm:pl-3 min-w-0">
                                      <span className="text-mute/60 shrink-0">↳</span>
                                      <MaterialHover material={subLine.ingredient} library={ingredients}>
                                        <span 
                                          className={`font-medium underline decoration-ink-600 decoration-dotted underline-offset-2 truncate block max-w-[100px] xs:max-w-[140px] sm:max-w-[180px] md:max-w-none ${subLine.ingredient.deletedAt ? 'text-danger line-through opacity-70' : 'text-dim hover:text-bright'}`} 
                                          title={subLine.ingredient.deletedAt ? "Deleted from library" : subLine.ingredient.name}
                                        >
                                          {subLine.ingredient.name}
                                        </span>
                                      </MaterialHover>
                                      <NoteTag note={subLine.ingredient.note} />
                                    </div>
                                  </Td>
                                  <Td align="right" mono dense className="sheet-parts text-mute w-16 sm:w-20 shrink-0">{n2(subLine.parts * share)}</Td>
                                  <Td align="right" mono dense className="sheet-dil text-mute w-16 sm:w-20 shrink-0">{subLine.dilution === 100 ? "—" : `${subLine.dilution}%`}</Td>
                                  <Td align="right" mono dense className="sheet-pct hidden sm:table-cell text-mute whitespace-nowrap w-14 sm:w-16 shrink-0">{n2(subLine.pct * share)}</Td>
                                  <Td dense className="sheet-share hidden lg:table-cell w-16 xl:w-20 2xl:w-24 shrink-0" />
                                  <Td align="right" mono dense className="sheet-weigh text-mute bg-jade/5 border-x border-jade/20 whitespace-nowrap w-16 sm:w-20 shrink-0">{grams(subG)}</Td>
                                  <Td align="right" mono dense className="sheet-cost text-mute whitespace-nowrap w-16 sm:w-20 shrink-0">{money(subLine.cost * share * batchFactor)}</Td>
                                  <Td dense className="sheet-comment hidden sm:table-cell min-w-[70px] max-w-[130px]" />
                                  <Td dense className="sheet-actions w-12 sm:w-14 shrink-0" />
                                </Tr>
                              );
                            })
                          ) : (
                            <Tr className="sheet-sub bg-ink-900/30">
                              <td colSpan={selecting ? 10 : 9} className="sheet-note px-3 py-2 pl-8 sm:pl-10 text-[11px] text-mute italic">
                                No ingredients found in this accord.
                              </td>
                            </Tr>
                          )
                        )}
                      </Fragment>
                    );
                  })}
                  <tr className="sheet-total bg-ink-850 font-semibold">
                    {selecting && <Td dense className="sheet-check w-8 shrink-0" />}
                    <Td dense className="sheet-name min-w-[130px] sm:min-w-[180px]">Total</Td>
                    <Td align="right" mono dense className="sheet-parts w-16 sm:w-20 shrink-0">{n2(totalParts)}</Td>
                    <Td dense className="sheet-dil w-16 sm:w-20 shrink-0" />
                    <Td align="right" mono dense className="sheet-pct hidden sm:table-cell whitespace-nowrap w-14 sm:w-16 shrink-0">100.00</Td>
                    <Td dense className="sheet-share hidden lg:table-cell w-16 xl:w-20 2xl:w-24 shrink-0" />
                    <Td align="right" mono dense className="sheet-weigh text-jade font-bold bg-jade/10 border-x border-b border-jade/20 whitespace-nowrap w-16 sm:w-20 shrink-0 rounded-b">{grams(batchSize)}</Td>
                    <Td align="right" mono dense className="sheet-cost whitespace-nowrap w-16 sm:w-20 shrink-0">
                      {money(analysis.costPerGCompound * batchSize)}
                    </Td>
                    <Td dense className="sheet-comment hidden sm:table-cell min-w-[70px] max-w-[130px]" />
                    <Td dense className="sheet-actions w-12 sm:w-14 shrink-0" />
                  </tr>
                </tbody>
              </TableWrap>
            )}

            {diffMode && diffTarget && removedComponents.length > 0 && (
              <div className="border-t border-rose-900/30 bg-rose-950/15 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-rose-300 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400" />
                    <span>Components removed from v{diffTarget.version} ({removedComponents.length})</span>
                  </span>
                  <span className="text-[11px] text-mute">
                    Present in {diffTarget.name} v{diffTarget.version} but omitted here
                  </span>
                </div>

                <div className="divide-y divide-rose-900/20 rounded border border-rose-900/30 bg-ink-950/60 overflow-hidden">
                  {removedComponents.map((rc, rIdx) => {
                    const ing = rc.kind === "ingredient" ? ingredients.find((i) => i.id === rc.refId) : undefined;
                    const acc = rc.kind === "accord" ? accords.find((a) => a.id === rc.refId) : undefined;
                    const name = ing?.name || acc?.name || nameOf(rc);

                    return (
                      <div
                        key={`removed-${rc.refId}-${rIdx}`}
                        className="flex items-center justify-between p-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="line-through text-dim font-medium">{name}</span>
                          <span className="rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 px-1 py-0.5 text-[11px] font-mono uppercase">
                            REMOVED
                          </span>
                          {ing?.note && <NoteTag note={ing.note} />}
                          <span className="text-[11px] text-mute font-mono">
                            was {rc.parts} pts @ {rc.dilution ?? 100}%
                          </span>
                        </div>

                        <Button
                          type="button"
                          onClick={() => {
                            mutate((d) => [...d, { ...rc }]);
                          }}
                          className="text-[11px] text-jade hover:border-jade"
                        >
                          + Restore line
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-2 border-t border-ink-700 px-3 py-2">
              <div className="min-w-[200px] flex-1">
                <ComponentPicker
                  ingredients={ingredients.filter((i) => !i.deletedAt)}
                  accords={accords}
                  onCreateWishlist={async (name) => {
                    const id = await createQuickIngredient(name);
                    return {
                      id,
                      name,
                      deletedAt: null,
                      synonym: null,
                      cas: null,
                      type: "aroma-chemical",
                      family: "woody",
                      note: "heart",
                      impact: 5,
                      tenacity: 24,
                      dilution: 100,
                      solvent: null,
                      dilutions: [],
                      description: null,
                      supplier: null,
                      owned: false,
                      stockG: 0,
                      reorderG: 0,
                      pricePerG: 0,
                      updatedAt: new Date(),
                      createdAt: new Date(),
                      tags: [],
                      descriptors: [],
                    } as unknown as Ingredient;
                  }}
                  onAdd={(line) => {
                    mutate((d) => [
                      ...d,
                      {
                        kind: line.kind,
                        refId: line.refId,
                        parts: line.parts,
                        ...(line.dilution != null ? { dilution: line.dilution } : {}),
                      },
                    ]);
                  }}
                />
              </div>
            </div>
          </Panel>

          {/* ------------------------------------------- expanded materials */}
          {(() => {
            const expandedAccordNames = new Set(
              [...expandedAccords]
                .map((id) => accords.find((a) => a.id === id)?.name)
                .filter(Boolean)
            );
            const bottomScaled = scaled.filter(
              (s) => s.line.via.length > 0 && !expandedAccordNames.has(s.line.via[0])
            );

            if (bottomScaled.length === 0) return null;

            return (
              <Panel title="Expanded material list — accords resolved">
                <TableWrap fit>
                  <thead>
                    <tr>
                      <Th dense>Material</Th>
                      <Th dense>Via</Th>
                      <Th dense align="right">% cpd</Th>
                      <Th dense align="right">Neat %</Th>
                      <Th dense align="right" className="bg-jade/10 text-jade font-semibold border-x border-jade/20 rounded-t">Weigh</Th>
                      <Th dense align="right">Cost</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {bottomScaled.map(({ line, grams: g }, k) => (
                      <Tr key={`${line.ingredient.id}-${k}`}>
                        <Td dense>
                          <MaterialHover material={line.ingredient} library={ingredients}>
                            <span 
                              className={`font-medium underline decoration-ink-600 decoration-dotted underline-offset-2 hover:text-jade cursor-pointer ${line.ingredient.deletedAt ? 'text-danger line-through opacity-70' : 'text-bright'}`}
                              title={line.ingredient.deletedAt ? "Deleted from library" : ""}
                            >
                              {line.ingredient.name}
                            </span>
                          </MaterialHover>{" "}
                          <NoteTag note={line.ingredient.note} />
                        </Td>
                        <Td dense className="text-[11px] text-mute">
                          {line.via.length > 0 ? line.via.join(" › ") : "direct"}
                        </Td>
                        <Td dense align="right" mono className="whitespace-nowrap">{n2(line.pct)}</Td>
                        <Td dense align="right" mono className="text-dim whitespace-nowrap">{n2(line.neatPct)}</Td>
                        <Td dense align="right" mono className="text-jade font-bold bg-jade/10 border-x border-jade/20 whitespace-nowrap">{grams(g)}</Td>
                        <Td dense align="right" mono className="text-dim whitespace-nowrap">{money(line.cost)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
              </Panel>
            );
          })()}
        </div>

        {/* ------------------------------------------------------- analysis */}
        <div className="min-w-0 space-y-3">

          <Panel title="IFRA — against finished product">
            {analysis.ifra.length === 0 ? (
              <Empty>No restricted materials in this formula.</Empty>
            ) : (
              <TableWrap fit>
                <thead>
                  <tr>
                    <Th dense>Material</Th>
                    <Th dense align="right">In product</Th>
                    <Th dense align="right">Limit</Th>
                    <Th dense align="right">Use</Th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.ifra.map((f) => {
                    const cap = f.ratio > 1 ? maxSafeParts(f.ingredientId) : null;
                    return (
                      <Tr key={f.ingredientId}>
                        <Td dense className="text-bright">
                          {f.name}
                          {cap && (
                            <div className="num mt-0.5 text-[11px] text-mute">
                              legal at {n2(cap.parts)} parts
                            </div>
                          )}
                        </Td>
                        <Td dense align="right" mono className="whitespace-nowrap">{n2(f.inProduct)}%</Td>
                        <Td dense align="right" mono className="text-mute whitespace-nowrap">{n2(f.limit)}%</Td>
                        <Td
                          dense
                          align="right"
                          mono
                          className={`whitespace-nowrap ${
                            f.ratio > 1 ? "text-danger" : f.ratio > 0.8 ? "text-warn" : "text-ok"
                          }`}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            {n1(f.ratio * 100)}%
                            {/* Only a line dosed on this sheet can be capped
                                here; through an accord it is the accord's. */}
                            {cap && (
                              <Button
                                onClick={() =>
                                  mutate((d) => {
                                    d[cap.idx] = { ...d[cap.idx], parts: cap.parts };
                                    return d;
                                  })
                                }
                                title={`Reduce to ${n2(cap.parts)} parts, the most this formula may hold`}
                              >
                                Cap to limit
                              </Button>
                            )}
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </Panel>

          {aside}

          <AttachmentPanel parentType="formula" parentId={formula.id} asPanel compact />

          {shortages.length > 0 && (
            <Panel
              title={`Stock shortfall for a ${n1(batchSize)} g batch`}
              right={
                <Button type="button" onClick={() => setCreateMaterialOpen(true)}>
                  + New Material
                </Button>
              }
            >
              <TableWrap fit>
                <thead>
                  <tr>
                    <Th dense>Material</Th>
                    <Th dense align="right">Need</Th>
                    <Th dense align="right">Have</Th>
                    <Th dense align="right">Order Qty</Th>
                  </tr>
                </thead>
                <tbody>
                  {shortages.map((s) => {
                    const isDirect = components.some(c => c.kind === "ingredient" && c.refId === s.ingredient.id);
                    const directDoseCount = components.filter(c => c.kind === "ingredient" && c.refId === s.ingredient.id).length;
                    const shortfallG = calculateMaterialShortfall({
                      requiredG: s.needed,
                      stockG: s.ingredient.stockG,
                      reorderG: s.ingredient.reorderG ?? 0,
                      owned: s.ingredient.owned,
                    });
                    const offer = s.ingredient.suppliers.find((o) => o.preferred) ?? s.ingredient.suppliers[0];
                    const { buyG, packs } = calculateMaterialPurchase(shortfallG, offer, s.ingredient.pricePerG);
                    return (
                      <Tr key={s.ingredient.id}>
                        <Td dense className="text-bright">
                          <div>
                            <MaterialHover material={s.ingredient} library={ingredients}>
                              {s.ingredient.name}
                            </MaterialHover>
                          </div>
                          {directDoseCount > 1 && (
                            <div className="text-[11px] text-mute">
                              dosed in {directDoseCount} lines
                            </div>
                          )}
                        </Td>
                        <Td dense align="right" mono className="text-warn whitespace-nowrap">
                          <div>{grams(s.needed)}</div>
                          {s.hasDilution && (
                            <div className="text-[11px] font-sans text-mute">
                              neat ({grams(s.solutionG)} sol.)
                            </div>
                          )}
                        </Td>
                        <Td dense align="right" mono className="text-mute whitespace-nowrap">
                          {grams(s.ingredient.stockG)}
                        </Td>
                        <Td dense align="right" mono className="text-jade font-medium whitespace-nowrap">
                          <div className="font-semibold">{grams(buyG)}</div>
                          {packs > 0 ? (
                            <div className="text-[11px] font-sans text-mute">
                              {packs} pk ({offer?.packSizeG}g)
                            </div>
                          ) : s.ingredient.reorderG > 0 && buyG < s.ingredient.reorderG ? (
                            <div className="text-[11px] font-sans text-mute">
                              min {grams(s.ingredient.reorderG)}
                            </div>
                          ) : null}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </Panel>
          )}

          {analysis.unresolved.length > 0 && (
            <Panel title="Unresolved references">
              <div className="p-3 text-[11px] text-danger">
                {analysis.unresolved.length} line(s) point at a material or accord that no
                longer exists. Remove them from the sheet.
              </div>
            </Panel>
          )}
        </div>
      </div>

      {/* ------------------------------------------- bulk actions floating bar */}
      {selecting && selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-150">
          <span className="text-sm font-medium text-bright">{selected.size} selected</span>
          <div className="flex gap-2">
            {selectedIngredientIds.length > 0 && (
              <>
                <Button variant="default" onClick={() => setBulkEditOpen(true)}>Edit</Button>
            <Button variant="default" onClick={handleBulkEnrich}>Auto-fill AI</Button>
              </>
            )}
            <Button variant="danger" onClick={handleBulkDelete}>Delete</Button>
            <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={deleteModalOpen || deleteTargetIdx !== null}
        count={deleteTargetIdx !== null ? 1 : selected.size}
        title={deleteTargetIdx !== null && components[deleteTargetIdx] ? `Remove "${nameOf(components[deleteTargetIdx])}"?` : undefined}
        subtitle={deleteTargetIdx !== null ? "This will remove the item from the formula. You can undo for 10 seconds." : undefined}
        itemName="line item"
        onCancel={() => {
          setDeleteModalOpen(false);
          setDeleteTargetIdx(null);
        }}
        onConfirm={() => {
          if (deleteTargetIdx !== null) {
            handleRemoveSingle(deleteTargetIdx);
            setDeleteTargetIdx(null);
          } else {
            handleConfirmBulkDelete();
          }
        }}
      />

      {enrichingProgress && (
        <div className="fixed inset-0 bg-ink-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-ink-900 border border-ink-700 rounded-lg p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-semibold text-bright">Enriching Materials</h3>
            <p className="text-xs text-mute">
              Calling AI API... ({enrichingProgress.current} / {enrichingProgress.total})
            </p>
            <div className="w-full bg-ink-800 h-1.5 rounded-full overflow-hidden">
              <div 
                className="bg-jade h-full transition-all duration-300"
                style={{ width: `${(enrichingProgress.current / enrichingProgress.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {bulkEditOpen && (
        <BulkEditModal
          ids={selectedIngredientIds}
          open={bulkEditOpen}
          onClose={() => setBulkEditOpen(false)}
          onComplete={(updates) => {
            if (updates?.dilution !== undefined) {
              const newDil = Number(updates.dilution);
              if (!isNaN(newDil) && newDil > 0) {
                mutate((d) =>
                  d.map((c, i) => {
                    if (selected.has(i) && c.kind === "ingredient") {
                      const prev = c.dilution ?? 100;
                      const parts =
                        holdNeat && prev > 0
                          ? Number((((c.parts || 0) * prev) / newDil).toFixed(3))
                          : c.parts;
                      return { ...c, dilution: newDil, parts };
                    }
                    return c;
                  })
                );
              }
            }
            setBulkEditOpen(false);
            setSelected(new Set());
            setSelecting(false);
          }}
        />
      )}

      {swappingTarget && (
        <Modal
          open={true}
          onClose={() => setSwappingTarget(null)}
          title={`Replace ${nameOf(components[swappingTarget.idx])}`}
          width="md"
        >
          <div className="p-4 sm:p-5 h-[300px]">
            <label className="text-[12px] font-medium text-mute block mb-3">
              Search for a replacement. When no match exists, you can create one and it
              will be automatically added to your wishlist.
            </label>
            <ComponentPicker
              ingredients={ingredients.filter((i) => !i.deletedAt)}
              accords={accords}
              onCreateWishlist={async (name) => {
                const id = await createQuickIngredient(name);
                // Return a dummy ingredient object so the picker can display it immediately
                return {
                  id,
                  name,
                  deletedAt: null,
                  synonym: null,
                  cas: null,
                  type: "aroma-chemical",
                  family: "woody",
                  note: "heart",
                  impact: 5,
                  tenacity: 24,
                  dilution: 100,
                  solvent: null,
                  dilutions: [],
                  description: null,
                  supplier: null,
                  owned: false,
                  stockG: 0,
                  reorderG: 0,
                  costPerG: 0,
                  pricePerG: 0,
                  updatedAt: new Date(),
                  createdAt: new Date(),
                  tags: [],
                  descriptors: [],
                  ifras: []
                } as unknown as Ingredient;
              }}
              onAdd={(line) => {
                mutate((d) => {
                  const copy = [...d];
                  copy[swappingTarget.idx] = {
                    ...copy[swappingTarget.idx],
                    kind: line.kind,
                    refId: line.refId,
                  };
                  return copy;
                });
                setSwappingTarget(null);
              }}
            />
          </div>
        </Modal>
      )}

      {createMaterialOpen && (
        <MaterialModal
          material={null}
          library={ingredients.filter((i) => !i.deletedAt)}
          open={createMaterialOpen}
          onClose={() => setCreateMaterialOpen(false)}
        />
      )}
    </div>
  );
}
