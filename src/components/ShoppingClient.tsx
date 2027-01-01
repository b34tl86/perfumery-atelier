"use client";

import Link from "next/link";
import { useMemo, useState, useRef, useEffect } from "react";
import { asWindow, sliding } from "@/lib/motion";
import { clickRow } from "@/lib/deletedItems";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula, scaleToMass } from "@/lib/calc";
import { Blend,
  Button,
  DeleteConfirmModal,
  Empty,
  PageHeader,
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
  ViewSwitch,
  type ViewMode,
  SelectionBar,
  UndoToastBottom,
  NumberInput,
} from "./ui";
import { Icon, type IconName } from "./icons";
import { PinBar } from "./PinBar";
import { grams, labelize } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount, costMoney, exportAmount, money, rateNote, shownCode } from "@/lib/currency";
import { calculateMaterialPurchase, calculatePlannedShortfall, compareCas, compareCost, preferredOffer } from "@/lib/material-costing";
import { levelOf, live, needsBuying, toBuyList } from "@/lib/benchCounts";
import { liveCopyOf } from "@/lib/formulaHealth";
import { useBenchPrefs, useCan } from "./bench-prefs";
import { LIST_VIEWS, useCompactRows, useLastView } from "./compact-rows-store";
import { usePageSize } from "./paging";
import { TONE_COLOUR, shoppingTone, toneUrgency } from "@/lib/tone";
import { toCsv, type Column } from "@/lib/export";
import { MaterialModal } from "./MaterialModal";
import { PhotoTile } from "./MaterialPhoto";
import { ShoppingImport } from "./ShoppingImport";
import { Modal } from "./Modal";
import { Field } from "./OrderFields";
import type { BuyRow } from "@/lib/importShopping";
import { undoDelivery } from "@/app/actions";
import { ReceiveWindow, type Arriving, type Received } from "./ReceiveWindow";
import { useShoppingList } from "@/lib/useShoppingList";
import { afterDelivery, applyChanges, batchNames, dueOn, toBatch, NOT_ORDERED, NOT_PLANNED, undoOf, type ShoppingChanges, type ShoppingLine, type ShoppingList } from "@/lib/shoppingList";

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
type Source = "restock" | "wishlist" | "both" | "batch" | "plan";
type ExportFormat = "text" | "csv" | "markdown";

/**
 * Ids for the undo history. A monotonic counter rather than Math.random():
 * these only need to be unique within a session, and reading a random number
 * makes a handler impure as far as React's compiler rules are concerned.
 */
let actionSeq = 0;
const SOURCE_LABEL: Record<Source, string> = {
  restock: "Restock",
  wishlist: "Wishlist",
  both: "Restock and wishlist",
  batch: "Batch",
  plan: "Plan only",
};
const nextActionId = () => `action-${++actionSeq}`;

