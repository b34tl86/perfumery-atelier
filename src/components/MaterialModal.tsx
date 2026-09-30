"use client";

import { useEffect, useRef, useState } from "react";
import type { Ingredient, SupplierOffer } from "@/db/schema";
import type { WhereUsed } from "@/db/queries";
import { deleteIngredient, lookupWhereUsed, saveIngredient, receiveOrder, adjustStock } from "@/app/actions";
import { enrichMaterial, type SuggestedMaterial } from "@/app/actions/enrich";
import { Modal } from "./Modal";
import { Tooltip } from "./Tooltip";
import { PyramidBadge, PyramidPicker } from "./PyramidPicker";
import { UsedIn } from "./UsedIn";
import { Button, Info, InfoGrid, NoteTag, Tag, TableWrap, Td, Th, Tr, Unset } from "./ui";
import { FAMILIES, NOTES, TYPES, grams, labelize, n1 } from "@/lib/format";
import { CURRENCIES, amount, auditNote, money, convertToAed } from "@/lib/currency";

/** A labelled field with optional helper text, used for every input here. */
function Field({
  label,
  help,
  span = 1,
  children,
}: {
  label: string;
  help?: string;
  span?: 1 | 2 | 3 | 4;
  children: React.ReactNode;
}) {
  const cls = { 1: "", 2: "col-span-2", 3: "col-span-3", 4: "col-span-4" }[span];
  return (
    <div className={`flex flex-col gap-1 ${cls}`}>
      <div className="flex items-center gap-1.5">
        <label className="mb-0 text-[11px] font-medium text-mute">{label}</label>
        {help && (
          <Tooltip label={help} side="top">
            <span className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-ink-800 text-[9px] font-bold text-mute transition-colors hover:bg-ink-700 hover:text-bright">
              ?
            </span>
          </Tooltip>
        )}
      </div>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink-700 px-3 py-1.5 first:border-t-0">
      <h3 className="mb-1.5 text-[9px] font-medium text-mute">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** A value, or a dash when there is nothing recorded. */
function V({ children }: { children: React.ReactNode }) {
  return children === null || children === undefined || children === "" ? <Unset /> : <>{children}</>;
}

/**
 * The material as information: labels and values, no controls. Everything a
 * perfumer needs to read before deciding whether to change anything.
 */
function MaterialView({
  i,
  library,
  used,
  usedLoading,
  onEdit,
  onEnrich,
  rates,
}: {
  i: Ingredient;
  library: Ingredient[];
  used: WhereUsed | null;
  usedLoading: boolean;
  onEdit: () => void;
  onEnrich: () => void;
  rates?: Record<string, number>;
}) {
  const preferredRaw = i.suppliers.find((o) => o.preferred) ?? i.suppliers[0];
  const preferred = preferredRaw ? (() => {
    const raw = preferredRaw.sourceAmount ?? preferredRaw.pricePerG;
    const cur = preferredRaw.sourceCurrency || "AED";
    let aed = raw;
    if (rates && cur !== "AED" && rates[cur]) {
      aed = raw * rates[cur];
    }
    return {
      ...preferredRaw,
      pricePerG: (preferredRaw.packSizeG && preferredRaw.packSizeG > 0)
        ? (aed / preferredRaw.packSizeG)
        : aed
    };
  })() : undefined;

  const costPerG = preferred?.pricePerG ?? i.pricePerG;
  const [receivingDelivery, setReceivingDelivery] = useState(false);
  const [deliveryG, setDeliveryG] = useState(
    preferred?.packSizeG && preferred.packSizeG > 0
      ? preferred.packSizeG
      : Math.max(10, i.reorderG > i.stockG ? i.reorderG - i.stockG : 25)
  );
  const [submittingDelivery, setSubmittingDelivery] = useState(false);
  const [stockDelta, setStockDelta] = useState(0);
  const [deliveryFeedback, setDeliveryFeedback] = useState<string | null>(null);

  const effectiveStock = i.stockG + stockDelta;
  const effectiveOwned = i.owned || stockDelta > 0;
  const effectiveLowStock = effectiveOwned && effectiveStock <= i.reorderG;
  const isExpired = i.expiryDate ? new Date(i.expiryDate) < new Date() : false;
  const isMissingSafety = !i.cas || i.ifraLimit == null;
  const formulaCount = (used?.formulas?.length ?? 0) + (used?.accords?.length ?? 0);
  const audit = auditNote(i.priceOriginal, i.priceCurrency);

  return (
    <div className="flex flex-col gap-3 p-3.5 sm:p-4">
      {/* ----------------- 4 BIGGEST NUMBERS: TELEMETRY BELT ----------------- */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {/* KPI 1: STOCK ON HAND */}
        <div className={`flex flex-col justify-between rounded border p-2.5 transition-colors ${
          !effectiveOwned
            ? "border-amber-500/30 bg-amber-500/5"
            : effectiveLowStock
              ? "border-warn/40 bg-warn/10"
              : "border-ink-700 bg-ink-900/60"
        }`}>
          <div className="flex items-center justify-between text-[10px] font-medium text-mute">
            <span>Stock on hand</span>
            <span className={`h-1.5 w-1.5 rounded-full ${
              !effectiveOwned ? "bg-amber-400" : effectiveLowStock ? "bg-warn animate-pulse" : "bg-jade"
            }`} />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`num text-xl font-semibold tracking-tight ${
              !effectiveOwned ? "text-amber-300" : effectiveLowStock ? "text-warn" : "text-bright"
            }`}>
              {effectiveOwned ? grams(effectiveStock) : "Wishlist"}
            </span>
          </div>
          <span className="text-[10px] text-mute">
            {effectiveOwned ? `Reorder threshold: ${grams(i.reorderG)}` : "Zero lab stock recorded"}
          </span>
        </div>

        {/* KPI 2: COST BASIS */}
        <div className="flex flex-col justify-between rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <div className="flex items-center justify-between text-[10px] font-medium text-mute">
            <span>Unit cost (AED)</span>
            <span className="text-[9px] text-dim">{preferred?.name ? preferred.name.slice(0, 12) : "Basis"}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="num text-xl font-semibold tracking-tight text-bright">
              {money(costPerG, { decimals: 2 })}
            </span>
            <span className="text-[10px] text-mute">/ g</span>
          </div>
          <span className="text-[10px] text-mute truncate" title={preferred?.name || "Direct recorded price"}>
            {preferred?.packSizeG ? `${preferred.packSizeG}g pack size` : "Standard pack"}
          </span>
        </div>

        {/* KPI 3: WORKING DILUTION */}
        <div className="flex flex-col justify-between rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <div className="flex items-center justify-between text-[10px] font-medium text-mute">
            <span>Working solution</span>
            <span className="text-[9px] text-dim">{i.solvent || "Neat"}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="num text-xl font-semibold tracking-tight text-bright">
              {n1(i.dilution)}
            </span>
            <span className="text-[10px] text-mute">%</span>
          </div>
          <span className="text-[10px] text-mute">
            {i.dilutions.length > 0 ? `${i.dilutions.length} standing strengths` : "Standing bench dilution"}
          </span>
        </div>

        {/* KPI 4: PRODUCTION DEPENDENCE */}
        <div className="flex flex-col justify-between rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <div className="flex items-center justify-between text-[10px] font-medium text-mute">
            <span>Formulation active</span>
            <span className="text-[9px] text-jade font-mono">{usedLoading ? "…" : formulaCount}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="num text-xl font-semibold tracking-tight text-bright">
              {usedLoading ? "…" : formulaCount}
            </span>
            <span className="text-[10px] text-mute">recipes</span>
          </div>
          <span className="text-[10px] text-mute">
            {used?.formulas?.length ?? 0} formulas · {used?.accords?.length ?? 0} accords
          </span>
        </div>
      </div>

      {/* Delivery intake feedback notification */}
      {deliveryFeedback && (
        <div className="rounded border border-jade/40 bg-jade/10 px-3 py-2 text-[11px] font-medium text-jade flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-jade" />
            <span>{deliveryFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeliveryFeedback(null)}
            className="text-jade hover:text-bright ml-2 text-sm leading-none"
          >
            ×
          </button>
        </div>
      )}

      {/* ----------------- WHAT NEEDS ATTENTION? (DYNAMIC ALERT STRIP) ----------------- */}
      {(!effectiveOwned || effectiveLowStock || isExpired || isMissingSafety) ? (
        <div className="flex flex-col gap-2 rounded border border-warn/30 bg-warn/5 px-3 py-2 text-[11px]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warn/20 text-[10px] font-bold text-warn">
                !
              </span>
              <div>
                <span className="font-medium text-bright">
                  {!effectiveOwned
                    ? "Wishlist item not in laboratory inventory."
                    : effectiveLowStock
                      ? `Stock below reorder threshold (${grams(effectiveStock)} remaining).`
                      : isExpired
                        ? `Batch expired on ${i.expiryDate}. Requires bench odour re-evaluation.`
                        : "Regulatory & CAS profile incomplete."}
                </span>
                <p className="text-[10px] text-mute mt-0.5">
                  {!effectiveOwned
                    ? "Assign a supplier quote or intake a delivery to enable formulation batch costing."
                    : effectiveLowStock
                      ? `Active in ${formulaCount} formulation(s). Place an order before compounding.`
                      : isExpired
                        ? "Check organ for oxidation, colour shift, or precipitation before dosing."
                        : "CAS registry or IFRA ceiling not recorded. Run auto-enrichment to verify."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
              {isMissingSafety && (
                <Button type="button" variant="default" className="!py-1 !text-[11px]" onClick={onEnrich}>
                  Auto-enrich
                </Button>
              )}
              {(!effectiveOwned || effectiveLowStock) && (
                <Button
                  type="button"
                  variant="primary"
                  className="!py-1 !text-[11px]"
                  onClick={() => setReceivingDelivery((v) => !v)}
                >
                  {receivingDelivery ? "Cancel" : "Receive delivery"}
                </Button>
              )}
              <Button
                type="button"
                variant={(!effectiveOwned || effectiveLowStock) ? "default" : "primary"}
                className="!py-1 !text-[11px]"
                onClick={onEdit}
              >
                Edit details
              </Button>
            </div>
          </div>

          {/* Inline delivery intake drawer */}
          {receivingDelivery && (
            <div className="pt-2 border-t border-warn/20 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-bright">Grams received:</span>
              <input
                type="number"
                min="0.1"
                step="any"
                value={deliveryG}
                onChange={(e) => setDeliveryG(Number(e.target.value))}
                className="w-20 rounded border border-ink-600 bg-ink-950 px-2 py-0.5 text-right font-mono text-[11px] text-bright focus:border-jade outline-none"
                aria-label="Delivery grams received"
              />
              <span className="text-[10px] text-mute">g</span>
              <Button
                type="button"
                variant="primary"
                className="!py-1 !text-[11px]"
                disabled={submittingDelivery || deliveryG <= 0}
                onClick={async () => {
                  setSubmittingDelivery(true);
                  try {
                    const res = await receiveOrder(i.id, deliveryG);
                    if (res.ok) {
                      setStockDelta((prev) => prev + deliveryG);
                      setDeliveryFeedback(`Received ${grams(deliveryG)}! Laboratory stock updated to ${grams(res.newStock ?? (effectiveStock + deliveryG))}.`);
                      setReceivingDelivery(false);
                      setTimeout(() => setDeliveryFeedback(null), 5000);
                    }
                  } finally {
                    setSubmittingDelivery(false);
                  }
                }}
              >
                {submittingDelivery ? "Crediting stock…" : "Confirm Received"}
              </Button>
              <button
                type="button"
                onClick={() => setReceivingDelivery(false)}
                className="text-[10px] text-mute hover:text-bright ml-1"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between rounded border border-ink-800 bg-ink-900/30 px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-jade" />
            <span className="text-dim">
              Stock nominal & verified · Location: <strong className="text-bright font-medium">{i.organLocation || "Organ Bench"}</strong>
            </span>
          </div>
          {i.lastUsedAt && (
            <span className="text-[10px] text-mute">
              Last dosed: <span className="font-mono text-dim">{new Date(i.lastUsedAt).toISOString().slice(0, 10)}</span>
            </span>
          )}
        </div>
      )}

      {/* ----------------- SPLIT DECISION DECKS ----------------- */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* DECK 1: OLFACTIVE & FORMULATION PROFILE */}
        <div className="rounded border border-ink-700 bg-ink-900/40 p-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-ink-800 pb-2 mb-2.5">
              <h4 className="text-[11px] font-semibold text-bright">Olfactive & Formulation Profile</h4>
              <NoteTag note={i.note} />
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-mute">Odour family</span>
                <span className="font-medium text-bright">{labelize(i.family)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Category</span>
                <span className="text-dim">{labelize(i.type)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Impact strength</span>
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="text-bright">{i.impact}</span>
                  <span className="text-[10px] text-mute">/ 10</span>
                  <div className="h-1.5 w-12 rounded-full bg-ink-800 overflow-hidden ml-1">
                    <div className="h-full bg-jade" style={{ width: `${Math.min(100, (i.impact / 10) * 100)}%` }} />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Tenacity on blotter</span>
                <span className="font-mono text-dim">{n1(i.tenacity)} h</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">IFRA limit</span>
                <span className={`font-mono ${i.ifraLimit == null ? "text-mute" : "text-warn"}`}>
                  {i.ifraLimit == null ? "Unrestricted" : `${n1(i.ifraLimit)} %`}
                </span>
              </div>
            </div>

            {/* Odour descriptors */}
            <div className="mt-3 pt-2.5 border-t border-ink-800">
              <span className="text-[10px] font-medium text-mute block mb-1.5">Odour descriptors:</span>
              {i.descriptors.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {i.descriptors.map((d) => (
                    <Tag key={d}>{d}</Tag>
                  ))}
                </div>
              ) : (
                <span className="text-[10px] text-mute italic">No odour tags recorded</span>
              )}
            </div>
          </div>

          {i.description && (
            <p className="mt-3 pt-2 border-t border-ink-800 text-[11px] text-dim leading-relaxed italic">
              “{i.description}”
            </p>
          )}
        </div>

        {/* DECK 2: PROCUREMENT & LAB TRACE */}
        <div className="rounded border border-ink-700 bg-ink-900/40 p-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-ink-800 pb-2 mb-2.5">
              <h4 className="text-[11px] font-semibold text-bright">Procurement & Traceability</h4>
              <span className="font-mono text-[10px] text-dim">CAS: {i.cas || "Unassigned"}</span>
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-mute">Preferred vendor</span>
                <span className="font-medium text-bright truncate max-w-[160px]" title={preferred?.name || i.supplier || "—"}>
                  {preferred?.name || i.supplier || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Lead time</span>
                <span className="font-mono text-dim">{preferred?.leadTimeDays ? `${preferred.leadTimeDays} days` : "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Current lot number</span>
                <span className="font-mono text-bright">{i.lotNumber || "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Batch expiration</span>
                <span className={`font-mono ${isExpired ? "text-danger font-semibold" : "text-dim"}`}>
                  {i.expiryDate ? `${i.expiryDate}${isExpired ? " (Expired)" : ""}` : "Not tracked"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-mute">Bench storage</span>
                <span className="text-dim">{i.organLocation || "Lab shelf"}</span>
              </div>
            </div>

            {audit && (
              <div className="mt-2.5 rounded bg-ink-950/60 p-2 text-[10px] text-mute border border-ink-800/80">
                {audit}
              </div>
            )}
          </div>

          <div className="mt-3 pt-2.5 border-t border-ink-800 flex items-center justify-between">
            <span className="text-[10px] text-mute">
              {i.suppliers.length} vendor quote{i.suppliers.length === 1 ? "" : "s"} on file
            </span>
            <button
              type="button"
              onClick={onEdit}
              className="text-[11px] font-medium text-jade hover:underline"
            >
              Compare quotes →
            </button>
          </div>
        </div>
      </div>

      {/* ----------------- WHERE USED FORMULATIONS ----------------- */}
      <div className="rounded border border-ink-700 bg-ink-900/30 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold text-bright">Active Formulations & Accords</span>
          <span className="text-[10px] text-mute">
            {formulaCount === 0 ? "Not yet dosed in library" : `Dosed in ${formulaCount} composition(s)`}
          </span>
        </div>
        <UsedIn used={used} material={i} library={library} loading={usedLoading} />
      </div>
    </div>
  );
}

type Tab = "properties" | "purchasing";

/**
 * A saved material opens as information. Editing is a deliberate act, not the
 * default state of a record you only wanted to look at.
 */
type Mode = "view" | "edit";

/** Neat, and the two dilutions a bench keeps as standing solutions. */
const DILUTIONS = [100, 10, 1];

export function MaterialModal({
  material,
  library,
  open,
  onClose,
  defaultTab = "properties",
  shoppingMode = false,
  rates,
}: {
  material: Ingredient | null;
  library: Ingredient[];
  open: boolean;
  onClose: () => void;
  defaultTab?: "properties" | "purchasing";
  shoppingMode?: boolean;
  rates?: Record<string, number>;
}) {
  const i = material;
  // A new material has nothing to view, so it opens ready to fill in.
  const [mode, setMode] = useState<Mode>(shoppingMode ? "edit" : (material ? "view" : "edit"));
  const [tab, setTab] = useState<Tab>(defaultTab);
  /** Bumped on cancel: remounting the form restores every defaultValue. */
  const [editSession, setEditSession] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  /** True once this material has been edited, so focus knows where to return. */
  const cameFromEdit = useRef(false);
  const [suppliers, setSuppliers] = useState<SupplierOffer[]>(i?.suppliers ?? []);
  const [pyramid, setPyramid] = useState(i?.pyramidIcon ?? i?.note ?? "");
  const [used, setUsed] = useState<WhereUsed | null>(null);
  const [usedLoading, setUsedLoading] = useState(false);

  // Auto-fill state. Suggestions are held apart from the form until accepted.
  const [name, setName] = useState(i?.name ?? "");
  const [suggestion, setSuggestion] = useState<SuggestedMaterial | null>(null);
  const [accepted, setAccepted] = useState<Record<string, string>>({});
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [enrichModel, setEnrichModel] = useState<string | null>(null);
  /** What still doses this material, when a delete was refused. */
  const [blocked, setBlocked] = useState<{ formulas: string[]; accords: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Kept in state so the preset list and the field agree on one figure. */
  const [dilution, setDilution] = useState<number>(i?.dilution ?? 10);
  /** Every strength this material is kept at, dosed straight from a formula. */
  const [dilutions, setDilutions] = useState<number[]>(i?.dilutions ?? []);
  const [newDilution, setNewDilution] = useState("");

  useEffect(() => {
    if (!open || !i) return;
    let live = true;
    // Kicked off in a microtask so the effect body itself sets no state.
    Promise.resolve()
      .then(() => {
        if (live) setUsedLoading(true);
        return lookupWhereUsed(i.id);
      })
      .then((r) => {
        if (live) setUsed(r);
      })
      .finally(() => {
        if (live) setUsedLoading(false);
      });
    return () => {
      live = false;
    };
  }, [open, i]);

  /** Entering edit puts the cursor where typing starts. */
  useEffect(() => {
    if (mode === "edit") nameRef.current?.focus();
    // Leaving edit hands focus back to the control that opened it, rather
    // than dropping it on the body where the keyboard has nowhere to go.
    else if (cameFromEdit.current) editRef.current?.focus();
  }, [mode, editSession]);

  /**
   * Deleting asks the server first. It refuses while anything doses the
   * material, and the refusal says what — so the warning names the formulas
   * that would break rather than a generic "are you sure".
   */
  async function remove(confirmed: boolean) {
    if (!i) return;
    setDeleting(true);
    const fd = new FormData();
    fd.set("id", i.id);
    if (confirmed) fd.set("confirm", "1");
    const res = await deleteIngredient(fd);
    setDeleting(false);
    if (res?.ok) {
      setBlocked(null);
      onClose();
    } else if (res?.blockedBy) {
      setBlocked(res.blockedBy);
    }
  }

  function startEditing() {
    cameFromEdit.current = true;
    setMode("edit");
    setTab("properties");
  }

  /**
   * Cancel throws away everything unsaved. The uncontrolled fields reset by
   * remounting the form; the controlled ones are put back by hand.
   */
  function cancelEditing() {
    if (!i) {
      onClose();
      return;
    }
    setSuppliers(i.suppliers ?? []);
    setPyramid(i.pyramidIcon ?? i.note ?? "");
    setDilution(i.dilution ?? 10);
    setDilutions(i.dilutions ?? []);
    setNewDilution("");
    setName(i.name ?? "");
    setAccepted({});
    setSuggestion(null);
    setEnrichError(null);
    setEditSession((n) => n + 1);
    setMode("view");
  }

  const patch = (idx: number, next: Partial<SupplierOffer>) =>
    setSuppliers((d) => d.map((o, k) => (k === idx ? { ...o, ...next } : o)));
  const prefer = (idx: number) =>
    setSuppliers((d) => d.map((o, k) => ({ ...o, preferred: k === idx })));
  const preferredRaw = suppliers.find((o) => o.preferred) ?? suppliers[0];
  const preferred = preferredRaw ? (() => {
    const raw = preferredRaw.sourceAmount ?? preferredRaw.pricePerG;
    const cur = preferredRaw.sourceCurrency || "AED";
    let aed = raw;
    if (rates && cur !== "AED" && rates[cur]) {
      aed = raw * rates[cur];
    }
    return {
      ...preferredRaw,
      pricePerG: (preferredRaw.packSizeG && preferredRaw.packSizeG > 0)
        ? (aed / preferredRaw.packSizeG)
        : aed
    };
  })() : undefined;

  /** Value shown in a field: an accepted suggestion wins over the stored value. */
  const val = (key: string, stored?: string | number | null) =>
    accepted[key] !== undefined ? accepted[key] : (stored ?? "");

  async function runEnrich() {
    setEnriching(true);
    setEnrichError(null);
    setSuggestion(null);
    const res = await enrichMaterial(name, i?.synonym ?? undefined);
    if (!res.ok) setEnrichError(res.error ?? "Lookup failed.");
    else {
      setSuggestion(res.suggestion ?? null);
      setEnrichModel(res.model ?? null);
    }
    setEnriching(false);
  }

  const SUGGESTABLE: { key: string; label: string; get: (s: SuggestedMaterial) => unknown }[] = [
    { key: "synonym", label: "Synonym", get: (s) => s.synonym },
    { key: "cas", label: "CAS", get: (s) => s.cas },
    { key: "type", label: "Type", get: (s) => s.type },
    { key: "family", label: "Family", get: (s) => s.family },
    { key: "note", label: "Note", get: (s) => s.note },
    { key: "maker", label: "Maker", get: (s) => s.maker },
    { key: "origin", label: "Origin", get: (s) => s.origin },
    { key: "colour", label: "Colour", get: (s) => s.colour },
    { key: "solubility", label: "Solubility", get: (s) => s.solubility },
    { key: "description", label: "Description", get: (s) => s.description },
    { key: "descriptors", label: "Descriptors", get: (s) => s.descriptors?.join(", ") },
    { key: "usageNotes", label: "Usage notes", get: (s) => s.usageNotes },
    { key: "safetyNotes", label: "Safety notes", get: (s) => s.safetyNotes },
    { key: "ifraLimit", label: "IFRA limit", get: (s) => s.ifraLimit },
    { key: "tenacity", label: "Tenacity", get: (s) => s.tenacity },
    { key: "impact", label: "Impact", get: (s) => s.impact },
  ];

  const offered = suggestion
    ? SUGGESTABLE.map((f) => ({ ...f, value: f.get(suggestion) })).filter(
        (f) => f.value !== null && f.value !== undefined && f.value !== "",
      )
    : [];

  const TABS: { key: Tab; label: string }[] = [
    { key: "properties", label: "Properties" },
    { key: "purchasing", label: "Purchasing" },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="xl"
      title={i ? i.name : "New material"}
      subtitle={
        i
          ? [i.cas ? `CAS ${i.cas}` : null, i.maker, i.origin, labelize(i.family)]
              .filter(Boolean)
              .join("  /  ")
          : "Add a raw material to the library"
      }
      /*
       * Each mode's buttons are keyed, so React replaces the nodes instead of
       * reusing them. Reusing them turned the clicked Edit button into the
       * Save button mid-click, and the click's own default action then
       * submitted the form that had just mounted.
       */
      footer={
        mode === "view" ? (
          <div key="view-actions" className="contents">
            <Button
              ref={editRef}
              type="button"
              variant="primary"
              onClick={(e) => {
                // Belt and braces with the keyed footer above: cancel this
                // event's activation behaviour before the mode switches.
                e.preventDefault();
                startEditing();
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                startEditing();
              }}
            >
              Edit material
            </Button>
            <Button type="button" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div key="edit-actions" className="contents">
            <Button type="submit" form="material-form" variant="primary">
              {i ? "Save changes" : "Create material"}
            </Button>
            <Button type="button" onClick={cancelEditing}>
              Cancel
            </Button>
            {/* Deleting lives in edit mode: looking at a material should not
                put a destructive action under the cursor. */}
            {i && (
              <span className="ml-auto">
                <Button
                  type="button"
                  variant="danger"
                  disabled={deleting}
                  onClick={() => remove(false)}
                >
                  {deleting ? "Checking…" : "Remove from library"}
                </Button>
              </span>
            )}
          </div>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-ink-700 px-4 pt-2">
        {mode === "edit" &&
          TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key}
            className={`rounded-t border-b-2 px-3 py-1.5 text-[11px] uppercase tracking-wide transition-colors ${
              tab === t.key
                ? "border-jade text-bright"
                : "border-transparent text-mute hover:text-dim"
            }`}
          >
              {t.label}
            </button>
          ))}
        <span
          className={`mb-1.5 ml-auto rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            mode === "view"
              ? "border-ink-600 bg-ink-800 text-mute"
              : "border-jade-dim bg-jade-muted text-jade"
          }`}
        >
          {mode === "view" ? "Viewing" : "Editing"}
        </span>
      </div>

      {mode === "view" && i ? (
        <MaterialView
          i={i}
          library={library}
          used={used}
          usedLoading={usedLoading}
          rates={rates}
          onEdit={startEditing}
          onEnrich={() => {
            startEditing();
            runEnrich();
          }}
        />
      ) : (
      <form
        key={editSession}
        id="material-form"
        action={async (fd) => {
          fd.set("suppliers", JSON.stringify(suppliers));
          fd.set("pyramidIcon", pyramid);
          await saveIngredient(fd);
          onClose();
        }}
      >
        <input type="hidden" name="id" defaultValue={i?.id ?? ""} />

        {blocked && (
          <div className="border-b border-amber-400/30 bg-amber-400/10 px-4 py-3">
            <p className="text-[11px] text-amber-300 font-medium">
              This material is dosed in active formulas and accords. Removing it from your library will move it to your <strong>Wishlist</strong> — it stays resolved in every formula, but shows as unowned with zero stock.
            </p>
            {blocked.formulas.length > 0 && (
              <p className="mt-1 text-[10px] text-dim">
                <span className="text-mute">Formulas:</span> {blocked.formulas.join(", ")}
              </p>
            )}
            {blocked.accords.length > 0 && (
              <p className="mt-0.5 text-[10px] text-dim">
                <span className="text-mute">Accords:</span> {blocked.accords.join(", ")}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="primary" disabled={deleting} onClick={() => remove(true)}>
                {deleting ? "Moving…" : "Move to Wishlist"}
              </Button>
              <Button type="button" onClick={() => setBlocked(null)}>
                Keep it
              </Button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------- properties */}
        <div hidden={tab !== "properties"}>
          <Section title="Identity">
            <div className="grid grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-4">
              <Field label="Material name" span={2} help="As you refer to it at the bench.">
                <input
                  ref={nameRef}
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Synonym / trade name" span={2} help="Captiva, Hedione, INCI name.">
                <input name="synonym" defaultValue={val("synonym", i?.synonym) as string} />
              </Field>
              <Field label="CAS number" help="Chemical Abstracts registry number.">
                <input name="cas" defaultValue={val("cas", i?.cas) as string} />
              </Field>
              <Field label="Maker" help="Who manufactures it — not who sells it.">
                <input
                  name="maker"
                  defaultValue={val("maker", i?.maker) as string}
                  placeholder="Firmenich, Givaudan…"
                />
              </Field>
              <Field label="Origin" help="Botanical source or producing region.">
                <input name="origin" defaultValue={val("origin", i?.origin) as string} />
              </Field>
              <Field label="Category / type">
                <select name="type" defaultValue={(val("type", i?.type) as string) || "aroma-chemical"}>
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {labelize(t)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Odour family">
                <select name="family" defaultValue={(val("family", i?.family) as string) || "woody"}>
                  {FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {labelize(f)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="mt-2">
              <label>Fragrance pyramid</label>
              <PyramidPicker value={pyramid} onChange={setPyramid} />
            </div>
          </Section>

          <Section title="Behaviour">
            <div className="grid grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-4">
              <Field label="Note position" help="Drives the pyramid and the temporal arc.">
                <select name="note" defaultValue={(val("note", i?.note) as string) || "heart"}>
                  {NOTES.map((n) => (
                    <option key={n} value={n}>
                      {labelize(n)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Impact (1–10)" help="Perceived strength. Weights the pyramid.">
                <input type="number" name="impact" min={1} max={10} defaultValue={(val("impact", i?.impact) as number) || 5} />
              </Field>
              <Field label="Tenacity (hours)" help="How long it lasts on a blotter.">
                <input type="number" step="0.5" name="tenacity" defaultValue={(val("tenacity", i?.tenacity) as number) || 24} />
              </Field>
              <Field
                label="Dilution strength %"
                help="Standard working dilution. 100% is the neat material."
              >
                <div className="flex items-center gap-1.5">
                  <select
                    value={DILUTIONS.includes(dilution) ? String(dilution) : "custom"}
                    onChange={(e) => {
                      if (e.target.value === "custom") {
                        // Move off a preset so the field appears, without
                        // pretending to know what the new strength is.
                        setDilution((d) => (DILUTIONS.includes(d) ? d - 0.5 : d));
                      } else setDilution(Number(e.target.value));
                    }}
                    aria-label="Dilution strength"
                  >
                    <option value="100">100% — neat</option>
                    <option value="10">10%</option>
                    <option value="1">1%</option>
                    <option value="custom">Custom…</option>
                  </select>
                  {!DILUTIONS.includes(dilution) && (
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={dilution}
                      onChange={(e) => setDilution(Number(e.target.value))}
                      aria-label="Dilution percent"
                      className="num w-20 text-right"
                    />
                  )}
                </div>
                <input type="hidden" name="dilution" value={dilution} />
              </Field>
              <Field
                label="Strengths kept"
                span={2}
                help="Every solution of this you hold. A formula doses one of these by name instead of the library growing a second entry for it."
              >
                <input type="hidden" name="dilutions" value={dilutions.join(", ")} />
                <div className="flex flex-wrap items-center gap-1.5">
                  {dilutions.length === 0 && (
                    <span className="text-[11px] text-mute">Neat only.</span>
                  )}
                  {dilutions.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 rounded-full border border-ink-600 bg-ink-800 px-2 py-0.5 text-[11px] text-dim"
                    >
                      <span className="num">{d}%</span>
                      <button
                        type="button"
                        onClick={() => setDilutions((list) => list.filter((x) => x !== d))}
                        aria-label={`Remove the ${d}% solution`}
                        className="text-mute transition-colors hover:text-danger"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    max="100"
                    value={newDilution}
                    onChange={(e) => setNewDilution(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      // Enter here must add a strength, not submit the form.
                      e.preventDefault();
                      const v = Number(newDilution);
                      if (!Number.isFinite(v) || v <= 0 || v > 100) return;
                      setDilutions((list) =>
                        list.includes(v) ? list : [...list, v].sort((a, b) => b - a),
                      );
                      setNewDilution("");
                    }}
                    placeholder="add %"
                    aria-label="Add a strength"
                    className="num w-20 text-right"
                  />
                </div>
              </Field>
              <Field label="Solvent" help="What the dilution is made in.">
                <input name="solvent" defaultValue={i?.solvent ?? ""} placeholder="DPG, ethanol…" />
              </Field>
              <Field label="Solubility" help="What it dissolves in, and what it does not.">
                <input name="solubility" defaultValue={val("solubility", i?.solubility) as string} />
              </Field>
              <Field label="Colour / appearance">
                <input name="colour" defaultValue={val("colour", i?.colour) as string} />
              </Field>
              <Field label="IFRA limit %" help="Percent of finished product. Blank if unrestricted.">
                <input
                  type="number"
                  step="0.001"
                  name="ifraLimit"
                  defaultValue={(val("ifraLimit", i?.ifraLimit) as number) ?? ""}
                />
              </Field>
            </div>
          </Section>

          <Section title="Description and notes">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Description" span={2} help="How it smells and how it behaves in a blend.">
                <textarea
                  name="description"
                  rows={3}
                  defaultValue={val("description", i?.description) as string}
                />
              </Field>
              <Field label="Odour profile" span={2} help="Comma separated descriptors.">
                <input
                  name="descriptors"
                  defaultValue={val("descriptors", i?.descriptors.join(", ")) as string}
                  placeholder="dry, powdery, iris"
                />
              </Field>
              <Field label="Usage notes" help="Typical dosage and handling.">
                <textarea name="usageNotes" rows={2} defaultValue={val("usageNotes", i?.usageNotes) as string} />
              </Field>
              <Field label="Safety notes" help="Sensitisers, phototoxicity, restrictions.">
                <textarea name="safetyNotes" rows={2} defaultValue={val("safetyNotes", i?.safetyNotes) as string} />
              </Field>
              <Field label="Tags" span={2} help="Your own grouping, comma separated.">
                <input name="tags" defaultValue={i?.tags.join(", ") ?? ""} placeholder="signature, natural, expensive" />
              </Field>
              <Field label="Bench notes" span={2}>
                <input name="notes" defaultValue={i?.notes ?? ""} />
              </Field>
            </div>
          </Section>

          {/* ------------------------------------------- auto-fill */}
          <Section title="Auto-fill from the web">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={runEnrich} disabled={enriching || !name.trim()}>
                {enriching ? "Looking up…" : "Extract material info"}
              </Button>
              <span className="text-[10px] text-mute">
                Suggests values for “{name || "this material"}”. Nothing is applied until you accept it.
              </span>
            </div>

            {enrichError && (
              <p role="alert" className="mt-2 rounded border border-danger/40 bg-danger/10 px-2 py-1.5 text-[11px] text-danger">
                {enrichError}
              </p>
            )}

            {suggestion && (
              <div className="mt-2 rounded border border-ink-700 bg-ink-850">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700 px-3 py-1.5">
                  <span className="text-[11px] font-medium text-mute">
                    {offered.length} suggestion{offered.length === 1 ? "" : "s"} · confidence{" "}
                    <span
                      className={
                        suggestion.confidence === "high"
                          ? "text-ok"
                          : suggestion.confidence === "medium"
                            ? "text-warn"
                            : "text-danger"
                      }
                    >
                      {suggestion.confidence}
                    </span>
                    {enrichModel && (
                      <span className="ml-2 normal-case tracking-normal">
                        via <span className="text-dim">{enrichModel}</span>
                      </span>
                    )}
                  </span>
                  <Button
                    type="button"
                    onClick={() =>
                      (() => {
                        const form = document.getElementById("material-form") as HTMLFormElement;
                        if (form) {
                          offered.forEach((f) => {
                            const el = form.elements.namedItem(f.key) as HTMLInputElement | HTMLSelectElement;
                            if (el) el.value = String(f.value);
                            if (f.key === "note") setPyramid(String(f.value));
                          });
                        }
                        setAccepted((a) => ({
                          ...a,
                          ...Object.fromEntries(offered.map((f) => [f.key, String(f.value)])),
                        }));
                      })()
                    }
                  >
                    Accept all
                  </Button>
                </div>
                {suggestion.notesForUser && (
                  <p className="border-b border-ink-700 px-3 py-1.5 text-[10px] text-warn">
                    {suggestion.notesForUser}
                  </p>
                )}
                <ul className="divide-y divide-ink-800">
                  {offered.map((f) => {
                    const isAccepted = accepted[f.key] === String(f.value);
                    return (
                      <li key={f.key} className="flex items-start gap-2 px-3 py-1.5">
                        <span className="w-24 shrink-0 text-[11px] font-medium text-mute">
                          {f.label}
                        </span>
                        <span className="min-w-0 flex-1 text-[11px] text-dim">{String(f.value)}</span>
                        <Button
                          type="button"
                          variant={isAccepted ? "primary" : "default"}
                          onClick={() =>
                            (() => {
                              const form = document.getElementById("material-form") as HTMLFormElement;
                              if (form && !isAccepted) {
                                const el = form.elements.namedItem(f.key) as HTMLInputElement | HTMLSelectElement;
                                if (el) el.value = String(f.value);
                                if (f.key === "note") setPyramid(String(f.value));
                              }
                              setAccepted((a) =>
                                isAccepted
                                  ? Object.fromEntries(Object.entries(a).filter(([k]) => k !== f.key))
                                  : { ...a, [f.key]: String(f.value) }
                              );
                            })()
                          }
                        >
                          {isAccepted ? "Accepted" : "Use"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                {offered.length === 0 && (
                  <p className="px-3 py-2 text-[11px] text-mute">
                    Nothing confident enough to suggest for this material.
                  </p>
                )}
              </div>
            )}
          </Section>

          {/* Where it is dosed belongs with the material's properties: it is
              what tells you whether a change here is safe to make. */}
          <Section title={`Used in${used ? ` — ${used.formulas.length + used.accords.length} references` : ""}`}>
            {i ? (
              <div className="-mx-4 -mb-3">
                <UsedIn used={used} material={i} library={library} loading={usedLoading} />
              </div>
            ) : (
              <p className="text-[11px] text-mute">
                References appear once the material has been saved.
              </p>
            )}
          </Section>
        </div>

        {/* ------------------------------------------------- purchasing */}
        <div hidden={tab !== "purchasing"}>
          <Section title="Stock">
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-4">
              <Field label="Status" help="Wishlist clears stock to zero.">
                <select name="owned" defaultValue={i ? (i.owned ? "1" : "0") : "1"}>
                  <option value="1">Owned</option>
                  <option value="0">Wishlist — not bought yet</option>
                </select>
              </Field>
              <Field label="Qty available (g)">
                <input type="number" step="0.01" name="stockG" defaultValue={i?.stockG ?? 0} />
              </Field>
              <Field label="Reorder at (g)" help="Below this it appears on the shopping list.">
                <input type="number" step="0.01" name="reorderG" defaultValue={i?.reorderG ?? 0} />
              </Field>
              <Field label="Where it lives" help="Organ tier, shelf, fridge — where to reach for it.">
                <input
                  name="organLocation"
                  defaultValue={i?.organLocation ?? ""}
                  placeholder="Organ tier 2, right"
                />
              </Field>
              <Field label="Lot number" help="The supplier's batch, so a bad lot is traceable.">
                <input name="lotNumber" defaultValue={i?.lotNumber ?? ""} placeholder="—" />
              </Field>
              <Field label="Expires" help="Retest or discard after this date.">
                <input type="date" name="expiryDate" defaultValue={i?.expiryDate ?? ""} />
              </Field>
              <Field label="Price (per gram)" span={2} help={preferred ? "Overridden by preferred supplier" : undefined}>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.0001"
                    name="pricePerG"
                    defaultValue={i?.priceOriginal ?? i?.pricePerG ?? 0}
                    disabled={!!preferred}
                    className="w-full min-w-0"
                  />
                  <select
                    name="priceCurrency"
                    defaultValue={i?.priceCurrency ?? "AED"}
                    disabled={!!preferred}
                    className="w-20 shrink-0"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              </Field>
            </div>
            {i && auditNote(i.priceOriginal, i.priceCurrency) && (
              <p className="mt-1.5 text-[10px] text-mute">{auditNote(i.priceOriginal, i.priceCurrency)}</p>
            )}
          </Section>

          <Section title="Suppliers">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] text-mute">
                Prices converted to AED on save.
                {preferred && ` Primary cost basis: ${preferred.name || "selected offer"}.`}
              </p>
              <Button
                type="button"
                onClick={() =>
                  setSuppliers((d) => [
                    ...d,
                    { name: "", pricePerG: 0, sourceCurrency: "AED", sourceAmount: 0, preferred: d.length === 0 },
                  ])
                }
              >
                + Add supplier
              </Button>
            </div>

            {suppliers.length === 0 ? (
              <div className="rounded border border-dashed border-ink-700 px-3 py-4 text-center text-[11px] text-mute">
                No suppliers recorded. Add one so cost and reordering have a source.
              </div>
            ) : (
              <div className="space-y-2">
                {suppliers.map((o, idx) => {
                  const rawAmount = o.sourceAmount ?? o.pricePerG ?? 0;
                  const cur = o.sourceCurrency || "AED";
                  const isForeign = cur !== "AED";
                  const originalPerG = o.packSizeG && o.packSizeG > 0 ? rawAmount / o.packSizeG : rawAmount;
                  const conv = convertToAed(rawAmount, cur, rates || {});
                  const aedPerG = o.packSizeG && o.packSizeG > 0 ? conv.aed / o.packSizeG : conv.aed;

                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border p-2.5 transition-colors ${
                        o.preferred
                          ? "border-jade/40 bg-ink-950/80 shadow-sm"
                          : "border-ink-800 bg-ink-950/40 hover:border-ink-700"
                      }`}
                    >
                      {/* Primary Row: Name, Price, Pack, Unit Cost in AED, and Primary selector */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Primary / Cost Basis Radio */}
                        <Tooltip label="Use this supplier as default cost basis">
                          <label className="flex items-center gap-1.5 cursor-pointer shrink-0 select-none">
                            <input
                              type="radio"
                              name="preferredSupplier"
                              checked={!!o.preferred}
                              onChange={() => prefer(idx)}
                              className="h-3.5 w-3.5 accent-jade cursor-pointer"
                              aria-label={`Use ${o.name || "this supplier"} as the cost basis`}
                            />
                            <span className={`text-[10px] font-medium ${o.preferred ? "text-jade" : "text-mute"}`}>
                              {o.preferred ? "Primary" : "Use"}
                            </span>
                          </label>
                        </Tooltip>

                        {/* Supplier Name */}
                        <div className="flex-1 min-w-[130px]">
                          <input
                            value={o.name}
                            onChange={(e) => patch(idx, { name: e.target.value })}
                            className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1 text-[11px] text-bright placeholder:text-mute focus:border-jade outline-none"
                            placeholder="Supplier name (e.g. Scent-DNA, Pell Wall)"
                            aria-label="Supplier name"
                          />
                        </div>

                        {/* Pack Price + Currency */}
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-mute">Price</span>
                          <input
                            type="number"
                            step="0.01"
                            value={o.sourceAmount ?? o.pricePerG}
                            onChange={(e) => patch(idx, { sourceAmount: Number(e.target.value) })}
                            className="num w-20 text-right bg-ink-900 border border-ink-700 rounded px-1.5 py-1 text-[11px] text-bright focus:border-jade outline-none"
                            aria-label="Pack Price"
                            placeholder="0.00"
                          />
                          <select
                            value={o.sourceCurrency ?? "AED"}
                            onChange={(e) => patch(idx, { sourceCurrency: e.target.value })}
                            className="bg-ink-900 border border-ink-700 rounded px-1.5 py-1 text-[10px] text-dim focus:border-jade outline-none cursor-pointer"
                            aria-label="Currency"
                          >
                            {CURRENCIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Pack Size */}
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-mute">Pack</span>
                          <input
                            type="number"
                            step="1"
                            value={o.packSizeG ?? ""}
                            onChange={(e) =>
                              patch(idx, {
                                packSizeG: e.target.value === "" ? undefined : Number(e.target.value),
                              })
                            }
                            className="num w-16 text-right bg-ink-900 border border-ink-700 rounded px-1.5 py-1 text-[11px] text-bright focus:border-jade outline-none"
                            placeholder="—"
                            aria-label="Pack size in grams"
                          />
                          <span className="text-[10px] text-mute">g</span>
                        </div>

                        {/* Dedicated space: Converted Unit Price in AED / g */}
                        <div className="flex items-center rounded border border-ink-700 bg-ink-900/90 px-2 py-1 shrink-0 min-w-[95px] justify-end">
                          <div className="flex flex-col text-right">
                            <div className="flex items-baseline justify-end gap-1">
                              <span className="text-[12px] font-semibold text-jade num">
                                {aedPerG > 0 ? (aedPerG < 0.1 ? aedPerG.toFixed(4) : aedPerG.toFixed(2)) : "—"}
                              </span>
                              <span className="text-[9px] font-medium text-mute">AED/g</span>
                            </div>
                            {isForeign && originalPerG > 0 && (
                              <span className="text-[9px] text-mute font-mono leading-none">
                                {cur} {originalPerG.toFixed(2)}/g
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Remove Button */}
                        <button
                          type="button"
                          onClick={() => setSuppliers((d) => d.filter((_, k) => k !== idx))}
                          className="h-6 w-6 flex items-center justify-center rounded text-mute hover:text-danger hover:bg-danger/10 transition-colors text-sm font-medium leading-none shrink-0"
                          title="Remove supplier"
                          aria-label={`Remove supplier ${o.name || idx + 1}`}
                        >
                          ×
                        </button>
                      </div>

                    {/* Secondary Row: SKU, Lead Time, Link */}
                    <div className="flex flex-wrap items-center gap-3 pt-2 mt-1 border-t border-ink-800/60 text-[10px]">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-mute">SKU:</span>
                        <input
                          value={o.sku ?? ""}
                          onChange={(e) => patch(idx, { sku: e.target.value })}
                          className="w-24 bg-ink-900 border border-ink-700/70 rounded px-1.5 py-0.5 text-[10px] text-dim focus:border-jade outline-none"
                          placeholder="Optional SKU"
                          aria-label="SKU"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-mute">Lead time:</span>
                        <input
                          type="number"
                          step="1"
                          value={o.leadTimeDays ?? ""}
                          onChange={(e) =>
                            patch(idx, {
                              leadTimeDays:
                                e.target.value === "" ? undefined : Number(e.target.value),
                            })
                          }
                          className="num w-14 text-right bg-ink-900 border border-ink-700/70 rounded px-1.5 py-0.5 text-[10px] text-dim focus:border-jade outline-none"
                          placeholder="—"
                          aria-label="Lead time in days"
                        />
                        <span className="text-mute">days</span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                        <span className="text-mute shrink-0">Product URL:</span>
                        <input
                          type="url"
                          value={o.url ?? ""}
                          onChange={(e) => patch(idx, { url: e.target.value || undefined })}
                          className="w-full bg-ink-900 border border-ink-700/70 rounded px-2 py-0.5 text-[10px] text-dim placeholder:text-mute/30 focus:border-jade outline-none"
                          placeholder="https://supplier.com/item"
                          aria-label="Supplier product page"
                        />
                        {o.url && (
                          <a
                            href={o.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-jade hover:underline text-[10px] shrink-0 px-1"
                            title="Open supplier link in new tab"
                          >
                            Open ↗
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </Section>
        </div>
      </form>
      )}
    </Modal>
  );
}
