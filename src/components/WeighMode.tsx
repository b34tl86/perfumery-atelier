"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Modal } from "./Modal";
import { Button, Empty, NoteTag } from "./ui";
import { grams, n1, n2 } from "@/lib/format";
import { useBenchPrefs } from "./bench-prefs";
import { recordWeighBatch } from "@/app/actions";

/** One thing to weigh, in the order it will be weighed. */
export interface WeighLine {
  key: string;
  name: string;
  /** "top" | "heart" | "base" for a material, null for an accord. */
  note: string | null;
  isAccord: boolean;
  dilution: number | null;
  targetG: number;
  refId?: string;
  kind?: "ingredient" | "accord";
}

const NOTE_ORDER: Record<string, number> = { base: 0, heart: 1, top: 2 };

/**
 * Compounding at the scale.
 *
 * A perfumer weighs into one vessel without taring between additions, so the
 * number that matters is not the dose but the reading the balance should show
 * once the dose is in. Every line carries both, and the running total follows
 * what was *actually* weighed rather than what was asked for — an overdose
 * two lines back has to move every target after it.
 */
export function WeighMode({
  open,
  onClose,
  lines,
  batchSize,
  formulaName,
  formulaId,
  recordHref,
  onRescale,
}: {
  open: boolean;
  onClose: () => void;
  lines: WeighLine[];
  batchSize: number;
  formulaName: string;
  formulaId?: string;
  recordHref: string;
  /** Grows the whole batch so an overdosed line becomes correct in ratio. */
  onRescale: (nextBatchSize: number) => void;
}) {
  // The balance's precision, from Settings. Stock is still kept to the milligram.
  const { weighDecimals } = useBenchPrefs();
  const g = (v: number) => grams(v, weighDecimals);
  const [order, setOrder] = useState<"note" | "weight">("note");
  const [doneKeys, setDoneKeys] = useState<Set<string>>(new Set());
  /** Actual balance readings, keyed by line; absent means "as asked". */
  const [actual, setActual] = useState<Record<string, number>>({});

  const ordered = useMemo(() => {
    const copy = [...lines];
    if (order === "weight") copy.sort((a, b) => b.targetG - a.targetG);
    else
      copy.sort(
        (a, b) =>
          (NOTE_ORDER[a.note ?? ""] ?? 3) - (NOTE_ORDER[b.note ?? ""] ?? 3) ||
          b.targetG - a.targetG,
      );
    return copy;
  }, [lines, order]);

  /* The cumulative column is what the balance should read, so it accumulates
     actual weights where they were entered and targets everywhere else. */
  const rows = useMemo(() => {
    let before = 0;
    return ordered.map((l) => {
      const weighed = actual[l.key] ?? l.targetG;
      const row = { ...l, before, after: before + weighed, weighed };
      before += weighed;
      return row;
    });
  }, [ordered, actual]);

  const totalWeighed = rows.reduce((s, r) => s + (doneKeys.has(r.key) ? r.weighed : 0), 0);
  const done = doneKeys.size;
  const complete = done === rows.length && rows.length > 0;

  /** The worst overdose, and what the batch would have to become to match it. */
  const slip = useMemo(() => {
    let worst: { name: string; factor: number; key: string } | null = null;
    for (const r of rows) {
      if (!r.targetG || r.weighed <= r.targetG + 1e-9) continue;
      const factor = r.weighed / r.targetG;
      if (!worst || factor > worst.factor) worst = { name: r.name, factor, key: r.key };
    }
    return worst;
  }, [rows]);

  const toggle = (key: string) =>
    setDoneKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function reset() {
    setDoneKeys(new Set());
    setActual({});
  }

  const [recordingOpen, setRecordingOpen] = useState(false);
  const [batchCode, setBatchCode] = useState("");
  const [deductStock, setDeductStock] = useState(true);
  const [batchNotes, setBatchNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [recordSuccess, setRecordSuccess] = useState<{ batchId: string; batchCode: string } | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  const defaultBatchCode = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return `B-${today}-01`;
  }, []);

  function openRecordDialog() {
    setBatchCode(defaultBatchCode);
    setBatchNotes(`Weighed at scale bench. Target: ${g(batchSize)}, Weighed: ${g(totalWeighed)}`);
    setRecordError(null);
    setRecordSuccess(null);
    setRecordingOpen(true);
  }

  async function handleRecordBatch() {
    if (!formulaId) return;
    setSubmitting(true);
    setRecordError(null);

    try {
      const readings = rows.map((r) => ({
        refId: r.refId ?? r.key.split("-")[0],
        kind: (r.kind ?? (r.isAccord ? "accord" : "ingredient")) as "ingredient" | "accord",
        dilution: r.dilution,
        targetG: r.targetG,
        actualG: r.weighed,
      }));

      const res = await recordWeighBatch({
        formulaId,
        batchCode: batchCode.trim() || defaultBatchCode,
        targetG: batchSize,
        actualG: totalWeighed,
        skipStock: !deductStock,
        notes: batchNotes.trim(),
        readings,
      });

      if (res.ok && res.batchId) {
        setRecordSuccess({ batchId: res.batchId, batchCode: res.batchCode ?? batchCode });
      } else {
        setRecordError(res.error || "Failed to record production batch.");
      }
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : "Error recording batch.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        width="md"
        title={`Weighing — ${formulaName}`}
        subtitle={`${n1(batchSize)} g batch · ${done} of ${rows.length} lines · ${g(totalWeighed)} in the vessel`}
        footer={
          <div key="weigh-actions" className="contents">
            {formulaId ? (
              <Button
                type="button"
                variant="primary"
                onClick={openRecordDialog}
                disabled={!complete}
              >
                {complete ? "Finish & Record Batch" : `${rows.length - done} left to weigh`}
              </Button>
            ) : (
              <Link href={recordHref} className="contents">
                <Button type="button" variant="primary" disabled={!complete}>
                  {complete ? "Record as production batch" : `${rows.length - done} left to weigh`}
                </Button>
              </Link>
            )}
            <Button type="button" onClick={reset} disabled={done === 0 && Object.keys(actual).length === 0}>
              Start over
            </Button>
            <span className="ml-auto">
              <Button type="button" onClick={onClose}>
                Close
              </Button>
            </span>
          </div>
        }
      >
      {/* Sort controls — buttons are self-labelling, no uppercase eyebrow needed */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-4 py-2.5">
        <span className="text-[11px] font-medium text-mute">Sort:</span>
        <Button onClick={() => setOrder("note")} variant={order === "note" ? "primary" : "default"}>
          Base → top
        </Button>
        <Button
          onClick={() => setOrder("weight")}
          variant={order === "weight" ? "primary" : "default"}
        >
          Heaviest first
        </Button>
        <span className="ml-auto max-w-[200px] text-right text-[11px] text-mute">
          Tick each line as it goes in. Type the balance reading if it overshot.
        </span>
      </div>

      {slip && (
        <div className="border-b border-warn/30 bg-warn/10 px-4 py-2.5">
          <p className="text-[11px] text-warn">
            {slip.name} went in at {(slip.factor * 100 - 100).toFixed(0)}% over. The batch can
            grow to match it instead of being thrown away — every other line scales with it.
          </p>
          <div className="mt-1.5">
            <Button
              onClick={() => {
                onRescale(Number((batchSize * slip.factor).toFixed(3)));
                setActual((a) => {
                  const next = { ...a };
                  delete next[slip.key];
                  return next;
                });
              }}
            >
              Re-scale batch to {n2(batchSize * slip.factor)} g
            </Button>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <Empty>Nothing to weigh.</Empty>
      ) : (
        <div className="flex flex-col">
          {/* ── Column header ── */}
          <div className="sticky top-0 z-10 flex items-center border-b border-ink-800 bg-ink-950/95 px-4 py-2 backdrop-blur-sm shadow-sm">
            {/* checkbox spacer */}
            <div className="w-5 shrink-0" />
            {/* material name */}
            <div className="min-w-0 flex-1 pl-3 text-[11px] font-medium text-mute">Material</div>
            {/* target — fixed width that fits "Target (g)" on one line */}
            <div className="w-20 shrink-0 text-right text-[11px] font-medium text-mute whitespace-nowrap">
              Target (g)
            </div>
            {/* actual — fixed width */}
            <div className="w-20 shrink-0 text-right text-[11px] font-medium text-mute whitespace-nowrap">
              Actual (g)
            </div>
          </div>

          {/* ── Rows ── */}
          <ul className="divide-y divide-ink-800">
            {rows.map((r) => {
              const ticked = doneKeys.has(r.key);
              return (
                <li
                  key={r.key}
                  className={`flex items-center gap-3 px-4 py-3 ${
                    ticked ? "bg-ink-850/60" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={ticked}
                    onChange={() => toggle(r.key)}
                    aria-label={`Weighed ${r.name}`}
                    className="h-5 w-5 shrink-0 cursor-pointer accent-jade"
                  />

                  {/* Material info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[13px] font-medium ${
                          ticked ? "text-mute line-through" : "text-bright"
                        }`}
                      >
                        {r.name}
                      </span>
                      {r.isAccord && (
                        <span className="rounded border border-jade-dim bg-jade-muted px-1 text-[9px] uppercase text-jade font-medium">
                          acc
                        </span>
                      )}
                      {r.note && <NoteTag note={r.note} />}
                      {r.dilution != null && r.dilution < 100 && (
                        <span className="num text-[10px] text-mute">{n1(r.dilution)}%</span>
                      )}
                    </div>
                    <div className="num mt-0.5 text-[10px] text-mute">
                      balance {n2(r.before)} g →{" "}
                      <span className="text-dim">{n2(r.after)} g</span>
                    </div>
                  </div>

                  {/* Target weight — primary action number, jade accent */}
                  <div className="w-20 shrink-0 text-right">
                    <div
                      className={`num text-[15px] font-medium leading-none ${
                        ticked ? "text-mute" : "text-jade"
                      }`}
                    >
                      {g(r.targetG)}
                    </div>
                  </div>

                  {/* Actual weight input */}
                  <div className="w-20 shrink-0">
                    <input
                      type="number"
                      step="0.001"
                      value={actual[r.key] ?? ""}
                      placeholder="—"
                      onChange={(e) =>
                        setActual((a) => {
                          const next = { ...a };
                          if (e.target.value === "") delete next[r.key];
                          else next[r.key] = Number(e.target.value);
                          return next;
                        })
                      }
                      aria-label={`Actual grams weighed for ${r.name}`}
                      className="num w-full bg-transparent text-right text-[15px] font-medium text-bright outline-none placeholder:text-mute/30 focus:text-jade [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      </Modal>

      {/* Record Production Batch Completion Modal */}
      <Modal
        open={recordingOpen}
        onClose={() => {
          if (!submitting) {
            setRecordingOpen(false);
            if (recordSuccess) onClose();
          }
        }}
        width="md"
        title="Record Production Batch"
        subtitle={`Formula: ${formulaName}`}
        footer={
          recordSuccess ? (
            <div key="record-success-actions" className="flex items-center justify-between w-full">
              <Link href="/production" className="contents">
                <Button type="button" variant="primary">
                  View in Production Log
                </Button>
              </Link>
              <Button
                type="button"
                onClick={() => {
                  setRecordingOpen(false);
                  onClose();
                }}
              >
                Done
              </Button>
            </div>
          ) : (
            <div key="record-confirm-actions" className="flex items-center justify-between w-full">
              <Button
                type="button"
                onClick={() => setRecordingOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleRecordBatch}
                disabled={submitting}
              >
                {submitting ? "Recording…" : "Confirm & Save Batch"}
              </Button>
            </div>
          )
        }
      >
        <div className="p-4 space-y-4">
          {recordSuccess ? (
            <div className="rounded border border-jade-dim bg-jade-muted/40 p-4 text-center space-y-2">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-jade text-ink-950 font-bold text-lg">
                ✓
              </div>
              <h4 className="text-base font-semibold text-bright">
                Batch {recordSuccess.batchCode} Recorded
              </h4>
              <p className="text-xs text-dim max-w-sm mx-auto">
                {deductStock
                  ? "The batch has been logged and corresponding raw materials were deducted from inventory stock ledger."
                  : "The batch has been logged. Inventory stock deduction was skipped as requested."}
              </p>
            </div>
          ) : (
            <>
              {/* Telemetry card: Target vs Weighed */}
              <div className="grid grid-cols-3 gap-2 rounded border border-ink-700 bg-ink-900/50 p-3 text-center">
                <div>
                  <div className="text-[10px] text-mute uppercase font-mono">Target Compound</div>
                  <div className="num mt-1 text-sm font-semibold text-bright">{g(batchSize)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-mute uppercase font-mono">Actual Weighed</div>
                  <div className="num mt-1 text-sm font-semibold text-jade">{g(totalWeighed)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-mute uppercase font-mono">Variance</div>
                  <div
                    className={`num mt-1 text-sm font-semibold ${
                      Math.abs(totalWeighed - batchSize) < 0.05
                        ? "text-bright"
                        : totalWeighed > batchSize
                        ? "text-warn"
                        : "text-dim"
                    }`}
                  >
                    {totalWeighed - batchSize >= 0 ? "+" : ""}
                    {g(totalWeighed - batchSize)}
                    <span className="text-[10px] font-normal text-mute block">
                      {(((totalWeighed - batchSize) / (batchSize || 1)) * 100).toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Batch Code Field */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-bright flex items-center justify-between">
                  <span>Batch code / Lot ID</span>
                  <span className="text-[10px] text-mute font-mono">Unique reference</span>
                </label>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  placeholder={defaultBatchCode}
                  className="w-full rounded border border-ink-700 bg-ink-900 px-3 py-1.5 font-mono text-xs text-bright focus:border-jade outline-none"
                />
              </div>

              {/* Deduct Stock Toggle (Enabled by default as requested!) */}
              <div className="rounded border border-ink-700 bg-ink-900/40 p-3 space-y-1">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deductStock}
                    onChange={(e) => setDeductStock(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-ink-600 bg-ink-800 text-jade accent-jade"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-medium text-bright block">
                      Deduct from inventory stock
                    </span>
                    <span className="text-[11px] text-mute leading-snug block">
                      Automatically draw neat materials from shelf inventory and log to the stock ledger.
                      Uncheck to perform a scale dry-run without affecting inventory.
                    </span>
                  </div>
                </label>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-bright block">Compounding notes</label>
                <textarea
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-bright focus:border-jade outline-none resize-none"
                  placeholder="Vessel, compounding observations, ambient humidity/temp..."
                />
              </div>

              {/* Quick preview of lines weighed */}
              <div className="rounded border border-ink-850 bg-ink-950/60 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-mute font-mono uppercase">
                  <span>Weighed components ({rows.length})</span>
                  <span>{deductStock ? "Neat draw" : "Solution weighed"}</span>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {rows.map((r) => {
                    const neat = ((r.weighed * (r.dilution ?? 100)) / 100);
                    return (
                      <div key={r.key} className="flex items-center justify-between text-[11px]">
                        <span className="text-dim truncate max-w-[200px]" title={r.name}>
                          {r.name}
                        </span>
                        <span className="num font-mono text-bright">
                          {deductStock ? g(neat) : g(r.weighed)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {recordError && (
                <div className="rounded border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger">
                  {recordError}
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