// ─── Batch name window ─────────────────────────────────────────────────────────
function BatchWindow({ count, names, start, already, onAdd, onClose }: {
  count: number;
  names: string[];
  start: string;
  /** Selected materials that are in a batch already, and stay in it. */
  already: string[];
  onAdd: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(start);
  return (
    <Modal open width="card" title="Add to batch" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(name); }}>
        <div className="space-y-3 px-4 pb-4 sm:px-6">
          <Field label="Batch name" htmlFor="batch-name">
            <input id="batch-name" data-autofocus required maxLength={60} autoComplete="off" placeholder="January order" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {names.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Batches you have">
              {names.map((n) => <Button key={n} type="button" aria-pressed={n === name} onClick={() => setName(n)}>{n}</Button>)}
            </div>
          )}
          {already.length > 0 && (
            <p className="text-[12px] text-dim">
              Already in a batch, so not added again: {already.slice(0, 5).join(", ")}{already.length > 5 && ` and ${already.length - 5} more`}.
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-ink-700 px-4 py-3 sm:px-6">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="md" disabled={!name.trim()}>Add {count}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Order list popup ──────────────────────────────────────────────────────────
type OrderLine = Need & { packs: number; buyG: number; cost: number; supplier: string };
const orderColumns: Column<OrderLine>[] = [
  { key: "supplier", header: "Supplier", value: (l) => l.supplier },
  { key: "material", header: "Material", value: (l) => l.ingredient.name },
  { key: "short", header: "Short (g)", value: (l) => amount(l.shortfall, 3), align: "right" },
  { key: "order", header: "Order (g)", value: (l) => amount(l.buyG, 3), align: "right" },
  { key: "packs", header: "Packs", value: (l) => l.packs || "", align: "right" },
  { key: "cost", get header() { return `Cost (${shownCode()})${rateNote()}`; }, value: (l) => (l.cost > 0 ? exportAmount(l.cost) : ""), align: "right" },
  { key: "why", header: "Reason", value: (l) => l.reasons.join("; ") },
];

function OrderListModal({
  needs,
  bySupplier,
  total,
  onClose,
}: {
  needs: OrderLine[];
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
        lines.push(`  ${l.ingredient.name}  ·  ${grams(l.buyG)}${packNote}  ·  ${l.cost > 0 ? money(l.cost) : "unpriced"}`);
      }
      lines.push("");
    }
    if (total > 0) lines.push(`Total: ${costMoney(total, unpriced)}`);
    return lines.join("\n");
  }, [bySupplier, total, unpriced]);

  const csvText = useMemo(() => toCsv(needs, orderColumns), [needs]);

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

  const [copied, setCopied] = useState("");
  const handleCopy = () => {
    navigator.clipboard.writeText(text).then(() => setCopied(text), () => setCopied(""));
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
    <div ref={asWindow} className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div data-veil className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div data-panel className="relative z-10 w-full max-w-2xl rounded border border-ink-700 bg-ink-950 shadow-2xl flex flex-col max-h-[85vh]">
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-ink-800 bg-ink-900/60 shrink-0">
          <span className="text-[11px] text-mute">
            {bySupplier.reduce((s, g) => s + g.lines.length, 0)} items · {bySupplier.length} supplier{bySupplier.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-[11px] font-medium text-bright hover:border-jade hover:text-jade transition-colors"
            >
              <Blend>{copied === text ? "Copied" : "Copy"}</Blend>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded bg-jade px-3 py-1.5 text-[11px] font-medium text-ink-950 hover:brightness-110 transition-all"
            >
              Download .{filename.split(".").pop()}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const offerFor = (m: Ingredient, chosen: Record<string, string>) => m.suppliers.find((o) => o.name === chosen[m.id]) ?? preferredOffer(m);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ─── Main component ──────────────────────────────────────────────────────────
/** Each status in the table: its icon and colour. The guide above the table lists them in this order. */
const STATUS = {
  "Out of stock": { icon: "empty", colour: "text-danger" },
  Low: { icon: "low", colour: "text-warn" },
  Ordered: { icon: "waiting", colour: "text-jade" },
  Wishlist: { icon: "wish", colour: "text-dim" },
  Skipped: { icon: "skipped", colour: "text-mute" },
} satisfies Record<string, { icon: IconName; colour: string }>;
type Status = keyof typeof STATUS;

function StatusIcon({ status, label }: { status: Status; /** Left out where the word is beside it. */ label?: string }) {
  const { icon, colour } = STATUS[status];
  return (
    <span
      {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}
      className={`inline-grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,currentColor_13%,transparent)] align-middle ${colour}`}
    >
      <Icon name={icon} />
    </span>
  );
}

export function ShoppingClient({
  formulas,
  accords,
  ingredients,
  photos,
  alcoholPricePerG,
  tableRowsPerPage = 25,
  rates,
  saved,
  focusId,
}: {
  formulas: FormulaSummary[];
  accords: Accord[];
  ingredients: Ingredient[];
  /** Photo version by material, for those that have one. */
  photos: Record<string, number>;
  alcoholPricePerG: number;
  tableRowsPerPage?: number;
  rates?: Record<string, number>;
  /** The list as the account holds it. */
  saved: ShoppingList;
  /** A material another page sent here to be ordered: first in the list, and marked. */
  focusId?: string;
}) {
  const { lowStockFloorG } = useBenchPrefs();
  const can = useCan();
  const canOpen = can("materials", "view");
  const canReceive = can("materials", "edit") || can("shopping", "edit");
  const canScan = (["materials", "oils", "formulas", "accords"] as const).some((m) => can(m, "edit"));
  /** What can be put in the plan: only what this person was sent. */
  const planKinds = [can("formulas", "view") && "formula", (can("formulas", "view") || can("accords", "view")) && "accord", "material"].filter(Boolean);
  const listed = (word: string, s = "") => planKinds.map((k) => `${k}${s}`).join(", ").replace(/, (?=[^,]*$)/, ` ${word} `);
  const focus = focusId ? live(ingredients).find((i) => i.id === focusId) : undefined;
  const { list, change, saveFailed, retry } = useShoppingList(() =>
    // Owned but with no shortfall (out of stock, no level set): picked, so the link still finds it.
    focus && focus.owned && !needsBuying(focus, lowStockFloorG) && !saved[focus.id]?.planType
      ? applyChanges(saved, { [focus.id]: { planG: preferredOffer(focus)?.packSizeG || 100, planType: "material" } })
      : saved,
    canReceive,
  );
  const { plan, batchOf, selectedSuppliers, skippedIds, removedIds, orderedIds } = useMemo(() => {
    // A deleted formula or material leaves the plan, and is back in it once restored.
    const there = new Map([...live(formulas), ...live(accords), ...live(ingredients)].map((r) => [r.id, r]));
    const lines = Object.entries(list).filter(([id]) => there.has(id));
    const ids = (field: "ordered" | "skipped" | "removed") => new Set(lines.filter(([, l]) => l[field]).map(([id]) => id));
    return {
      plan: Object.fromEntries(lines.flatMap(([id, l]) => (l.planType ? [[id, { mass: l.planG ?? 0, type: l.planType }]] : []))) as Record<string, { mass: number; type: NonNullable<ShoppingLine["planType"]> }>,
      batchOf: new Map(lines.flatMap(([id, l]) => (l.batch ? [[id, l.batch] as const] : []))),
      // A supplier since taken off the material is no longer a choice.
      selectedSuppliers: Object.fromEntries(
        ingredients.flatMap((i) => { const name = list[i.id]?.supplier; return name && i.suppliers.some((o) => o.name === name) ? [[i.id, name]] : []; }),
      ) as Record<string, string>,
      skippedIds: ids("skipped"),
      removedIds: ids("removed"),
      orderedIds: ids("ordered"),
    };
  }, [list, formulas, accords, ingredients]);
  const [source, setSource] = useState<Source>(focus && !focus.owned ? "wishlist" : "restock");
  const [editingMaterial, setEditingMaterial] = useState<Ingredient | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; label: string; undo: () => void }>>([]);
  const [lastToast, setLastToast] = useState<{ id: string; message: string; /** Left out when an undo was refused. */ undo?: () => void; expiresAt: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);
  const [wantedPage, setPage] = useState(1);

  // Multi-selection state
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cascadingSelection, setCascadingSelection] = useState(false);
  const cascadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<"name" | "cas" | "status" | "shortfall" | "order" | "cost" | "supplier">("shortfall");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [batchSearch, setBatchSearch] = useState("");
  const [view, setView] = useLastView<ViewMode>("shopping", LIST_VIEWS, "list");
  const [compactRows, setCompactRows] = useCompactRows("shopping", false);
  const cards = view === "cards";
  const compact = compactRows && !cards;
  const [materialSearch, setMaterialSearch] = useState("");

  useEffect(() => {
    if (focusId) document.getElementById("shopping-focus")?.scrollIntoView({ block: "center" });
  }, [focusId]);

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

  const showToast = (id: string, message: string, undo?: () => void) => {
    setLastToast({
      id,
      message,
      undo,
      expiresAt: Date.now() + 10000,
    });
    setUndoNow(Date.now());
  };

  /** Something that can be undone. */
  const did = (label: string, undo: () => void, toast: string | null = label) => {
    const id = nextActionId();
    setHistory((h) => [...h, { id, label, undo }]);
    if (toast) showToast(id, toast, undo);
  };
  /** Changes the list and offers to undo it. */
  const act = (label: string, changes: ShoppingChanges, toast?: string | null) => {
    const before = undoOf(list, changes);
    change(changes);
    did(label, () => change(before), toast);
  };
  const each = (ids: string[], line: Partial<ShoppingLine>): ShoppingChanges => Object.fromEntries(ids.map((id) => [id, line]));

  // ─── Mark as Ordered Handler ──────────────────────────────────────────────
  /** The order as it stands now: today, what would be bought, and from whom. */
  const orderOf = (n: Need): Partial<ShoppingLine> => {
    const offer = offerFor(n.ingredient, selectedSuppliers);
    return {
      ordered: true,
      orderedOn: new Date().toLocaleDateString("en-CA"),
      orderedG: calculateMaterialPurchase(n.shortfall, offer).buyG,
      orderedFrom: offer?.name ?? null,
    };
  };
  const handleToggleOrdered = (n: Need) => {
    const { id, name } = n.ingredient;
    if (orderedIds.has(id)) act(`Unmarked ${name} as Ordered`, { [id]: NOT_ORDERED });
    else act(`Marked ${name} as Ordered`, { [id]: orderOf(n) }, `Marked ${name} as Ordered (pending delivery)`);
  };
  /** What a delivery brings: the grams that were ordered, else what would be bought now. */
  const arrivingG = (n: Need) =>
    list[n.ingredient.id]?.orderedG || calculateMaterialPurchase(n.shortfall, offerFor(n.ingredient, selectedSuppliers)).buyG;
  /** Materials whose delivery is being entered. */
  const [arriving, setArriving] = useState<Arriving[] | null>(null);
  const openReceive = (chosen: Need[]) =>
    setArriving(chosen.map((n) => {
      const m = n.ingredient;
      return { material: m, expectedG: arrivingG(n), supplier: list[m.id]?.orderedFrom ?? offerFor(m, selectedSuppliers)?.name ?? null, keepsRest: true };
    }));

  /** Takes deliveries that are in stock now off the order, or leaves what is missing on it. */
  const handleReceived = (done: Received[]) => {
    const expected = new Map(arriving?.map((a) => [a.material.id, a.expectedG]));
    const changes = Object.fromEntries(done.map((d) => [d.material.id, afterDelivery(list[d.material.id], { ...d, expectedG: expected.get(d.material.id) ?? 0 })]));
    change(changes);
    const [{ material, grams: got, newStock }] = done;
    const rest = changes[material.id].orderedG;
    const label = done.length === 1 ? `Received ${grams(got)} of ${material.name}` : `Received ${done.length} materials into stock`;
    did(
      label,
      async () => {
        let refused = "";
        for (const { material: m, transactionId } of done) {
          const res = await undoDelivery(transactionId).catch(() => ({ ok: false as const, error: "No answer from the app. Reload and check the stock." }));
          if (res.ok) change(undoOf(list, { [m.id]: changes[m.id] }));
          else refused = `${m.name}: ${res.error}`;
        }
        if (refused) showToast(nextActionId(), refused);
      },
      done.length > 1 ? label : `${label} · ${rest ? `${grams(rest)} still on order` : `Stock updated to ${grams(newStock)}`}`,
    );
    if (selecting) endSelecting();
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
      // In a box these keys take back what was typed, and under an open window nobody would see the list change.
      if ((e.target as Element | null)?.closest?.("input:not([type=checkbox]), textarea") || document.querySelector("[role=dialog]")) return;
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
    const skipped = !skippedIds.has(id);
    act(`${skipped ? "Skipped" : "Restored"} ${name}`, { [id]: { skipped } });
  };

  /** An imported list joins the plan as picked materials, and Undo takes it out again. */
  const handleImport = (rows: BuyRow[]) => {
    act(
      `Added ${rows.length} material${rows.length === 1 ? "" : "s"} to the plan`,
      Object.fromEntries(rows.map((r) => [r.id, { planG: r.grams, planType: "material" as const, removed: false }])),
    );
    setImporting(false);
  };

  const handleRemoveBatchItem = (id: string, name: string) => {
    if (plan[id]) act(`Removed ${name}`, { [id]: NOT_PLANNED }, `Removed ${name} from plan`);
  };

  const handleSupplierChange = (id: string, name: string, supplier: string) => act(`Supplier for ${name}`, { [id]: { supplier } }, null);

  // ─── Needs computation ───────────────────────────────────────────────────
  const allNeeds = useMemo(() => {
    const acc = new Map<string, Need>();
    const touch = (ing: Ingredient) =>
      acc.get(ing.id) ??
      acc.set(ing.id, { ingredient: ing, required: 0, picked: 0, shortfall: 0, reasons: [] }).get(ing.id)!;

    // A deleted material stays loaded so a formula can still resolve it, but
    // it is not something to restock or to buy for the first time.
    const all = source === "both" || source === "batch"; // the batch shows the same grams as All
    if (source === "restock" || all)
      for (const i of toBuyList(ingredients, lowStockFloorG)) touch(i).reasons.push("Low stock");
    if (source === "wishlist" || all)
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
        // A line can still point at a deleted material: buy its live copy, or say there is none.
        const material = liveCopyOf(line.ingredient, ingredients) ?? line.ingredient;
        const n = touch(material);
        n.required += (g * line.dilution) / 100;
        if (!n.reasons.includes(label)) n.reasons.push(label);
        if (material.deletedAt && !n.reasons.includes("Deleted material")) n.reasons.push("Deleted material");
      }
    }

    // What is on its way stays on the list, whichever list was open when it was ordered.
    if (source !== "plan")
      for (const id of orderedIds) {
        const ing = ingredients.find((i) => i.id === id);
        if (ing && list[id].orderedG && !acc.has(id)) touch(ing).reasons.push("Ordered");
      }

    if (source === "batch") for (const i of ingredients) if (batchOf.has(i.id)) touch(i);

    for (const n of acc.values()) {
      const onlyOrdered = n.reasons[0] === "Ordered";
      n.shortfall = onlyOrdered ? list[n.ingredient.id].orderedG! : calculatePlannedShortfall({
        requiredG: n.required,
        pickedG: n.picked,
        // Only picked: buy exactly that, with no top-up to the reorder level.
        needsTopUp: n.reasons.some((r) => r !== "Picked"),
        stockG: n.ingredient.stockG,
        reorderG: levelOf(n.ingredient, lowStockFloorG),
        owned: n.ingredient.owned,
      });
      // Last: a batch says when it is bought, not why, so it adds no grams.
      const batch = batchOf.get(n.ingredient.id);
      if (batch) n.reasons.push(`Batch: ${batch}`);
    }

    return [...acc.values()].filter((n) => (source === "batch" ? batchOf.has(n.ingredient.id) : n.shortfall > 0) && (n.ingredient.id === focusId || !removedIds.has(n.ingredient.id)));
  }, [plan, source, focusId, formulas, accords, ingredients, alcoholPricePerG, lowStockFloorG, batchOf, removedIds, orderedIds, list]);

  const batches = batchNames(Object.fromEntries([...batchOf.keys()].map((id) => [id, list[id]])));
  /** "batch:" is any batch, "batch:January" that one. A batch that is now empty is no longer a filter. */
  const reason = reasonFilter.startsWith("batch:") && reasonFilter !== "batch:" && !batches.includes(reasonFilter.slice(6)) ? "all" : reasonFilter;
  const batchFilter = reason.startsWith("batch:") ? reason.slice(6) : null;
  /** One batch is a shopping list of its own: its totals, order list and export hold nothing else. */
  const needs = useMemo(
    () => (batchFilter === null ? allNeeds : allNeeds.filter((n) => { const b = batchOf.get(n.ingredient.id); return batchFilter ? b === batchFilter : !!b; })),
    [allNeeds, batchFilter, batchOf],
  );

  const bySupplier = useMemo(() => {
    const groups = new Map<
      string,
      { supplier: string; lines: (Need & { packs: number; buyG: number; cost: number })[] }
    >();
    for (const n of needs) {
      if (skippedIds.has(n.ingredient.id)) continue;
      const offer = offerFor(n.ingredient, selectedSuppliers);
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
  const outCount = unskippedNeeds.filter((n) => n.ingredient.owned && n.ingredient.stockG <= 0).length;
  const orderedCount = unskippedNeeds.filter((n) => orderedIds.has(n.ingredient.id)).length;
  const skippedCount = needs.filter((n) => skippedIds.has(n.ingredient.id)).length;

  // Filtered + sorted needs for the materials list
  const allReasons = useMemo(() => {
    const r = new Set<string>();
    for (const n of allNeeds) {
      const own = `Batch: ${batchOf.get(n.ingredient.id)}`; // listed by itself, under Batch
      for (const reason of n.reasons) if (reason !== own) r.add(reason);
    }
    return Array.from(r).sort();
  }, [allNeeds, batchOf]);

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
    if (reason !== "all" && batchFilter === null) {
      list = list.filter((n) => n.reasons.includes(reason));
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
      } else if (sortField === "cas") {
        return compareCas(a.ingredient.cas, b.ingredient.cas, sortDir === "desc");
      } else if (sortField === "status") {
        const urgency = ({ ingredient: { id, owned, stockG } }: Need) =>
          toneUrgency(shoppingTone({ owned, stockG, skipped: skippedIds.has(id), ordered: orderedIds.has(id) }));
        cmp = urgency(a) - urgency(b);
        // Within one status, A to Z whichever way the statuses run.
        if (cmp === 0) return a.ingredient.name.localeCompare(b.ingredient.name);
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
      } else if (sortField === "cost") {
        const getCost = (n: Need) => {
          const exp = selectedSuppliers[n.ingredient.id];
          const offer = exp ? n.ingredient.suppliers.find((o) => o.name === exp) : preferredOffer(n.ingredient);
          return calculateMaterialPurchase(n.shortfall, offer, n.ingredient.pricePerG).cost;
        };
        return compareCost(getCost(a), getCost(b), sortDir === "desc");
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
  }, [needs, supplierFilter, materialSearch, reason, batchFilter, familyFilter, sortField, sortDir, selectedSuppliers, skippedIds, orderedIds, focusId]);

  const { size: PAGE_SIZE, grid: cardGrid } = usePageSize("shopping", tableRowsPerPage, cards);
  const totalPages = Math.ceil(filteredNeeds.length / PAGE_SIZE);
  /** Fuller pages can mean fewer of them, so never stay past the last one. */
  const page = Math.min(wantedPage, Math.max(1, totalPages));
  const paginatedNeeds = filteredNeeds.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const picked = selecting ? paginatedNeeds.filter((n) => selected.has(n.ingredient.id)) : [];
  const allShown = paginatedNeeds.length > 0 && picked.length === paginatedNeeds.length;

  // Ctrl/Shift multi-select, the same as Materials: Ctrl toggles one, Shift takes
  // the range from the last pick, in the order shown.
  const lastPicked = useRef<string | null>(null);
  const pickRow = (id: string, shift = false) => {
    const last = lastPicked.current && selected.has(lastPicked.current) ? lastPicked.current : null;
    setSelected(clickRow(filteredNeeds.map((n) => n.ingredient.id), selected, id, last, shift));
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
      setSortDir(field === "name" || field === "cas" ? "asc" : "desc");
    }
  };

  const endSelecting = () => {
    setSelected(new Set());
    setSelecting(false);
    setDeleteModalOpen(false);
  };

  const handleBulkMarkOrdered = () => {
    // One already on order keeps the day and amount it was ordered with.
    const fresh = needs.filter((n) => selected.has(n.ingredient.id) && !orderedIds.has(n.ingredient.id));
    if (fresh.length > 0)
      act(`Marked ${fresh.length} material${fresh.length === 1 ? "" : "s"} as Ordered`, Object.fromEntries(fresh.map((n) => [n.ingredient.id, orderOf(n)])));
    endSelecting();
  };

  const [namingBatch, setNamingBatch] = useState(false);
  const chosenInBatch = [...selected].filter((id) => batchOf.has(id));
  const handleAddToBatch = (typed: string) => {
    const { name, changes } = toBatch(list, [...selected], typed);
    const count = Object.keys(changes).length;
    act(`Added ${count} material${count === 1 ? "" : "s"} to ${name}`, changes);
    setNamingBatch(false);
    endSelecting();
  };
  const handleLeaveBatch = () => {
    act(`Took ${chosenInBatch.length} material${chosenInBatch.length === 1 ? "" : "s"} out of the batch`, each(chosenInBatch, { batch: null }));
    endSelecting();
  };

  const handleBulkReceive = () => {
    const chosen = filteredNeeds.filter((n) => selected.has(n.ingredient.id));
    if (chosen.length > 0) openReceive(chosen);
  };

  const handleConfirmBulkSkip = () => {
    act(`Skipped ${selected.size} materials`, each([...selected], { skipped: true }), `Skipped ${selected.size} materials from order`);
    endSelecting();
  };

  /** Takes the selected rows off the list; a picked material also leaves the plan. */
  const handleConfirmBulkDelete = () => {
    act(
      `Deleted ${selected.size} materials`,
      Object.fromEntries([...selected].map((id) => [id, { removed: true, batch: null, ...(plan[id]?.type === "material" ? NOT_PLANNED : {}) }])),
      `Deleted ${selected.size} material${selected.size === 1 ? "" : "s"} from the list`,
    );
    endSelecting();
  };

  // Batch plan helpers
  const plannedIds = new Set(Object.keys(plan));
  const formulaOptions = live(formulas).filter(
    (f) =>
      !plannedIds.has(f.id) &&
      (!batchSearch || f.name.toLowerCase().includes(batchSearch.toLowerCase()))
  );
  const accordOptions = live(accords).filter(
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


  /** What a card and a table row both show of each material: its figures, state, supplier and buttons. */
  const lines = paginatedNeeds.map((n) => {
    const m = n.ingredient;
    const isSkipped = skippedIds.has(m.id);
    const isOrdered = orderedIds.has(m.id);
    const explicit = selectedSuppliers[m.id];
    const offer = explicit
      ? m.suppliers.find((o) => o.name === explicit)
      : (m.suppliers.find((o) => o.preferred) ?? m.suppliers[0]);
    const { buyG, packs, cost } = calculateMaterialPurchase(n.shortfall, offer, m.pricePerG);
    const line = list[m.id];
    const due = isOrdered ? dueOn(line, m.suppliers) : null;
    const order = isOrdered && !isSkipped
      ? [line.orderedG && grams(line.orderedG), line.orderedFrom && `from ${line.orderedFrom}`, line.orderedOn && `on ${day(line.orderedOn)}`].filter(Boolean).join(" ")
      : "";
    // One colour signal per line, on its chip: see lib/tone.
    const colour = TONE_COLOUR[shoppingTone({ owned: m.owned, stockG: m.stockG, skipped: isSkipped, ordered: isOrdered })];
    const state: Status = isSkipped ? "Skipped" : isOrdered ? "Ordered" : !m.owned ? "Wishlist" : m.stockG <= 0 ? "Out of stock" : "Low";
    return {
      n, m, isSkipped, isOrdered, buyG, packs, cost,
      perGram: cost > 0 ? `${money(cost / buyG)}/g` : null,
      addPrice: cost <= 0 && canOpen && can("materials", "edit") ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setEditingMaterial(m); }}
          className="tap relative m-btn rounded-full text-dim hover:text-bright"
          aria-label={`Add a price for ${m.name}`}
        >
          + Add price
        </button>
      ) : null,
      chip: !cards ? <StatusIcon status={state} label={state} /> : (
        <span className="num inline-flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-ink-700 bg-ink-850 px-2.5 text-[11.5px] text-bright">
          <i className="h-1.5 w-1.5 rounded-full" style={{ background: colour }} />
          {state}
        </span>
      ),
      order: order && (
        <div className={`mt-1 text-[11.5px] leading-[1.35] text-mute ${cards ? "" : "w-[124px] whitespace-normal"}`}>
          {order}
          {due && <div className="text-dim">Expected {day(due)}</div>}
        </div>
      ),
      supplier: m.suppliers.length === 0 && !can("materials", "edit") ? (
        <span className="text-[12px] text-mute">No supplier</span>
      ) : m.suppliers.length === 0 ? (
        <button
          type="button"
          onClick={() => setEditingMaterial(m)}
          className="tap relative m-btn rounded-full text-dim hover:text-bright"
        >
          + Add supplier
        </button>
      ) : (
        <select
          className="!h-[34px] !w-auto max-w-[150px]"
          value={explicit ?? (offer?.name ?? "")}
          onChange={(e) => handleSupplierChange(m.id, m.name, e.target.value)}
          aria-label={`Supplier for ${m.name}`}
        >
          {m.suppliers.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
      ),
      buttons: isSkipped ? (
        <button
          type="button"
          onClick={() => handleToggleSkip(m.id, m.name)}
          className="tap relative m-btn m-bevel-raised m-btn-sec rounded-full font-medium text-bright"
          aria-label={`Restore ${m.name}`}
        >
          Restore
        </button>
      ) : (
        <>
          {canReceive && (
            <button
              type="button"
              onClick={() => handleToggleOrdered(n)}
              className={`tap relative m-btn inline-flex w-[34px] shrink-0 items-center justify-center rounded-full !px-0 ${isOrdered ? "!border !border-jade bg-ink-850 text-jade" : "m-bevel-raised m-btn-sec text-bright"}`}
              title={isOrdered ? "Unmark ordered" : "Mark ordered"}
              aria-label={`Ordered: ${m.name}`}
              aria-pressed={isOrdered}
            >
              <Icon name="ordered" />
            </button>
          )}
          {canReceive && (
            <button
              type="button"
              onClick={() => openReceive([n])}
              className="tap relative m-btn inline-flex w-[34px] shrink-0 items-center justify-center rounded-full !px-0 m-bevel-raised m-btn-sec text-bright"
              title="Received: enter what arrived"
              aria-label={`Received ${m.name}: enter what arrived`}
            >
              <Icon name="import" />
            </button>
          )}
        </>
      ),
      skip: !isSkipped && (
        <button
          type="button"
          onClick={() => handleToggleSkip(m.id, m.name)}
          className="tap relative m-btn ml-auto rounded-full !px-1.5 text-mute hover:text-bright"
          title="Leave this material out until you restore it"
          aria-label={`Skip ${m.name}`}
        >
          Skip
        </button>
      ),
    };
  });

  return (
    <div className="space-y-[18px]">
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

      {arriving && <ReceiveWindow items={arriving} onReceived={handleReceived} onClose={() => setArriving(null)} />}
      {namingBatch && (
        <BatchWindow
          count={selected.size - chosenInBatch.length}
          names={batches}
          start={batchFilter ?? ""}
          already={chosenInBatch.map((id) => `${ingredients.find((i) => i.id === id)?.name} (${batchOf.get(id)})`)}
          onAdd={handleAddToBatch}
          onClose={() => setNamingBatch(false)}
        />
      )}
      {importing && <ShoppingImport library={live(ingredients)} onAdd={handleImport} onClose={() => setImporting(false)} />}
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
        meta={`${filteredNeeds.length} shown of ${needs.length}${skippedCount ? ` · ${skippedCount} skipped` : ""}`}
        actions={
          <>
          <ExportMenu
            onImport={() => setImporting(true)}
            importDocs={canScan}
            onPreview={() => setShowOrderModal(true)}
            rows={selected.size > 0 ? orderRows.filter((l) => selected.has(l.ingredient.id)) : orderRows}
            columns={orderColumns}
            title={selected.size > 0 ? "Purchase order (selection)" : "Purchase order"}
            label={selected.size > 0 ? `Export ${selected.size} selected` : "Export"}
          />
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
          </>
        }
      />

      {saveFailed && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-[13px] text-danger">
          Your last changes to this list are not saved.
          <Button type="button" onClick={retry}>Try again</Button>
        </p>
      )}
      {!canReceive && <p className="text-[12px] text-mute">You can view Shopping only, so changes you make to this list are not saved.</p>}

      {/* ── Stats ── */}
      <div className="m-kpis">
        <Stat label="Items to buy" value={unskippedNeeds.length} sub={withoutSupplier ? `${withoutSupplier} without a supplier` : "all have a supplier"} />
        <Stat label="Out of stock" value={outCount} tone={outCount ? "danger" : "default"} sub="of the items to buy" />
        <Stat label="Est. cost" value={costMoney(total, unpriced)} sub={unpriced ? `${unpriced} unpriced, left out` : "at recorded prices"} />
        <Stat label="Ordered" value={orderedCount} sub="awaiting delivery" />
      </div>

      {/* ── Batch plan panel ── */}
      <section className="ov-card m-section" aria-labelledby="batch-plan">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="batch-plan" className="text-[18px] font-medium tracking-[-0.01em] text-bright">
            Batch plan <span className="num ml-1 text-[12px] font-normal text-mute">{plannedItems.length || "nothing planned"}</span>
          </h2>
          <div className="flex items-center gap-2">
            {/* Add to plan button */}
            <Button type="button" onClick={() => setBatchPickerOpen(true)} className="flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M6 2v8M2 6h8" />
              </svg>
              Add {listed("or")}
            </Button>
          </div>
        </div>

        {/* Selected pills */}
        {(plannedItems.length > 0 || source === "plan") && <div>
          {plannedItems.length > 0 && (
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
                  <NumberInput
                    min="0"
                    step="10"
                    value={plan[item.id]?.mass ?? ""}
                    onChange={(e) =>
                      change({ [item.id]: { planType: item.type, planG: Math.max(0, Number(e.target.value) || 0) } })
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
        </div>}
      </section>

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
                placeholder={`Search ${listed("and", "s")}…`}
                aria-label={`Search ${listed("and", "s")}`}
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
                          change({ [f.id]: { planG: 100, planType: "formula" } });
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
                          change({ [a.id]: { planG: 100, planType: "accord" } });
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
                          change({ [i.id]: { planG: pack || 100, planType: "material", removed: false } });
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
      <section className="ov-card m-section min-w-0" aria-label="Materials to buy">
        <div ref={sliding} className="m-seg max-w-full self-start overflow-x-auto" role="group" aria-label="What to list besides the plan">
          {([["restock", "Restock", restockCount], ["wishlist", "Wishlist", wishlistCount], ["both", "All", restockCount + wishlistCount], ["batch", "Batch", batchOf.size], ["plan", "Plan only", null]] as const).map(([k, label, count]) => (
            <button
              key={k}
              type="button"
              aria-pressed={source === k}
              onClick={() => {
                setSource(k);
                setReasonFilter("all"); // the reasons offered change with the list
                setPage(1);
              }}
              className={source === k ? "m-bevel-raised font-medium !text-bright" : ""}
            >
              {label}{count !== null && <span className="num ml-1.5 text-[11px] text-mute">{count}</span>}
            </button>
          ))}
        </div>
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[170px] flex-1">
            <SearchInput
              showIcon={false}
              value={materialSearch}
              onChange={(e) => {
                setMaterialSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setMaterialSearch("");
                setPage(1);
              }}
              placeholder="Filter material…"
            />
          </ToolField>
          <ToolField label="Supplier">
            <select value={supplierFilter} onChange={(e) => { setSupplierFilter(e.target.value); setPage(1); }}>
              <option value="all">All</option>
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
          </ToolField>
          <ToolField label="Reason">
            <select value={reason} onChange={(e) => { setReasonFilter(e.target.value); setPage(1); }}>
              <option value="all">All</option>
              {allReasons.map((r) => <option key={r} value={r}>{r}</option>)}
              <optgroup label="Batch">
                <option value="batch:">Any batch ({batchOf.size})</option>
                {batches.map((b) => <option key={b} value={`batch:${b}`}>{b} ({[...batchOf.values()].filter((x) => x === b).length})</option>)}
              </optgroup>
            </select>
          </ToolField>
          <ToolField label="Family">
            <select value={familyFilter} onChange={(e) => { setFamilyFilter(e.target.value); setPage(1); }}>
              <option value="all">All</option>
              {allFamilies.map((f) => <option key={f} value={f}>{labelize(f)}</option>)}
            </select>
          </ToolField>
          {/* The list sorts and selects by its headings; cards have none. */}
          {cards && (
            <>
              <SortField
                options={{ shortfall: "Shortfall", name: "Name", cas: "CAS #", status: "Status", order: "Order", cost: "Cost", supplier: "Supplier" }}
                sort={sortField}
                desc={sortDir === "desc"}
                onSort={handleSort}
                onFlip={() => setSortDir(sortDir === "desc" ? "asc" : "desc")}
              />
              <button
                type="button"
                onClick={() => {
                  if (selecting) setSelected(new Set());
                  setSelecting(!selecting);
                }}
                disabled={filteredNeeds.length === 0}
                aria-pressed={selecting}
                className="tap m-reset relative disabled:opacity-50"
              >
                {selecting ? "Done" : "Select"}
              </button>
            </>
          )}
          <div className="m-view">
            <ViewSwitch view={view} onChange={setView} compact={compact} onCompact={setCompactRows} />
          </div>
        </div>

        {((cards && selecting) || removedIds.size > 0) && (
          <div className="flex items-center justify-between gap-3 text-[12px] text-dim">
            {cards && selecting ? (
              <span className="flex items-center gap-2">
                <SelectionCheck
                  checked={allShown}
                  indeterminate={picked.length > 0 && !allShown}
                  onChange={toggleAllShown}
                  ariaLabel={allShown ? "Clear selection" : "Select every material shown"}
                />
                {picked.length} selected
              </span>
            ) : <span />}
            {removedIds.size > 0 && (
              <button type="button" onClick={() => change(each([...removedIds], { removed: false }))} className="text-mute underline hover:text-bright">
                {removedIds.size} deleted · Restore
              </button>
            )}
          </div>
        )}

        <PinBar title="Shopping" search={materialSearch} onSearch={(v) => { setMaterialSearch(v); setPage(1); }} placeholder="Filter material…">
        {filteredNeeds.length === 0 ? (
          <Empty>
            {source === "batch" && batchOf.size === 0
              ? "No batches yet. Select materials in another list, then press Add to batch."
              : allNeeds.length === 0
              ? "Nothing to order. Add items to the batch plan above."
              : "No materials match the current filter."}
          </Empty>
        ) : cards ? (
          <ul ref={cardGrid} data-arriving="" className="m-cards">
            {lines.map(({ n, m, isSkipped, isOrdered, buyG, packs, cost, perGram, addPrice, chip, order, supplier, buttons, skip }, index) => (
                <li
                  key={m.id}
                  id={m.id === focusId ? "shopping-focus" : undefined}
                  onClick={(e) => selectClick(m.id, e)}
                  className={`m-lot !gap-1.5 ${isOrdered || isSkipped ? "is-waiting m-hatch" : "m-bevel-raised"} ${
                    m.id === focusId ? "outline outline-2 -outline-offset-2 outline-jade" : ""
                  } ${selecting ? "cursor-pointer select-none" : ""} ${isSkipped ? "opacity-50" : ""}`}
                >
                  <div className="flex gap-3.5">
                    <PhotoTile card id={m.id} version={photos[m.id]} family={m.family} />
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                      <div className="flex w-full items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (selectClick(m.id, e)) return;
                            setEditingMaterial(m);
                          }}
                          disabled={!selecting && !canOpen}
                          className={`min-w-0 [overflow-wrap:anywhere] text-left text-[15px] font-medium leading-snug ${isSkipped ? "text-mute line-through" : `text-bright ${canOpen ? "hover:text-jade" : ""}`}`}
                        >
                          {m.name}
                        </button>
                        {selecting && (
                          <span onClickCapture={pickBox(m.id)}>
                            <SelectionCheck
                              checked={selected.has(m.id)}
                              delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                              onChange={() => pickRow(m.id)}
                              ariaLabel={`Select ${m.name}`}
                            />
                          </span>
                        )}
                      </div>
                      {chip}
                      {order}
                      <p className="text-[13px] text-dim">
                        {m.cas && `CAS ${m.cas} · `}{m.owned ? `On hand ${grams(m.stockG)}` : "Not owned yet"} · Short {grams(n.shortfall)} · Buy <span className="text-bright">{grams(buyG)}</span>
                        {packs > 0 && ` (${packs} ${packs === 1 ? "pack" : "packs"})`}{cost > 0 ? ` · ${money(cost)} (${perGram})` : " · unpriced"} · {n.reasons.join(", ")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-2" onClick={(e) => e.stopPropagation()}>
                    {buttons}
                    {!isSkipped && supplier}
                    {!isSkipped && addPrice}
                    {skip}
                  </div>
                </li>
            ))}
          </ul>
        ) : (
          <>
          <ul aria-label="What the status icons mean" className="mb-2 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-dim">
            {(Object.keys(STATUS) as Status[]).map((s) => (
              <li key={s} className="flex items-center gap-2"><StatusIcon status={s} />{s}</li>
            ))}
          </ul>
          <TableWrap columns="shopping" fit tableClassName="!min-w-[960px]">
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
                <SortTh k="name" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} leftAccessory={
                  <button
                    type="button"
                    onClick={() => {
                      setSelecting((v) => !v);
                      setSelected(new Set());
                    }}
                    title={selecting ? "Done selecting" : "Select rows"}
                    aria-label={selecting ? "Done selecting" : "Select rows"}
                    className={`tap flex h-5 w-5 items-center justify-center rounded transition-colors ${
                      selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                    }`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 11 12 14 22 4"></polyline>
                      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                    </svg>
                  </button>
                }>
                  Material
                </SortTh>
                <SortTh k="cas" sort={sortField} desc={sortDir === "desc"} onSort={handleSort}>CAS #</SortTh>
                <SortTh k="status" sort={sortField} desc={sortDir === "desc"} onSort={handleSort}>Status</SortTh>
                <SortTh k="shortfall" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} align="right">Short</SortTh>
                <SortTh k="order" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} align="right">Buy</SortTh>
                <SortTh k="cost" sort={sortField} desc={sortDir === "desc"} onSort={handleSort} align="right">Cost</SortTh>
                <SortTh k="supplier" className="!pl-4" sort={sortField} desc={sortDir === "desc"} onSort={handleSort}>Supplier</SortTh>
                <Th align="right"><span className="sr-only">Order</span></Th>
              </tr>
            </thead>
            <tbody>
              {lines.map(({ n, m, isSkipped, buyG, packs, cost, perGram, addPrice, chip, order, supplier, buttons, skip }, index) => (
                  <Tr
                    key={m.id}
                    id={m.id === focusId ? "shopping-focus" : undefined}
                    title={selecting || !canOpen ? undefined : `Open ${m.name}`}
                    onClick={(e) => { if (selectClick(m.id, e)) return; if (canOpen) setEditingMaterial(m); }}
                    className={`${m.id === focusId ? "outline outline-2 -outline-offset-2 outline-jade" : ""} ${selecting ? "select-none" : ""} ${isSkipped ? "opacity-50" : ""}`}
                  >
                    {selecting && (
                      <Td align="center" onClick={(e) => e.stopPropagation()} className="w-8 shrink-0">
                        <span onClickCapture={pickBox(m.id)}>
                          <SelectionCheck
                            checked={selected.has(m.id)}
                            delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                            onChange={() => pickRow(m.id)}
                            ariaLabel={`Select ${m.name}`}
                          />
                        </span>
                      </Td>
                    )}
                    <Td className="max-w-[216px]">
                      <div className="flex items-center gap-3">
                        <PhotoTile id={m.id} version={photos[m.id]} family={m.family} />
                        <div className="min-w-0">
                          <div className={`truncate text-[14.5px] font-medium leading-[1.3] ${isSkipped ? "text-mute line-through" : "text-bright"}`} title={m.name}>{m.name}</div>
                          <div className="num truncate text-[11.5px] leading-[1.3] text-mute">{m.owned ? `On hand ${grams(m.stockG)}` : "Not owned yet"}</div>
                          {!compact && <div className="truncate text-[11.5px] text-mute" title={n.reasons.join(", ")}>{n.reasons.join(", ")}</div>}
                        </div>
                      </div>
                    </Td>
                    <Td mono className="max-w-[130px] truncate text-[12.5px]">{m.cas ? <span title={m.cas}>{m.cas}</span> : <span className="text-mute">—</span>}</Td>
                    <Td>{chip}{!compact && order}</Td>
                    <Td align="right" mono className="text-[12.5px]">{grams(n.shortfall)}</Td>
                    <Td align="right" mono className="text-[12.5px] text-bright">
                      {grams(buyG)}
                      {!compact && packs > 0 && <div className="text-[11px] text-mute">{packs} {packs === 1 ? "pack" : "packs"}</div>}
                    </Td>
                    <Td align="right" mono className="text-[12.5px]">
                      {cost > 0 ? money(cost) : (!isSkipped && addPrice) || <span className="text-mute">unpriced</span>}
                      {!compact && perGram && <div className="text-[11px] text-mute">{perGram}</div>}
                    </Td>
                    <Td className="!pl-4" onClick={(e) => e.stopPropagation()}>{supplier}</Td>
                    <Td align="right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2.5">{buttons}{skip}</div>
                    </Td>
                  </Tr>
              ))}
            </tbody>
          </TableWrap>
          </>
        )}
        </PinBar>

        {/* Table footer total */}
        {needs.length > 0 && (
          <div className="flex items-center justify-between border-t border-ink-700 pt-3">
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
          <div className="flex items-center justify-between border-t border-ink-700 pt-3 text-xs">
            <span className="text-mute">
              Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filteredNeeds.length)} of {filteredNeeds.length}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="default" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Prev
              </Button>
              <span className="px-2 text-bright">
                Page {page} of {totalPages}
              </span>
              <Button variant="default" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* ── Floating Undo Toast ── */}
      {lastToast && (
        <UndoToastBottom
          message={lastToast.message}
          submessage={lastToast.undo ? "Undo puts your order list and stock back" : "It was not undone"}
          secondsLeft={Math.max(0, Math.ceil((lastToast.expiresAt - undoNow) / 1000))}
          onUndo={lastToast.undo && (() => {
            lastToast.undo?.();
            setLastToast(null);
            setHistory((h) => h.slice(0, -1));
          })}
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
      />

      {selecting && selected.size > 0 && (
        <SelectionBar count={selected.size} onClear={() => setSelected(new Set())} onDelete={() => setDeleteModalOpen(true)}>
          {canReceive && <Button onClick={handleBulkMarkOrdered}>Mark Ordered</Button>}
          {canReceive && <Button onClick={handleBulkReceive}>Receive</Button>}
          {canReceive && chosenInBatch.length < selected.size && <Button onClick={() => setNamingBatch(true)}>Add to batch</Button>}
          {canReceive && chosenInBatch.length > 0 && <Button onClick={handleLeaveBatch}>Remove from batch</Button>}
          <Button onClick={handleConfirmBulkSkip}>Skip</Button>
        </SelectionBar>
      )}
    </div>
  );
}
