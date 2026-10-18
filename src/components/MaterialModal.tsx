"use client";

import { useEffect, useRef, useState } from "react";
import type { Ingredient, StockTransaction } from "@/db/schema";
import type { WhereUsed } from "@/db/queries";
import { deleteIngredient, lookupWhereUsed, saveIngredient, receiveOrder, adjustStock, lookupStockTransactions } from "@/app/actions";
import { Modal } from "./Modal";
import { MaterialEditor, ThemeToggle, useMaterialEditor } from "./MaterialEditor";
import { UsedIn } from "./UsedIn";
import { Button, DeleteConfirmModal, NoteTag, Tag } from "./ui";
import { grams, labelize, n1 } from "@/lib/format";
import { auditNote, money } from "@/lib/currency";
import { type SectionKey, toFormData, trim } from "@/lib/materialDraft";
import { EU_ALLERGENS, readSpec } from "@/lib/materialSpec";
import { AttachmentPanel } from "./AttachmentPanel";
import { PutBackButton } from "./PutBackButton";
import { liveCopyOf } from "@/lib/formulaHealth";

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
  onEdit: (section?: SectionKey) => void;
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

  const [viewTab, setViewTab] = useState<"profile" | "ledger" | "documents">("profile");
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [quickAdjustOpen, setQuickAdjustOpen] = useState(false);
  const [adjustDelta, setAdjustDelta] = useState<string>("");
  const [adjustNote, setAdjustNote] = useState<string>("");
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  useEffect(() => {
    if (viewTab === "ledger" && i.id) {
      setTxLoading(true);
      lookupStockTransactions(i.id)
        .then((res) => setTransactions((res ?? []) as StockTransaction[]))
        .catch(() => {})
        .finally(() => setTxLoading(false));
    }
  }, [viewTab, i.id]);

  async function handleQuickAdjust(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(adjustDelta);
    if (!Number.isFinite(val) || val === 0) return;
    setAdjusting(true);
    setAdjustError(null);
    try {
      const fd = new FormData();
      fd.set("id", i.id);
      fd.set("delta", String(val));
      fd.set("note", adjustNote.trim() || (val > 0 ? "Manual stock receipt" : "Manual stock draw"));
      fd.set("type", val > 0 ? "manual_adjust" : "correction");
      const res = await adjustStock(fd);
      if (res?.ok) {
        setStockDelta((d) => d + val);
        setAdjustDelta("");
        setAdjustNote("");
        setQuickAdjustOpen(false);
        const next = await lookupStockTransactions(i.id);
        setTransactions((next ?? []) as StockTransaction[]);
      } else {
        setAdjustError("Failed to adjust stock.");
      }
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : "Error adjusting stock.");
    } finally {
      setAdjusting(false);
    }
  }

  const effectiveStock = i.stockG + stockDelta;
  const effectiveOwned = i.owned || stockDelta > 0;
  const effectiveLowStock = effectiveOwned && effectiveStock <= i.reorderG;
  const isExpired = i.expiryDate ? new Date(i.expiryDate) < new Date() : false;
  const spec = readSpec(i.tags);
  // The formula maths reads a limit of zero as "no limit", so the view does too.
  const ifraLimit = i.ifraLimit != null && i.ifraLimit > 0 ? i.ifraLimit : null;
  const ifraStatus = spec.ifraStatus ?? (ifraLimit != null ? "restricted" : "unrestricted");
  const allergens = EU_ALLERGENS.filter((a) => spec.allergens.includes(a.key));
  const isMissingSafety = !i.cas || (spec.ifraStatus == null && i.ifraLimit == null);
  const formulaCount = (used?.formulas?.length ?? 0) + (used?.accords?.length ?? 0);
  const audit = auditNote(i.priceOriginal, i.priceCurrency);

  return (
    <div className="flex flex-col gap-3 p-3.5 sm:p-4">
      {/* ----------------- SUB-VIEW TABS ----------------- */}
      <div className="flex items-center justify-between border-b border-ink-800 pb-2">
        <div className="flex items-center gap-1.5 p-0.5 rounded-md bg-ink-900 border border-ink-700">
          <button
            type="button"
            onClick={() => setViewTab("profile")}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
              viewTab === "profile"
                ? "bg-ink-800 text-bright shadow-sm"
                : "text-mute hover:text-dim"
            }`}
          >
            Profile & Safety
          </button>
          <button
            type="button"
            onClick={() => setViewTab("ledger")}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors flex items-center gap-1.5 ${
              viewTab === "ledger"
                ? "bg-ink-800 text-bright shadow-sm"
                : "text-mute hover:text-dim"
            }`}
          >
            <span>Stock Ledger</span>
            {transactions.length > 0 && (
              <span className="font-mono text-[10px] px-1 rounded bg-ink-700 text-dim">
                {transactions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setViewTab("documents")}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
              viewTab === "documents"
                ? "bg-ink-800 text-bright shadow-sm"
                : "text-mute hover:text-dim"
            }`}
          >
            Documents
          </button>
        </div>

        {viewTab === "ledger" && (
          <Button
            type="button"
            onClick={() => setQuickAdjustOpen((v) => !v)}
            variant="default"
          >
            {quickAdjustOpen ? "Close adjust" : "± Quick Adjust"}
          </Button>
        )}
      </div>

      {viewTab === "profile" ? (
        <>
          {/* ----------------- 4 BIGGEST NUMBERS: TELEMETRY BELT ----------------- */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {/* KPI 1: STOCK ON HAND */}
        <div className={`flex flex-col justify-between rounded border p-2.5 transition-colors ${
          !effectiveOwned
            ? "border-warn/30 bg-warn/5"
            : effectiveLowStock
              ? "border-warn/40 bg-warn/10"
              : "border-ink-700 bg-ink-900/60"
        }`}>
          <div className="flex items-center justify-between text-[10px] font-medium text-mute">
            <span>Stock on hand</span>
            <span className={`h-1.5 w-1.5 rounded-full ${
              !effectiveOwned ? "bg-warn" : effectiveLowStock ? "bg-warn animate-pulse" : "bg-jade"
            }`} />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`num text-xl font-semibold tracking-tight ${
              !effectiveOwned ? "text-warn" : effectiveLowStock ? "text-warn" : "text-bright"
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
                onClick={() => onEdit()}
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
                <span
                  className={`font-mono ${
                    ifraStatus === "prohibited" ? "text-danger" : ifraLimit == null ? "text-mute" : "text-warn"
                  }`}
                >
                  {ifraStatus === "prohibited"
                    ? "Prohibited"
                    : ifraLimit == null
                      ? labelize(ifraStatus)
                      : `${n1(ifraLimit)} %`}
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
              onClick={() => onEdit("inventory")}
              className="text-[11px] font-medium text-jade hover:underline"
            >
              Compare quotes
            </button>
          </div>
        </div>
      </div>

      {/* ----------------- SAFETY & PHYSICAL DATA ----------------- */}
      <div className="rounded border border-ink-700 bg-ink-900/40 p-3">
        <div className="mb-2.5 flex items-center justify-between border-b border-ink-800 pb-2">
          <h4 className="text-[11px] font-semibold text-bright">Safety and physical data</h4>
          <button
            type="button"
            onClick={() => onEdit("safety")}
            className="text-[11px] font-medium text-jade hover:underline"
          >
            Edit safety data
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] sm:grid-cols-4">
          {(
            [
              ["IFRA status", labelize(ifraStatus), ifraStatus === "prohibited" ? "text-danger" : ifraStatus === "unrestricted" ? "text-dim" : "text-warn"],
              ["Max skin use", spec.skinLimit != null ? `${trim(spec.skinLimit)} %` : null, "text-dim"],
              ["FEMA", spec.fema, "text-dim"],
              ["Sub-family", spec.subFamily, "text-dim"],
              ["Physical form", spec.form ? labelize(spec.form) : null, "text-dim"],
              ["Specific gravity", spec.sg != null ? trim(spec.sg) : null, "text-dim"],
              ["Refractive index", spec.ri != null ? trim(spec.ri) : null, "text-dim"],
              [
                "Flash point",
                spec.flashC != null ? `${trim(spec.flashC)} °C` : null,
                spec.flashC != null && spec.flashC < 60 ? "text-warn" : "text-dim",
              ],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} className="min-w-0">
              <dt className="text-mute">{label}</dt>
              <dd className={`num mt-0.5 truncate ${value ? tone : "text-mute"}`}>{value ?? "Not recorded"}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-ink-800 pt-2.5">
          <span className="mr-1 text-[11px] text-mute">EU allergens</span>
          {allergens.length === 0 ? (
            <span className="text-[11px] text-mute">None declared</span>
          ) : (
            allergens.map((a) => (
              <span
                key={a.key}
                className={`rounded border px-1.5 py-px text-[10.5px] ${
                  a.banned ? "border-danger/40 bg-danger/10 text-danger" : "border-warn/40 bg-warn/10 text-warn"
                }`}
              >
                {a.name}
              </span>
            ))
          )}
          {spec.sdsUrl && (
            <a
              href={spec.sdsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto text-[11px] font-medium text-jade hover:underline"
            >
              Open safety data sheet
            </a>
          )}
        </div>
        {i.safetyNotes && <p className="mt-2 text-[11px] leading-relaxed text-dim">{i.safetyNotes}</p>}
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
    </>
  ) : viewTab === "ledger" ? (
    <div className="space-y-3">
      {/* Top inventory status telemetry */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <span className="text-[10px] text-mute font-medium block">Current on-hand</span>
          <span className="num mt-1 text-lg font-semibold text-bright block">
            {effectiveOwned ? grams(effectiveStock) : "Wishlist"}
          </span>
          <span className="text-[10px] text-mute block">
            Reorder at {grams(i.reorderG)}
          </span>
        </div>
        <div className="rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <span className="text-[10px] text-mute font-medium block">Total movements</span>
          <span className="num mt-1 text-lg font-semibold text-bright block">
            {transactions.length}
          </span>
          <span className="text-[10px] text-mute block">Logged transactions</span>
        </div>
        <div className="rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <span className="text-[10px] text-mute font-medium block">Active lot / batch</span>
          <span className="num mt-1 text-lg font-semibold text-bright font-mono truncate block">
            {i.lotNumber || "—"}
          </span>
          <span className="text-[10px] text-mute block">
            {i.expiryDate ? `Exp: ${i.expiryDate}` : "No expiry date"}
          </span>
        </div>
        <div className="rounded border border-ink-700 bg-ink-900/60 p-2.5">
          <span className="text-[10px] text-mute font-medium block">Unit price basis</span>
          <span className="num mt-1 text-lg font-semibold text-bright block">
            {money(costPerG)}/g
          </span>
          <span className="text-[10px] text-mute block truncate" title={preferred?.name || i.supplier || "—"}>
            {preferred?.name || i.supplier || "—"}
          </span>
        </div>
      </div>

      {/* Quick Adjustment Form */}
      {quickAdjustOpen && (
        <form
          onSubmit={handleQuickAdjust}
          className="rounded border border-jade-dim/60 bg-ink-900/90 p-3 space-y-3 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-ink-800 pb-2">
            <span className="text-xs font-semibold text-bright">Record Manual Stock Adjustment</span>
            <span className="text-[10px] text-mute">Updates shelf balance and logs audit trail</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-mute block mb-1">
                Grams adjustment (use + for add, - for decant/draw)
              </label>
              <input
                type="number"
                step="0.001"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                placeholder="+25 or -5.5"
                required
                className="w-full rounded border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs font-mono text-bright focus:border-jade outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] text-mute block mb-1">Reason / Note</label>
              <input
                type="text"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="e.g. Physical inventory check, spill, sample"
                className="w-full rounded border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-bright focus:border-jade outline-none"
              />
            </div>
          </div>
          {adjustError && (
            <p className="text-xs text-danger">{adjustError}</p>
          )}
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" onClick={() => setQuickAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={adjusting || !adjustDelta}>
              {adjusting ? "Applying…" : "Apply Adjustment"}
            </Button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      <div className="rounded border border-ink-700 bg-ink-900/40 overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-800 px-3 py-2 bg-ink-900/80">
          <span className="text-[11px] font-semibold text-bright">Stock Movement Audit Trail</span>
          <span className="text-[10px] text-mute font-mono">
            {txLoading ? "Loading ledger…" : `${transactions.length} records`}
          </span>
        </div>

        {txLoading ? (
          <div className="p-8 text-center text-xs text-mute">Loading stock transactions…</div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-xs font-medium text-dim">No stock movements recorded yet</p>
            <p className="text-[11px] text-mute max-w-sm mx-auto">
              When you compound formulas in Weigh Mode, receive deliveries, or record manual adjustments,
              every transaction will be logged here with its timestamp and balance delta.
            </p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto custom-scrollbar">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-ink-950 text-[10px] text-mute uppercase font-mono border-b border-ink-800">
                <tr>
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Action / Type</th>
                  <th className="px-3 py-2 text-right">Delta (Δ)</th>
                  <th className="px-3 py-2 text-right">Balance After</th>
                  <th className="px-3 py-2">Note / Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-850">
                {transactions.map((t) => {
                  const isPositive = t.deltaG > 0;
                  const dateStr = t.createdAt
                    ? new Date(t.createdAt).toLocaleString("en-GB", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "—";

                  return (
                    <tr key={t.id} className="hover:bg-ink-850/40 transition-colors">
                      <td className="px-3 py-2 text-mute font-mono text-[10px] whitespace-nowrap">
                        {dateStr}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase font-mono ${
                            t.type === "delivery"
                              ? "bg-jade-muted text-jade border border-jade-dim"
                              : t.type === "batch_draw"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                              : t.type === "reversal"
                              ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/30"
                              : t.type === "correction"
                              ? "bg-purple-500/10 text-purple-400 border border-purple-500/30"
                              : "bg-blue-500/10 text-blue-400 border border-blue-500/30"
                          }`}
                        >
                          {t.type.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono font-medium whitespace-nowrap ${
                          isPositive ? "text-jade" : "text-warn"
                        }`}
                      >
                        {isPositive ? "+" : ""}
                        {grams(t.deltaG)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-bright whitespace-nowrap">
                        {grams(t.balanceAfterG)}
                      </td>
                      <td className="px-3 py-2 text-dim truncate max-w-[200px]" title={t.note ?? ""}>
                        {t.note || (t.refId ? `${t.refType}: ${t.refId}` : "—")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  ) : (
    <div className="rounded border border-ink-700 bg-ink-900/40 p-2">
      <AttachmentPanel parentType="ingredient" parentId={i.id} title={`Documents & Certificates for ${i.name}`} />
    </div>
  )}
    </div>
  );
}

/**
 * A saved material opens as information. Editing is a deliberate act, not the
 * default state of a record you only wanted to look at.
 */
type Mode = "view" | "edit";

type Theme = "dark" | "light";
const THEME_KEY = "atelier-material-theme";

/** The theme last chosen for this dialog. Storage can be blocked, so it may not answer. */
function storedTheme(): Theme {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function MaterialModal({
  material,
  library,
  open,
  onClose,
  onDeleted,
  defaultTab = "properties",
  shoppingMode = false,
  rates,
}: {
  material: Ingredient | null;
  library: Ingredient[];
  open: boolean;
  onClose: () => void;
  onDeleted?: (id: string, name: string) => void;
  defaultTab?: "properties" | "purchasing";
  shoppingMode?: boolean;
  rates?: Record<string, number>;
}) {
  const i = material;
  // A new material has nothing to view, so it opens ready to fill in.
  const [mode, setMode] = useState<Mode>(shoppingMode ? "edit" : (material ? "view" : "edit"));
  const editor = useMaterialEditor(material, defaultTab === "purchasing" ? "inventory" : "identity");
  const [theme, setTheme] = useState<Theme>("dark");
  
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(storedTheme());
  }, []);
  const nameRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  /** True once this material has been edited, so focus knows where to return. */
  const cameFromEdit = useRef(false);
  const [used, setUsed] = useState<WhereUsed | null>(null);
  const [usedLoading, setUsedLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Where the user was heading when unsaved changes stopped them. */
  const [leaving, setLeaving] = useState<"close" | "view" | null>(null);
  /** What still doses this material, when a delete was refused. */
  const [blocked, setBlocked] = useState<{ formulas: string[]; accords: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const editing = mode === "edit";
  /** The live record a deleted one was replaced by, if there is one. */
  const liveCopy = i ? liveCopyOf(i, library) : null;
  const dirtyCount = editor.dirty.size;
  const hasUnsaved = editing && dirtyCount > 0;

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
  }, [mode]);

  /** A reload or a closed tab would lose the draft as surely as Cancel does. */
  useEffect(() => {
    if (!open || !hasUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open, hasUnsaved]);

  function chooseTheme(next: Theme) {
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // The choice still holds for this session.
    }
  }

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
      if (i) onDeleted?.(i.id, i.name);
    } else if (res?.blockedBy) {
      setBlocked(res.blockedBy);
    }
  }

  function startEditing(section: SectionKey = "identity") {
    cameFromEdit.current = true;
    // Start from the record as it stands now: stock may have moved since it was opened.
    editor.reset(i, section);
    setSaveError(null);
    setMode("edit");
  }

  /** Throws the draft away and goes where the user was heading. */
  function discard(to: "close" | "view") {
    setLeaving(null);
    setSaveError(null);
    if (to === "close" || !i) {
      onClose();
      return;
    }
    editor.reset(i);
    setMode("view");
  }

  /** Closing or cancelling over unsaved work asks first; otherwise it just goes. */
  function leave(to: "close" | "view") {
    if (hasUnsaved) setLeaving(to);
    else discard(to);
  }

  async function save() {
    if (saving || !editor.checkForSave()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveIngredient(toFormData(editor.draft, i?.id ?? null));
      onClose();
    } catch {
      setSaveError("Not saved. The server did not accept the change. Check your connection and save again.");
      setSaving(false);
    }
  }

  const status = saving ? (
    <span className="text-[11px] text-dim">Saving…</span>
  ) : editor.issues.some((x) => x.level === "error") ? (
    <span role="status" className="text-[11px] font-medium text-danger">
      {editor.errorCount} {editor.errorCount === 1 ? "field needs" : "fields need"} fixing before this can be saved
    </span>
  ) : dirtyCount > 0 ? (
    <span role="status" className="flex items-center gap-1.5 text-[11px] font-medium text-bright">
      <span className="h-1.5 w-1.5 rounded-full bg-jade" />
      Unsaved changes in {dirtyCount} {dirtyCount === 1 ? "field" : "fields"}
    </span>
  ) : (
    <span className="text-[11px] text-mute">{i ? "No changes" : "Nothing entered yet"}</span>
  );

  return (
    <Modal
      open={open}
      onClose={() => leave("close")}
      width="xl"
      theme={theme}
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
        !editing ? (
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
        ) : leaving ? (
          <div key="discard-actions" role="alertdialog" aria-label="Unsaved changes" className="contents">
            <span className="mr-1 text-[12px] font-medium text-bright">
              Discard unsaved changes in {dirtyCount} {dirtyCount === 1 ? "field" : "fields"}?
            </span>
            <Button type="button" variant="danger" onClick={() => discard(leaving)}>
              Discard changes
            </Button>
            <Button type="button" autoFocus onClick={() => setLeaving(null)}>
              Keep editing
            </Button>
          </div>
        ) : (
          <div key="edit-actions" className="contents">
            <Button
              type="submit"
              form="material-form"
              variant="primary"
              disabled={saving || (!!i && dirtyCount === 0)}
            >
              {saving ? "Saving…" : i ? "Save changes" : "Create material"}
            </Button>
            <Button type="button" onClick={() => leave(i ? "view" : "close")} disabled={saving}>
              Cancel
            </Button>
            {status}
            {/* Deleting lives in edit mode: looking at a material should not
                put a destructive action under the cursor. */}
            {i && (
              <span className="ml-auto">
                <Button
                  type="button"
                  variant="danger"
                  disabled={deleting || saving}
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  {deleting ? "Checking…" : "Remove from library"}
                </Button>
              </span>
            )}
          </div>
        )
      }
    >
      {i?.deletedAt && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-warn/30 bg-warn/10 px-4 py-2.5">
          <p className="text-[12px] text-warn">
            This material is not in your library. It was removed on {new Date(i.deletedAt).toLocaleDateString()}; formulas
            and accords that use it keep all of its details, and changes saved here apply to it as it is.
            {liveCopy && (
              <>
                {" "}Your library already has <strong>{liveCopy.name}</strong>: on a formula, use that instead of putting
                this one back, or you will have two copies.
              </>
            )}
          </p>
          <PutBackButton material={i} />
        </div>
      )}
      {!editing && i ? (
        <>
          <div className="flex items-center justify-end border-b border-ink-700 px-4 py-1.5">
            <ThemeToggle theme={theme} onTheme={chooseTheme} />
          </div>
          <MaterialView
            i={i}
            library={library}
            used={used}
            usedLoading={usedLoading}
            rates={rates}
            onEdit={startEditing}
            onEnrich={() => {
              startEditing();
              editor.enrich.run("ai", i.name, i.synonym ?? "");
            }}
          />
        </>
      ) : (
        <form
          id="material-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          onKeyDown={(e) => {
            // Ctrl or Cmd + S saves from anywhere in the form.
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              save();
            }
          }}
        >
          {blocked && (
            <div className="border-b border-warn/30 bg-warn/10 px-4 py-3">
              <p className="text-[11px] font-medium text-warn">
                This material is dosed in active formulas and accords. Removing it from your library moves it to your{" "}
                <strong>Wishlist</strong>: it stays resolved in every formula, but shows as unowned with zero stock.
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

          {saveError && (
            <p role="alert" className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-[12px] text-danger">
              {saveError}
            </p>
          )}

          <MaterialEditor
            editor={editor}
            material={i}
            library={library}
            used={used}
            usedLoading={usedLoading}
            rates={rates}
            nameRef={nameRef}
            theme={theme}
            onTheme={chooseTheme}
          />
        </form>
      )}

      <DeleteConfirmModal
        open={deleteConfirmOpen}
        count={1}
        itemName="material"
        title={i ? `Delete material "${i.name}"?` : undefined}
        loading={deleting}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={async () => {
          setDeleteConfirmOpen(false);
          await remove(false);
        }}
      />
    </Modal>
  );
}
