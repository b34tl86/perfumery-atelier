"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import { addMaterialDilution, saveAccord, branchAccord, bulkEnrichIngredient, convertAccordToFormula } from "@/app/actions";
import { BulkEditModal } from "./BulkEditModal";
import { FormulaVisuals } from "./FormulaVisuals";
import { Substitutes } from "./Substitutes";
import { WeighMode, type WeighLine } from "./WeighMode";
import { costNote, ifraStatus } from "@/lib/formulaHealth";
import { useBenchPrefs } from "./bench-prefs";
import { MaterialHover } from "./MaterialHover";
import { ComponentPicker } from "./ComponentPicker";
import { Modal } from "./Modal";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  ScentStrip,
  SearchInput,
  SelectionCheck,
  LinkButton,
  Meter,
  NoteTag,
  Panel,
  Stat,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
} from "./ui";
import { STATUSES, grams, labelize, n1, n2, FAMILIES } from "@/lib/format";
import { money } from "@/lib/currency";

/**
 * The strength a line is dosed at, chosen from the solutions the material is
 * actually kept at.
 *
 * Anything else is a custom strength, and a custom strength that gets used is
 * a bottle that now exists on the shelf — so it is written back to the
 * material, where the next accord will find it offered.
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
          className="num w-16 text-right"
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
      className="num w-20 text-right"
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

export function AccordBench({
  accord,
  ingredients,
  accords,
  alcoholPricePerG,
  asideLead,
  aside,
}: {
  accord: Accord;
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
    return [...accord.components].sort((a, b) => {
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
  const [concentration] = useState(100);
  const { defaultBatchG } = useBenchPrefs();
  const [batchSize, setBatchSize] = useState(defaultBatchG);
  const [dirty, setDirty] = useState(false);
  /**
   * With this on, changing a line's dilution keeps the neat material constant
   * by rescaling its parts: 1 part at 100% becomes 10 parts at 10%, which is
   * the same aromatic dose in a larger volume of solution.
   */
  const [holdNeat, setHoldNeat] = useState(false);
  const [status, setStatus] = useState(accord.status);
  const [weighing, setWeighing] = useState(false);
  const [fullWidthSheet, setFullWidthSheet] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterValue, setFilterValue] = useState("");
  
  let filterNote = "";
  let filterFamily = "";
  let filterStock = "";
  if (filterValue.startsWith("note:")) filterNote = filterValue.split(":")[1];
  else if (filterValue.startsWith("family:")) filterFamily = filterValue.split(":")[1];
  else if (filterValue.startsWith("stock:")) filterStock = filterValue.split(":")[1];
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
  const [costQty, setCostQty] = useState<number>(() => {
    if (typeof window === "undefined") return 1;
    const saved = window.localStorage.getItem("costQty");
    return saved ? Number(saved) : 1;
  });
  const [sortOption, setSortOption] = useState<string>("mass");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [normOption, setNormOption] = useState<string>("");

  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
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

  // Note: Accord components can't be strictly identified as Ingredients alone if they are accords.
  // But bulk actions (enrich/edit) only apply to ingredients. 
  // Let's filter selected to only valid ingredient IDs for those actions.
  const selectedIngredientIds = useMemo(() => {
    return Array.from(selected)
      .map((idx) => components[idx])
      .filter((c) => c && c.kind === "ingredient")
      .map((c) => c.refId);
  }, [selected, components]);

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
    
    setEnrichingProgress(null);
    setSelected(new Set());
    setSelecting(false);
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
      message: `Removed ${removed.length} item${removed.length === 1 ? "" : "s"} from accord`,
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
   * Scales the accord so one chosen line lands on an exact figure, keeping
   * every ratio. A perfumer reads a accord against its benchmark — Iso E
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
   * at the accord's concentration. Solution parts, so a dilution is honoured.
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
      message: `Removed ${name} from accord`,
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
    fd.set("id", accord.id);
    fd.set("name", accord.name);
    fd.set("family", accord.family ?? "woody");
    fd.set("notes", accord.notes ?? "");
    fd.set("components", JSON.stringify(components));
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    await saveAccord(fd);
    setDirty(false);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      {/* ---------------------------------------------------------- header */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-[26px] font-medium leading-tight text-bright">{accord.name}</h1>
        <span className="text-xs text-dim">{labelize(accord.family)}</span>
        <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              persist({ status: e.target.value });
            }}
            className="w-28"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {labelize(s)}
              </option>
            ))}
          </select>
          <form action={branchAccord}>
            <input type="hidden" name="id" value={accord.id} />
            <Button type="submit">Branch v{accord.version + 1}</Button>
          </form>
          <LinkButton href={`/production?accord=${accord.id}`}>Record batch</LinkButton>
          <LinkButton
            href={
              accord.parentId
                ? `/accords/compare?a=${accord.parentId}&b=${accord.id}`
                : `/accords/compare?b=${accord.id}`
            }
          >
            Compare
          </LinkButton>
          <Button variant="primary" size="md" disabled={(!dirty || saving) ? true : undefined} onClick={() => persist()}>
            {saving ? "Saving…" : dirty ? "Save accord" : "Saved"}
          </Button>
        </div>
        <div className="basis-full">
          <ScentStrip pyramid={analysis.pyramid} />
        </div>
      </div>

      {/* ----------------------------------------------------------- stats */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat
          label="Materials"
          value={analysis.lines.length}
          tone={analysis.unresolved.length > 0 ? "danger" : "default"}
          sub={
            <div className="flex flex-col">
              <span>{components.length} dosed</span>
              {(analysis.unresolved.length > 0 || missingCount > 0) ? (
                 <span className="text-danger leading-tight mt-0.5">
                   {analysis.unresolved.length > 0 && `${analysis.unresolved.length} unresolved`}
                   {analysis.unresolved.length > 0 && missingCount > 0 && <br/>}
                   {missingCount > 0 && `${missingCount} out of stock`}
                 </span>
              ) : (
                 <span className="text-ok leading-tight mt-0.5">All in stock</span>
              )}
            </div>
          }
        />
        <Stat label="Total parts" value={n1(analysis.totalParts)} sub="solution basis" />
        <Stat
          label="Neat material"
          value={`${n1(
            analysis.totalParts > 0
              ? (analysis.totalNeatParts / analysis.totalParts) * 100
              : 0,
          )}%`}
          sub={`${n2(analysis.totalNeatParts)} parts odorous`}
        />
        <Stat
          label="Compound cost"
          value={money(analysis.costPerGCompound * costQty, { decimals: 3 })}
          sub={
            <span className="flex flex-col items-start">
              <select
                value={costQty}
                onChange={(e) => {
                  setCostQty(Number(e.target.value));
                  localStorage.setItem("costQty", e.target.value);
                }}
                className="bg-transparent text-mute hover:text-bright outline-none cursor-pointer border-b border-dashed border-ink-600 hover:border-bright p-0 m-0 w-auto text-left"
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
          label="IFRA"
          value={ifra.headline}
          tone={ifra.tone}
          sub={
            <span className="flex flex-col">
              <span>at {n1(concentration)}% in product</span>
              <span>{ifra.detail}</span>
            </span>
          }
        />
        <Stat
          label="Stock"
          value={shortages.length > 0 ? `${shortages.length} short` : "Sufficient"}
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
        subtitle="Everything scales with it, so the balance of the accord does not move"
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
                <span className="text-[10px] text-mute">parts</span>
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
        formulaName={accord.name}
        recordHref={`/production?accord=${accord.id}`}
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
          <Panel
            title="Accord sheet"
            right={
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Button
                  type="button"
                  variant="default"
                  onClick={() => setFullWidthSheet((v) => !v)}
                  title={fullWidthSheet ? "Split view with side panel" : "Expand accord sheet to full width"}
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
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink-800 bg-ink-850/50 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                <SearchInput
                  id="accord-search"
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
                  aria-label="Filter accord"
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
                  aria-label="Sort the accord"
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
                  <option value="tenacity">Tenacity (longest lasting)</option>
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
              <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                <div className="flex items-center rounded border border-ink-700 bg-ink-900/90 p-0.5 text-xs shadow-inner">
                  <button
                    type="button"
                    onClick={() => setHoldNeat(true)}
                    className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                      holdNeat
                        ? "bg-jade-muted text-jade shadow-sm border border-jade/40"
                        : "text-mute hover:text-bright border border-transparent"
                    }`}
                    title="Lock Neat %: Changing a line's dilution will auto-adjust its parts so the final neat material amount remains exactly the same."
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={holdNeat ? "text-jade" : "text-mute"}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Neat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHoldNeat(false)}
                    className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                      !holdNeat
                        ? "bg-jade-muted text-jade shadow-sm border border-jade/40"
                        : "text-mute hover:text-bright border border-transparent"
                    }`}
                    title="Lock Line Weight: Changing a line's dilution will NOT adjust its parts. The line will weigh the same, but contain more/less neat material."
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={!holdNeat ? "text-jade" : "text-mute"}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                    <span>Weigh</span>
                  </button>
                </div>

                <div className="mx-1 h-4 w-px bg-ink-700 hidden xl:block" />
                
                <div className="flex items-center gap-2">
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
                    className="w-24"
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
                        className="num w-20 text-right"
                      />
                      <span className="text-[10px] text-mute">g</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {components.length === 0 ? (
              <Empty>Nothing dosed yet. Add a material or an accord below.</Empty>
            ) : (
              <TableWrap className="sheet-wrap" tableClassName="sheet">
                <thead>
                  <tr>
                    {selecting && (
                      <Th align="center" className="sheet-check w-8 shrink-0">
                        <SelectionCheck
                          checked={components.length > 0 && selected.size === components.length}
                          indeterminate={selected.size > 0 && selected.size < components.length}
                          onChange={toggleSelectAll}
                          ariaLabel={selected.size === components.length ? "Clear selection" : "Select all lines"}
                        />
                      </Th>
                    )}
                    <Th className="sheet-name">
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
                        <button type="button" className="uppercase hover:text-bright flex items-center gap-1" onClick={() => handleSort("alpha")}>
                          Component {sortOption === "alpha" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-parts" align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="uppercase hover:text-bright flex items-center gap-1" onClick={() => handleSort("parts")}>
                          Parts {sortOption === "parts" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-dil" align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="uppercase hover:text-bright flex items-center gap-1" onClick={() => handleSort("dilution")}>
                          Dil % {sortOption === "dilution" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-pct" align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="uppercase hover:text-bright flex items-center gap-1" onClick={() => handleSort("parts")}>
                          % of cpd {sortOption === "parts" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-share">Share</Th>
                    <Th align="right" className="sheet-weigh bg-jade/10 text-jade font-semibold border-x border-jade/20">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="uppercase hover:text-jade-300 flex items-center gap-1" onClick={() => handleSort("parts")}>
                          Weigh {sortOption === "parts" && <span>{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-cost" align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="uppercase hover:text-bright flex items-center gap-1" onClick={() => handleSort("cost")}>
                          Cost {sortOption === "cost" && <span className="text-jade">{sortDirection === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </div>
                    </Th>
                    <Th className="sheet-comment">Comment</Th>
                    <Th className="sheet-actions" />
                  </tr>
                </thead>
                <tbody>
                  {components.map((c, idx) => ({ c, idx })).filter(({ c, idx }) => {
                    const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
                    
                    if (searchQuery) {
                      const q = searchQuery.toLowerCase();
                      const name = (ing?.name || "").toLowerCase();
                      const synonym = (ing?.synonym || "").toLowerCase();
                      if (!name.includes(q) && !synonym.includes(q)) return false;
                    }
                    if (filterNote && ing && ing.note !== filterNote) return false;
                    if (filterFamily && ing && ing.family !== filterFamily) return false;
                    if (filterStock === "in-stock" && ing && ing.stockG <= 0) return false;
                    if (filterStock === "missing" && ing && ing.stockG > 0) return false;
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
                    return (
                      <Fragment key={`frag-${c.refId}-${idx}`}>
                        <Tr key={`${c.refId}-${idx}`} className={selecting ? "select-none" : undefined}>
                          {selecting && (
                            <Td align="center" className="sheet-check w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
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
                          <Td className="sheet-name">
                            <div className="flex items-center gap-1.5">
                              {c.kind === "accord" && (
                                <span className="rounded border border-jade-dim bg-jade-muted px-1 text-[9px] uppercase text-jade">
                                  acc
                                </span>
                              )}
                              {ing ? (
                                <MaterialHover material={ing} library={ingredients}>
                                  <span className="font-medium text-bright underline decoration-ink-600 decoration-dotted underline-offset-2">
                                    {nameOf(c)}
                                  </span>
                                </MaterialHover>
                              ) : (
                                <span className="font-medium text-bright">{nameOf(c)}</span>
                              )}
                              {ing && <NoteTag note={ing.note} />}
                            </div>
                            {ing && (
                              <div className="text-[10px] text-mute">
                                {labelize(ing.family)} · impact {ing.impact} · {ing.tenacity}h
                              </div>
                            )}
                          </Td>
                          <Td className="sheet-parts" align="right">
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
                              className="num w-20 text-right"
                            />
                          </Td>
                          <Td className="sheet-dil" align="right">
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
                          <Td className="sheet-pct" align="right" mono>{n2(pct)}</Td>
                          <Td className="sheet-share w-24">
                            <Meter value={pct} max={100} tone="jade" />
                          </Td>
                          <Td align="right" mono className="sheet-weigh text-jade font-bold bg-jade/10 border-x border-jade/20">{grams(g)}</Td>
                          <Td align="right" mono className="sheet-cost text-dim">{money(cost)}</Td>
                          <Td className="sheet-comment">
                            <input
                              aria-label={`Comment on ${nameOf(c)}`}
                              value={c.comment ?? ""}
                              onChange={(e) =>
                                mutate((d) => {
                                  d[idx] = { ...d[idx], comment: e.target.value };
                                  return d;
                                })
                              }
                              className="w-32"
                              placeholder="—"
                            />
                          </Td>
                          <Td className="sheet-actions" align="right">
                            <div className="flex items-center justify-end gap-1.5">
                              {c.kind === "accord" && (
                                <Button
                                  type="button"
                                  onClick={() => toggleAccordExpand(c.refId)}
                                  title="Show or hide materials in this accord"
                                >
                                  {expandedAccords.has(c.refId) ? "Hide" : "Show"}
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                onClick={() => setDeleteTargetIdx(idx)}
                              >
                                ×
                              </Button>
                            </div>
                          </Td>
                        </Tr>
                        {c.kind === "accord" && expandedAccords.has(c.refId) && (
                          matched.length > 0 ? (
                            matched.map((subLine, subK) => {
                              const subG = totalParts > 0 ? ((subLine.parts * share) / totalParts) * batchSize : 0;
                              return (
                                <Tr key={`sub-${idx}-${subLine.ingredient.id}-${subK}`} className="sheet-sub bg-ink-900/50">
                                  {selecting && <Td className="sheet-check" />}
                                  <Td className="sheet-name pl-6 text-[11px]">
                                    <div className="flex items-center gap-1.5 pl-3">
                                      <span className="text-mute/60">↳</span>
                                      <MaterialHover material={subLine.ingredient} library={ingredients}>
                                        <span className="font-medium text-dim hover:text-bright underline decoration-ink-600 decoration-dotted underline-offset-2">
                                          {subLine.ingredient.name}
                                        </span>
                                      </MaterialHover>
                                      <NoteTag note={subLine.ingredient.note} />
                                    </div>
                                  </Td>
                                  <Td align="right" mono className="sheet-parts text-mute">{n2(subLine.parts * share)}</Td>
                                  <Td align="right" mono className="sheet-dil text-mute">{subLine.dilution === 100 ? "—" : `${subLine.dilution}%`}</Td>
                                  <Td align="right" mono className="sheet-pct text-mute">{n2(subLine.pct * share)}</Td>
                                  <Td className="sheet-share" />
                                  <Td align="right" mono className="sheet-weigh text-mute bg-jade/5 border-x border-jade/20">{grams(subG)}</Td>
                                  <Td align="right" mono className="sheet-cost text-mute">{money(subLine.cost * share * batchFactor)}</Td>
                                  <Td className="sheet-comment" />
                                  <Td className="sheet-actions" />
                                </Tr>
                              );
                            })
                          ) : (
                            <Tr className="sheet-sub bg-ink-900/30">
                              <td colSpan={selecting ? 10 : 9} className="sheet-note px-3 py-2 pl-10 text-[11px] text-mute italic">
                                No ingredients found in this accord.
                              </td>
                            </Tr>
                          )
                        )}
                      </Fragment>
                    );
                  })}
                  <tr className="sheet-total bg-ink-850 font-semibold">
                    {selecting && <Td className="sheet-check" />}
                    <Td className="sheet-name">Total</Td>
                    <Td className="sheet-parts" align="right" mono>{n2(totalParts)}</Td>
                    <Td className="sheet-dil" />
                    <Td className="sheet-pct" align="right" mono>100.00</Td>
                    <Td className="sheet-share" />
                    <Td align="right" mono className="sheet-weigh text-jade font-bold bg-jade/10 border-x border-b border-jade/20 rounded-b">{grams(batchSize)}</Td>
                    <Td className="sheet-cost" align="right" mono>
                      {money(analysis.costPerGCompound * batchSize)}
                    </Td>
                    <Td className="sheet-comment" />
                    <Td className="sheet-actions" />
                  </tr>
                </tbody>
              </TableWrap>
            )}

            <div className="flex flex-wrap items-end gap-2 border-t border-ink-700 px-3 py-2">
              <div className="min-w-[240px] flex-1">
                <ComponentPicker
                  ingredients={ingredients}
                  accords={accords}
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
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Material</Th>
                      <Th>Via</Th>
                      <Th align="right">% of cpd</Th>
                      <Th align="right">Neat %</Th>
                      <Th align="right" className="bg-jade/10 text-jade font-semibold border-x border-jade/20 rounded-t">Weigh</Th>
                      <Th align="right">Cost</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {bottomScaled.map(({ line, grams: g }, k) => (
                      <Tr key={`${line.ingredient.id}-${k}`}>
                        <Td>
                          <MaterialHover material={line.ingredient} library={ingredients}>
                            <span className="font-medium text-bright underline decoration-ink-600 decoration-dotted underline-offset-2 hover:text-jade cursor-pointer">
                              {line.ingredient.name}
                            </span>
                          </MaterialHover>{" "}
                          <NoteTag note={line.ingredient.note} />
                        </Td>
                        <Td className="text-[10px] text-mute">
                          {line.via.length > 0 ? line.via.join(" › ") : "direct"}
                        </Td>
                        <Td align="right" mono>{n2(line.pct)}</Td>
                        <Td align="right" mono className="text-dim">{n2(line.neatPct)}</Td>
                        <Td align="right" mono className="text-jade font-bold bg-jade/10 border-x border-jade/20">{grams(g)}</Td>
                        <Td align="right" mono className="text-dim">{money(line.cost)}</Td>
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
              <Empty>No restricted materials in this accord.</Empty>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th align="right">In product</Th>
                    <Th align="right">Limit</Th>
                    <Th align="right">Use</Th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.ifra.map((f) => {
                    const cap = f.ratio > 1 ? maxSafeParts(f.ingredientId) : null;
                    return (
                      <Tr key={f.ingredientId}>
                        <Td className="text-bright">
                          {f.name}
                          {cap && (
                            <div className="num mt-0.5 text-[10px] text-mute">
                              legal at {n2(cap.parts)} parts
                            </div>
                          )}
                        </Td>
                        <Td align="right" mono>{n2(f.inProduct)}%</Td>
                        <Td align="right" mono className="text-mute">{n2(f.limit)}%</Td>
                        <Td
                          align="right"
                          mono
                          className={
                            f.ratio > 1 ? "text-danger" : f.ratio > 0.8 ? "text-warn" : "text-ok"
                          }
                        >
                          <div className="flex items-center justify-end gap-2">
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
                                title={`Reduce to ${n2(cap.parts)} parts, the most this accord may hold`}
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

          {shortages.length > 0 && (
            <Panel title={`Stock shortfall for a ${n1(batchSize)} g batch`}>
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Material</Th>
                    <Th align="right">Need</Th>
                    <Th align="right">Have</Th>
                    <Th>Instead</Th>
                  </tr>
                </thead>
                <tbody>
                  {shortages.map((s) => {
                    const isDirect = components.some(c => c.kind === "ingredient" && c.refId === s.ingredient.id);
                    const directDoseCount = components.filter(c => c.kind === "ingredient" && c.refId === s.ingredient.id).length;
                    const isIndirect = analysis.lines.some(l => l.ingredient.id === s.ingredient.id && l.via.length > 0);
                    return (
                      <Tr key={s.ingredient.id}>
                        <Td className="text-bright">
                          <div>{s.ingredient.name}</div>
                          {directDoseCount > 1 && (
                            <div className="text-[10px] text-mute">
                              dosed in {directDoseCount} lines
                            </div>
                          )}
                        </Td>
                        <Td align="right" mono className="text-warn">
                          <div>{grams(s.needed)}</div>
                          {s.hasDilution && (
                            <div className="text-[10px] font-sans text-mute">
                              neat ({grams(s.solutionG)} sol.)
                            </div>
                          )}
                        </Td>
                        <Td align="right" mono className="text-mute">
                          {grams(s.ingredient.stockG)}
                        </Td>
                        <Td className="max-w-[260px] whitespace-normal align-top">
                          <Substitutes
                            target={s.ingredient}
                            library={ingredients}
                            neededG={s.needed}
                            onSwap={
                              isDirect
                                ? (replacementId) =>
                                    swapMaterial(s.ingredient.id, replacementId)
                                : undefined
                            }
                          />
                          {isIndirect && (
                            <p className="mt-1 text-[10px] text-mute">
                              dosed through accords — swap it in the accord
                            </p>
                          )}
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
        subtitle={deleteTargetIdx !== null ? "This will remove the item from the accord. You can undo for 10 seconds." : undefined}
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
            <h3 className="text-lg font-bold text-bright">Analysing materials</h3>
            <p className="text-sm text-mute">
              Calling AI API... ({enrichingProgress.current} / {enrichingProgress.total})
            </p>
            <div className="h-1 w-full bg-ink-800 rounded-full overflow-hidden">
              <div 
                className="h-full bg-jade transition-all duration-300 ease-out" 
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
    </div>
  );
}
