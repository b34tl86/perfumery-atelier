"use client";

import { useEffect, useRef, useState } from "react";
import type { Ingredient, StockTransaction, SupplierOffer } from "@/db/schema";
import { sliding, wiping } from "@/lib/motion";
import type { VisibleUse } from "@/lib/permissions";
import { deleteIngredient, lookupWhereUsed, saveIngredient, receiveOrder, adjustStock, lookupStockTransactions } from "@/app/actions";
import { Modal } from "./Modal";
import { FamilyTile } from "./icons";
import { MaterialEditor, useMaterialEditor } from "./MaterialEditor";
import { type MaterialPhotoState, PhotoView, useMaterialPhoto } from "./MaterialPhoto";
import { UsedIn } from "./UsedIn";
import { useCan } from "./bench-prefs";
import { DilutionBottles } from "./DilutionBottles";
import { Button, DeleteConfirmModal, NoteTag, Tag, NumberInput } from "./ui";
import { grams, labelize } from "@/lib/format";
import { auditNote, convertToAed, costMoney } from "@/lib/currency";
import { type SectionKey, toFormData, trim } from "@/lib/materialDraft";
import { EU_ALLERGENS, readSpec } from "@/lib/materialSpec";
import { AttachmentPanel } from "./AttachmentPanel";
import { PutBackButton } from "./PutBackButton";
import { liveCopyOf } from "@/lib/formulaHealth";
import { photoPages } from "@/lib/shopPhoto";

/** One of the few figures that lead the window. */
function Stat({ label, value, note, tone = "text-bright" }: { label: string; value: string; note: string; tone?: string }) {
  return (
    <div className="m-box flex min-w-0 flex-col justify-center px-4 py-3">
      <div className="text-[11.5px] text-mute">{label}</div>
      <div className={`mt-0.5 truncate text-[22px] tabular-nums ${tone}`}>{value}</div>
      <div className="truncate text-[11.5px] text-mute" title={note}>
        {note}
      </div>
    </div>
  );
}

/** A label and its value. A fact nobody has recorded takes no room. */
function Line({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div>
      <span className="text-mute">{label}</span>
      <span className="min-w-0 text-dim">{children}</span>
    </div>
  );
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
  photo,
  onFindPhoto,
}: {
  i: Ingredient;
  onFindPhoto: () => void;
  photo: MaterialPhotoState;
  library: Ingredient[];
  used: VisibleUse | null;
  usedLoading: boolean;
  onEdit: (section?: SectionKey) => void;
  onEnrich: () => void;
  rates?: Record<string, number>;
}) {
  const can = useCan();
  const canEdit = can("materials", "edit");
  const canMove = canEdit || can("shopping", "edit");
  const preferred = i.suppliers.find((o) => o.preferred) ?? i.suppliers[0];
  /** A supplier's price in AED for one gram, at today's rate when the rates are here. */
  const perGram = (o: SupplierOffer) =>
    rates && o.sourceAmount != null ? convertToAed(o.sourceAmount, o.sourceCurrency || "AED", rates).aed / (o.packSizeG || 1) : o.pricePerG;
  const costPerG = (preferred && perGram(preferred)) || i.pricePerG;
  const [receivingDelivery, setReceivingDelivery] = useState(false);
  const [deliveryG, setDeliveryG] = useState(
    preferred?.packSizeG && preferred.packSizeG > 0
      ? preferred.packSizeG
      : Math.max(10, i.reorderG > i.stockG ? i.reorderG - i.stockG : 25)
  );
  const [submittingDelivery, setSubmittingDelivery] = useState(false);
  /** Stock after a delivery or correction made here, as the server reported it. */
  const [stockNow, setStockNow] = useState<number | null>(null);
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
        setStockNow(res.stockG);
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

  const effectiveStock = stockNow ?? i.stockG;
  const effectiveOwned = i.owned || (stockNow ?? 0) > 0;
  const effectiveLowStock = effectiveOwned && effectiveStock <= i.reorderG;
  const isExpired = i.expiryDate ? new Date(i.expiryDate) < new Date() : false;
  const spec = readSpec(i.tags);
  // The formula maths reads a limit of zero as "no limit", so the view does too.
  const ifraLimit = i.ifraLimit != null && i.ifraLimit > 0 ? i.ifraLimit : null;
  const ifraStatus = spec.ifraStatus ?? (ifraLimit != null ? "restricted" : "unrestricted");
  const allergens = EU_ALLERGENS.filter((a) => spec.allergens.includes(a.key));
  const ifraKnown = spec.ifraStatus != null || ifraLimit != null;
  const isMissingSafety = !i.cas || (spec.ifraStatus == null && i.ifraLimit == null);
  const formulaCount = used ? used.formulas.length + used.hidden.formulas + used.accords.length + used.hidden.accords : 0;
  const audit = auditNote(i.priceOriginal, i.priceCurrency);

  return (
    <div className="flex flex-col gap-3 px-4 pb-4 pt-2 sm:px-6">
      {/* ----------------- SUB-VIEW TABS ----------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <div ref={sliding} className="m-seg flex-1">
          <button
            type="button"
            onClick={() => setViewTab("profile")}
            className={`flex-1 justify-center whitespace-nowrap font-medium transition-colors ${
              viewTab === "profile"
                ? "m-bevel-raised text-bright"
                : "text-mute hover:text-dim"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setViewTab("ledger")}
            className={`flex-1 justify-center whitespace-nowrap font-medium transition-colors flex items-center gap-1.5 ${
              viewTab === "ledger"
                ? "m-bevel-raised text-bright"
                : "text-mute hover:text-dim"
            }`}
          >
            <span>Stock history</span>
            {transactions.length > 0 && (
              <span className="font-mono text-[11px] px-1 rounded bg-ink-700 text-dim">
                {transactions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setViewTab("documents")}
            className={`flex-1 justify-center whitespace-nowrap font-medium transition-colors ${
              viewTab === "documents"
                ? "m-bevel-raised text-bright"
                : "text-mute hover:text-dim"
            }`}
          >
            Documents
          </button>
        </div>

        {viewTab === "ledger" && canMove && (
          <Button
            type="button"
            onClick={() => setQuickAdjustOpen((v) => !v)}
            variant="default"
          >
            {quickAdjustOpen ? "Close adjust" : "± Quick Adjust"}
          </Button>
        )}
      </div>

      <div ref={wiping}>
      <div key={viewTab} className="flex flex-col gap-3">
      {viewTab === "profile" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-[248px_minmax(0,1fr)]">
          <PhotoView
            photo={photo}
            name={i.name}
            hasLink={photoPages(i.suppliers.map((o) => o.url ?? "")).length > 0}
            onFind={canEdit ? onFindPhoto : undefined}
            onAddLink={() => onEdit("inventory")}
          />
          {/* What decides whether and how much to use: read these first. */}
          <div className="grid grid-cols-2 gap-3">
            <Stat
              label="In stock"
              value={effectiveOwned ? grams(effectiveStock) : "Wishlist"}
              note={!effectiveOwned ? "Not bought yet" : i.reorderG > 0 ? `Reorder at ${grams(i.reorderG)}` : "No reorder level"}
              tone={!effectiveOwned || effectiveLowStock ? "text-warn" : undefined}
            />
            <Stat
              label="Price per gram"
              value={costPerG > 0 ? costMoney(costPerG, 0, { decimals: 2 }) : "No price"}
              note={preferred ? [preferred.name, preferred.packSizeG && `${preferred.packSizeG} g pack`].filter(Boolean).join(" · ") : costPerG > 0 ? "Typed in, no supplier" : canEdit ? "Add a supplier" : "No supplier"}
              tone={costPerG > 0 ? undefined : "text-warn"}
            />
            <Stat
              label="IFRA limit"
              value={ifraStatus === "prohibited" ? "Prohibited" : ifraLimit != null ? `${trim(ifraLimit)} %` : ifraKnown ? labelize(ifraStatus) : "Not checked"}
              note="Fine fragrance, category 4"
              tone={ifraStatus === "prohibited" ? "text-danger" : ifraLimit != null || !ifraKnown ? "text-warn" : undefined}
            />
            <Stat
              label="Working strength"
              value={i.dilution >= 100 ? "Neat" : `${trim(i.dilution)} %`}
              note={i.dilution >= 100 ? "Dosed undiluted" : `in ${i.solvent || "unnamed solvent"}`}
            />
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
      {(!effectiveOwned || effectiveLowStock || isExpired || isMissingSafety) && (
        <div className="flex flex-col gap-2 rounded border border-warn/30 bg-warn/5 px-3 py-2 text-[11px]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warn/20 text-[11px] font-bold text-warn">
                !
              </span>
              <div>
                <span className="font-medium text-bright">
                  {!effectiveOwned
                    ? "You have not bought this yet."
                    : effectiveLowStock
                      ? `Running low: ${grams(effectiveStock)} left.`
                      : isExpired
                        ? `Expired on ${i.expiryDate}.`
                        : !i.cas ? "CAS number missing." : "IFRA not checked."}
                </span>
                <p className="text-[11px] text-mute mt-0.5">
                  {!effectiveOwned
                    ? canMove && "Record a delivery when it arrives."
                    : effectiveLowStock
                      ? `Used in ${formulaCount} ${formulaCount === 1 ? "recipe" : "recipes"}. Order before you weigh the next batch.`
                      : isExpired
                        ? "Smell it and check the colour before you use it."
                        : canEdit && "Find information can fill what is missing."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
              {isMissingSafety && canEdit && (
                <Button type="button" variant="default" className="!py-1 !text-[11px]" onClick={onEnrich}>
                  Find information
                </Button>
              )}
              {(!effectiveOwned || effectiveLowStock) && canMove && (
                <Button
                  type="button"
                  className="!py-1 !text-[11px]"
                  onClick={() => setReceivingDelivery((v) => !v)}
                >
                  {receivingDelivery ? "Cancel" : "Receive delivery"}
                </Button>
              )}
            </div>
          </div>

          {/* Inline delivery intake drawer */}
          {receivingDelivery && (
            <div className="pt-2 border-t border-warn/20 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-bright">Grams received:</span>
              <NumberInput
                min="0.1"
                step="any"
                value={deliveryG}
                onChange={(e) => setDeliveryG(Number(e.target.value))}
                className="w-20 rounded border border-ink-600 bg-ink-950 px-2 py-0.5 text-right font-mono text-[11px] text-bright focus:border-jade outline-none"
                aria-label="Delivery grams received"
              />
              <span className="text-[11px] text-mute">g</span>
              <Button
                type="button"
                className="!py-1 !text-[11px]"
                disabled={submittingDelivery || deliveryG <= 0}
                onClick={async () => {
                  setSubmittingDelivery(true);
                  try {
                    const res = await receiveOrder({ transactionId: crypto.randomUUID(), ingredientId: i.id, grams: deliveryG, paid: null, supplier: null, lot: null, expiry: null, updatePrice: false });
                    if (res.ok) {
                      setStockNow(res.newStock ?? effectiveStock + deliveryG);
                      setDeliveryFeedback(`Received ${grams(deliveryG)}. You now have ${grams(res.newStock ?? (effectiveStock + deliveryG))}.`);
                      setReceivingDelivery(false);
                      setTimeout(() => setDeliveryFeedback(null), 5000);
                    }
                  } finally {
                    setSubmittingDelivery(false);
                  }
                }}
              >
                {submittingDelivery ? "Saving…" : "Confirm received"}
              </Button>
              <button
                type="button"
                onClick={() => setReceivingDelivery(false)}
                className="text-[11px] text-mute hover:text-bright ml-1"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid items-start gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-3">
          <section className="m-box p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-bright">Smell</h3>
              <NoteTag note={i.note} />
            </div>
            {i.description ? (
              <p className="max-w-[68ch] text-[13.5px] leading-relaxed text-bright">{i.description}</p>
            ) : canEdit ? (
              <button type="button" onClick={onEnrich} className="text-left text-[12.5px] font-medium text-jade hover:underline">
                No description yet. Find information
              </button>
            ) : (
              <p className="text-[12.5px] text-mute">No description yet.</p>
            )}
            {i.descriptors.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {i.descriptors.map((d) => (
                  <Tag key={d}>{d}</Tag>
                ))}
              </div>
            )}
            <div className="m-ledger mt-3">
              <Line label="Family">{[labelize(i.family), spec.subFamily].filter(Boolean).join(", ")}</Line>
              <Line label="Strength">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-ink-800" aria-hidden>
                    <span className="block h-full bg-jade" style={{ width: `${Math.min(100, i.impact * 10)}%` }} />
                  </span>
                  <span className="num">{i.impact} / 10</span>
                </span>
              </Line>
              <Line label="Lasts on a blotter">
                <span className="num">{trim(i.tenacity)} hours</span>
              </Line>
            </div>
          </section>

          {(i.usageNotes || i.notes) && (
            <section className="m-box space-y-2 p-4 text-[12.5px] leading-relaxed text-dim">
              <h3 className="text-[14px] font-medium text-bright">How to use it</h3>
              {i.usageNotes && <p className="max-w-[68ch]">{i.usageNotes}</p>}
              {i.notes && (
                <p className="max-w-[68ch]">
                  <span className="text-mute">Your notes: </span>
                  {i.notes}
                </p>
              )}
            </section>
          )}

          <section className="m-box p-4">
            <h3 className="text-[14px] font-medium text-bright">Used in</h3>
            <div className="-mx-4 -mb-3">
              <UsedIn used={used} material={i} library={library} loading={usedLoading} />
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-3">
          <section className="m-box p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-bright">Suppliers and prices</h3>
              {canEdit && (
                <button type="button" onClick={() => onEdit("inventory")} className="text-[11.5px] font-medium text-jade hover:underline">
                  {i.suppliers.length ? "Update prices" : "Add supplier"}
                </button>
              )}
            </div>
            {i.suppliers.length === 0 ? (
              <p className="text-[12px] text-mute">No supplier yet.</p>
            ) : (
              <ul className="divide-y divide-ink-800 text-[12.5px]">
                {i.suppliers.map((o, k) => {
                  const each = perGram(o);
                  return (
                    <li key={k} className="flex items-start justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2">
                          {o.url && /^https?:/i.test(o.url) ? (
                            <a href={o.url} target="_blank" rel="noopener noreferrer" className="truncate text-bright underline-offset-2 hover:underline">
                              {o.name || "Unnamed supplier"} <span aria-hidden>↗</span>
                            </a>
                          ) : (
                            <span className="truncate text-bright">{o.name || "Unnamed supplier"}</span>
                          )}
                          {o === preferred && i.suppliers.length > 1 && <span className="text-[11px] text-jade">Primary</span>}
                        </div>
                        {o.leadTimeDays ? <div className="text-[11.5px] text-mute">Arrives in {o.leadTimeDays} days</div> : null}
                      </div>
                      <div className="num shrink-0 text-right">
                        <div className="text-bright">{each > 0 ? `${costMoney(each, 0, { decimals: 2 })}/g` : "No price"}</div>
                        {each > 0 && (o.sourceAmount ?? 0) > 0 && (
                          <div data-money className="text-[11.5px] text-mute">
                            {o.sourceAmount} {o.sourceCurrency || "AED"} / {o.packSizeG || 1} g
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="m-ledger mt-1">
              <Line label="Kept in">{i.organLocation}</Line>
              <Line label="Lot">{i.lotNumber && <span className="num">{i.lotNumber}</span>}</Line>
              <Line label="Expires">{i.expiryDate && <span className={`num ${isExpired ? "text-danger" : ""}`}>{i.expiryDate}</span>}</Line>
              <Line label="Last used">{used?.lastUsed && <span className="num">{used.lastUsed}</span>}</Line>
            </div>
            {audit && <p className="mt-2 text-[11px] text-mute">{audit}</p>}
          </section>

          <DilutionBottles material={i} />

          <section className="m-box p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-bright">Safety and data</h3>
              {canEdit && (
                <button type="button" onClick={() => onEdit("safety")} className="text-[11.5px] font-medium text-jade hover:underline">
                  Edit
                </button>
              )}
            </div>
            {i.safetyNotes && <p className="mb-2 text-[12px] leading-relaxed text-dim">{i.safetyNotes}</p>}
            <div className="m-ledger">
              <Line label="CAS">{i.cas ? <span className="num">{i.cas}</span> : <span className="text-warn">Missing</span>}</Line>
              <Line label="Allergens">
                {allergens.length ? <span className={allergens.some((a) => a.banned) ? "text-danger" : "text-warn"}>{allergens.map((a) => a.name).join(", ")}</span> : null}
              </Line>
              <Line label="Max skin use">{spec.skinLimit != null && <span className="num">{trim(spec.skinLimit)} %</span>}</Line>
              <Line label="Type">{labelize(i.type)}</Line>
              <Line label="Appearance">{i.colour || (spec.form && labelize(spec.form))}</Line>
              <Line label="Dissolves in">{i.solubility}</Line>
              <Line label="Flash point">
                {spec.flashC != null && <span className={`num ${spec.flashC < 60 ? "text-warn" : ""}`}>{trim(spec.flashC)} °C</span>}
              </Line>
              <Line label="Specific gravity">{spec.sg != null && <span className="num">{trim(spec.sg)}</span>}</Line>
              <Line label="Refractive index">{spec.ri != null && <span className="num">{trim(spec.ri)}</span>}</Line>
              <Line label="FEMA">{spec.fema && <span className="num">{spec.fema}</span>}</Line>
            </div>
            {spec.sdsUrl && (
              <a href={spec.sdsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[11.5px] font-medium text-jade hover:underline">
                Open safety data sheet
              </a>
            )}
          </section>
        </div>
      </div>
    </>
  ) : viewTab === "ledger" ? (
    <div className="space-y-3">
      {/* Top inventory status telemetry */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="m-box p-2.5">
          <span className="m-cap num text-[11px] text-mute block">Current on-hand</span>
          <span className="mt-1 text-[18px] font-normal tabular-nums text-bright block">
            {effectiveOwned ? grams(effectiveStock) : "Wishlist"}
          </span>
          <span className="text-[11px] text-mute block">
            Reorder at {grams(i.reorderG)}
          </span>
        </div>
        <div className="m-box p-2.5">
          <span className="m-cap num text-[11px] text-mute block">Total movements</span>
          <span className="mt-1 text-[18px] font-normal tabular-nums text-bright block">
            {transactions.length}
          </span>
          <span className="text-[11px] text-mute block">Logged transactions</span>
        </div>
        <div className="m-box p-2.5">
          <span className="m-cap num text-[11px] text-mute block">Active lot / batch</span>
          <span className="mt-1 text-[18px] font-normal tabular-nums text-bright font-mono truncate block">
            {i.lotNumber || "—"}
          </span>
          <span className="text-[11px] text-mute block">
            {i.expiryDate ? `Exp: ${i.expiryDate}` : "No expiry date"}
          </span>
        </div>
        <div className="m-box p-2.5">
          <span className="m-cap num text-[11px] text-mute block">Unit price basis</span>
          <span className="mt-1 text-[18px] font-normal tabular-nums text-bright block">
            {costPerG > 0 ? `${costMoney(costPerG, 0)}/g` : "—"}
          </span>
          <span className="text-[11px] text-mute block truncate" title={preferred?.name || i.supplier || "—"}>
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
            <span className="text-[11px] text-mute">Updates shelf balance and logs audit trail</span>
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
            <Button type="submit" disabled={adjusting || !adjustDelta}>
              {adjusting ? "Applying…" : "Apply Adjustment"}
            </Button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      <div className="rounded border border-ink-700 bg-ink-900/40 overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-800 px-3 py-2 bg-ink-900/80">
          <span className="text-[11px] font-semibold text-bright">Stock Movement Audit Trail</span>
          <span className="text-[11px] text-mute font-mono">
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
              <thead className="sticky top-0 bg-ink-950 text-[11px] text-mute font-mono border-b border-ink-800">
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
                      <td className="px-3 py-2 text-mute font-mono text-[11px]">
                        {dateStr}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium font-mono ${
                            t.type === "delivery"
                              ? "bg-jade-muted text-jade border border-jade-dim"
                              : t.type === "batch_draw" || t.type === "bottling_draw"
                              ? "bg-warn/10 text-warn border border-warn/30"
                              : t.type === "reversal"
                              ? "bg-top/10 text-top border border-top/30"
                              : t.type === "correction"
                              ? "bg-jade/10 text-jade border border-jade/30"
                              : "bg-jade/10 text-jade border border-jade/30"
                          }`}
                        >
                          {t.type.replace(/_/g, " ")}
                        </span>
                        {t.dilution != null && <span className="num ml-1.5 text-[11px] text-dim">{t.dilution}% bottle</span>}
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
                      <td className="min-w-[150px] px-3 py-2 text-dim">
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
      </div>
    </div>
  );
}

/**
 * A saved material opens as information. Editing is a deliberate act, not the
 * default state of a record you only wanted to look at.
 */
type Mode = "view" | "edit";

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
  const can = useCan();
  const canEdit = can("materials", "edit");
  /** What the last save here wrote. The window stays open, so it has to move on from the record it was opened with. */
  const [saved, setSaved] = useState<Ingredient | null>(null);
  const opened = saved ?? material;
  /** The library is refreshed after every change, so its copy wins unless a save here is newer. */
  const listed = opened && library.find((m) => m.id === opened.id);
  const i = listed && !(saved && new Date(listed.updatedAt) < new Date(saved.updatedAt)) ? listed : opened;
  // A new material has nothing to view, so it opens ready to fill in.
  const [mode, setMode] = useState<Mode>(material && !(shoppingMode && canEdit) ? "view" : "edit");
  const editor = useMaterialEditor(material, defaultTab === "purchasing" ? "inventory" : "identity");
  const photo = useMaterialPhoto(i?.id ?? null, open);
  const nameRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  /** True once this material has been edited, so focus knows where to return. */
  const cameFromEdit = useRef(false);
  const [used, setUsed] = useState<VisibleUse | null>(null);
  const [usedLoading, setUsedLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Where the user was heading when unsaved changes stopped them. */
  const [leaving, setLeaving] = useState<"close" | "view" | null>(null);
  /** What still doses this material, when a delete was refused. */
  const [blocked, setBlocked] = useState<{ formulas: string[]; accords: string[]; hidden: VisibleUse["hidden"] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const editing = mode === "edit";
  /** The live record a deleted one was replaced by, if there is one. */
  const liveCopy = i ? liveCopyOf(i, library) : null;
  const dirtyCount = editor.dirty.size + (photo.changed ? 1 : 0);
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
    photo.reset();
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
    photo.reset();
    setMode("view");
  }

  /** Closing or cancelling over unsaved work asks first; otherwise it just goes. */
  function leave(to: "close" | "view") {
    if (hasUnsaved) setLeaving(to);
    else discard(to);
  }

  const findPhoto = () =>
    photo.find(editor.draft.suppliers.map((o) => o.url ?? ""), `${editor.draft.name} ${editor.draft.synonym}`);

  /** The details first, then a photo when there is none yet, so a shop is not asked for both at once. */
  async function find(name?: string, hint?: string, m?: Ingredient) {
    await editor.enrich.run(name, hint, m?.suppliers);
    if (photo.current || photo.found) return;
    if (m) await photo.find(m.suppliers.map((o) => o.url ?? ""), `${m.name} ${m.synonym ?? ""}`);
    else await findPhoto();
  }

  async function save() {
    if (saving || !editor.checkForSave()) return;
    const sent = editor.draft;
    setSaving(true);
    setSaveError(null);
    try {
      // A new photo alone leaves the material itself as it is.
      const res = i && editor.dirty.size === 0 ? { ok: true as const, saved: i } : await saveIngredient(toFormData(sent, i?.id ?? null, i ? editor.opened : undefined));
      if (!res.ok) return setSaveError(res.error);
      const record = res.saved;
      setSaved(record);
      editor.saved(record, sent);
      await photo.commit(record.id).catch(() => setSaveError("The details are saved, but the photo is not. Save again to retry it."));
    } catch {
      setSaveError("Not saved. The server did not accept the change. Check your connection and save again.");
    } finally {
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
  ) : saved ? (
    <span role="status" className="text-[11px] font-medium text-ok">✓ Saved</span>
  ) : (
    <span className="text-[11px] text-mute">{i ? "No changes" : "Nothing entered yet"}</span>
  );

  return (
    <Modal
      open={open}
      onClose={() => leave("close")}
      width="wide"
      steady
      eyebrow={i ? [i.cas ? `CAS ${i.cas}` : null, labelize(i.family)].filter(Boolean).join(" · ") : undefined}
      title={
        i ? i.name : "New material"
      }
      icon={i && <FamilyTile family={i.family} />}
      subtitle={
        i
          ? <span className="line-clamp-1" title={[i.maker, i.origin].filter(Boolean).join(" · ")}>{[i.maker, i.origin].filter(Boolean).join(" · ")}</span>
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
            <Button type="button" className="ml-auto" onClick={onClose}>
              Close
            </Button>
            {canEdit && (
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
            )}
          </div>
        ) : leaving ? (
          <div key="discard-actions" role="alertdialog" aria-label="Unsaved changes" className="contents">
            <span className="mr-1 text-[11px] font-medium text-bright">
              Discard unsaved changes in {dirtyCount} {dirtyCount === 1 ? "field" : "fields"}?
            </span>
            <Button type="button" variant="danger" onClick={() => discard(leaving)}>
              Discard changes
            </Button>
            <Button type="button" className="ml-auto" autoFocus onClick={() => setLeaving(null)}>
              Keep editing
            </Button>
          </div>
        ) : (
          <div key="edit-actions" className="contents">
            {/* Deleting lives in edit mode: looking at a material should not
                put a destructive action under the cursor. */}
            {i && can("materials", "full") && (
              <Button
                type="button"
                variant="danger"
                disabled={deleting || saving}
                onClick={() => setDeleteConfirmOpen(true)}
                >
                {deleting ? "Checking…" : "Remove from library"}
              </Button>
            )}
            {status}
            <Button type="button" className="ml-auto" onClick={() => leave(i ? "view" : "close")} disabled={saving}>
              {saved && dirtyCount === 0 ? "Done" : "Cancel"}
            </Button>
            <Button
              type="submit"
              form="material-form"
              variant="primary"
              disabled={saving || (!!i && dirtyCount === 0)}
            >
              {saving ? "Saving…" : saved && dirtyCount === 0 && !saveError ? "Saved" : i ? "Save changes" : "Create material"}
            </Button>
          </div>
        )
      }
    >
      {i?.deletedAt && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-warn/30 bg-warn/10 px-4 py-2.5">
          <p className="text-[11px] text-warn">
            This material is not in your library. It was removed on {new Date(i.deletedAt).toLocaleDateString()}; formulas
            and accords that use it keep all of its details{canEdit && ", and changes saved here apply to it as it is"}.
            {liveCopy && canEdit && (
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
          <MaterialView
            i={i}
            library={library}
            used={used}
            usedLoading={usedLoading}
            rates={rates}
            photo={photo}
            onFindPhoto={() => {
              startEditing();
              void photo.find(i.suppliers.map((o) => o.url ?? ""), `${i.name} ${i.synonym ?? ""}`);
            }}
            onEdit={startEditing}
            onEnrich={() => {
              startEditing();
              void find(i.name, i.synonym ?? "", i);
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
                <p className="mt-1 text-[11px] text-dim">
                  <span className="text-mute">Formulas:</span> {blocked.formulas.join(", ")}
                </p>
              )}
              {blocked.accords.length > 0 && (
                <p className="mt-0.5 text-[11px] text-dim">
                  <span className="text-mute">Accords:</span> {blocked.accords.join(", ")}
                </p>
              )}
              {blocked.hidden.formulas + blocked.hidden.accords > 0 && (
                <p className="mt-0.5 text-[11px] text-dim">
                  <span className="text-mute">Not shown to you:</span> {[blocked.hidden.formulas && `${blocked.hidden.formulas} ${blocked.hidden.formulas === 1 ? "formula" : "formulas"}`, blocked.hidden.accords && `${blocked.hidden.accords} ${blocked.hidden.accords === 1 ? "accord" : "accords"}`].filter(Boolean).join(", ")}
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
            <p role="alert" className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-[11px] text-danger">
              {saveError}
            </p>
          )}

          <MaterialEditor
            photo={photo}
            onFind={() => void find()}
            onFindPhoto={() => void findPhoto()}
            editor={editor}
            material={i}
            library={library}
            used={used}
            usedLoading={usedLoading}
            rates={rates}
            nameRef={nameRef}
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
