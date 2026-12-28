"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Modal } from "./Modal";
import { Button, Empty, NoteTag } from "./ui";
import { grams, n1, n2 } from "@/lib/format";
import { useBenchPrefs, useCan } from "./bench-prefs";
import { recordWeighBatch } from "@/app/actions";
import type { Accord, Ingredient } from "@/db/schema";
import { batchIfra } from "@/lib/batchIfra";
import { weighedComponents } from "@/lib/batchRecord";
import { analyseFormula } from "@/lib/calc";
import { IfraCheck } from "./IfraCheck";
import { gramsIn, loadProgress, makeProgress, restoreProgress, sameGrams, scaleUp, storeProgress, type WeighProgress } from "@/lib/weighProgress";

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

/** "today at 14:05", or the date for anything older. */
const savedWhen = (at: number) => {
  const d = new Date(at);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? `today at ${time}` : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} at ${time}`;
};

const NOTE_ORDER: Record<string, number> = { base: 0, heart: 1, top: 2 };

interface WeighModeProps {
  open: boolean;
  onClose: () => void;
  lines: WeighLine[];
  batchSize: number;
  formulaName: string;
  formulaId?: string;
  /** What the progress is saved under in this browser: one weigh per formula or accord. */
  saveId: string;
  recordHref: string;
  /** What the IFRA limits are checked with before a batch is recorded, at the strength it is to be bottled at. */
  limits?: { ingredients: Ingredient[]; accords: Accord[]; concentration: number };
  /** Grows the whole batch so an overdosed line becomes correct in ratio. */
  onRescale: (nextBatchSize: number) => void;
}

/** Mounted only while open, so each opening starts from what was saved. */
export function WeighMode(props: WeighModeProps) {
  return props.open ? <WeighSession {...props} /> : null;
}

/** Keeps the screen on while mounted. True while the browser is holding it. */
function useScreenAwake() {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const hold = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (gone) return void next.release();
        lock = next;
        next.addEventListener("release", () => !gone && setAwake(false));
        setAwake(true);
      } catch {
        /* Unsupported, not https, or refused on low battery: the screen sleeps as usual. */
      }
    };
    void hold();
    // The browser lets go whenever the tab is hidden, so ask again on return.
    document.addEventListener("visibilitychange", hold);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);
  return awake;
}

/**
 * Compounding at the scale.
 *
 * A perfumer weighs into one vessel without taring between additions, so the
 * number that matters is not the dose but the reading the balance should show
 * once the dose is in. Every line carries both, and the running total follows
 * what was *actually* weighed rather than what was asked for — an overdose
 * two lines back has to move every target after it.
 */
function WeighSession({
  open,
  onClose,
  lines,
  batchSize,
  formulaName,
  formulaId,
  saveId,
  recordHref,
  limits,
  onRescale,
}: WeighModeProps) {
  // The balance's precision, from Settings. Stock is still kept to the milligram.
  const { weighDecimals } = useBenchPrefs();
  const canRecord = useCan()("production", "edit");
  const g = (v: number) => grams(v, weighDecimals);
  const [order, setOrder] = useState<"note" | "weight">("note");
  const awake = useScreenAwake();

  const [saved] = useState(() => loadProgress(saveId));
  /** A saved weigh at another batch size: resumed or discarded before anything else, never mixed. */
  const [pending, setPending] = useState(saved && !sameGrams(saved.batchSize, batchSize) ? saved : null);
  const [start] = useState(() => (saved && !pending ? restoreProgress(saved, lines) : null));
  const [doneKeys, setDoneKeys] = useState<Set<string>>(start?.doneKeys ?? new Set());
  /** Grams that actually went in, keyed by line; absent means "as asked". */
  const [actual, setActual] = useState<Record<string, number>>(start?.actual ?? {});
  /** Grams already in for a line the batch has since outgrown: it needs topping up. */
  const [partial, setPartial] = useState<Record<string, number>>(start?.partial ?? {});
  /** What was picked up from last time, until the weigh is started over. */
  const [resumed, setResumed] = useState<{ savedAt: number; lost: number } | null>(
    saved && start ? { savedAt: saved.savedAt, lost: start.lost } : null,
  );
  const [saveFailed, setSaveFailed] = useState(false);

  /** Every change goes through here, so what is on screen is what is saved. */
  function update(done: Set<string>, grams: Record<string, number>, topUp = partial, at = { batchSize, lines }) {
    setDoneKeys(done);
    setActual(grams);
    setPartial(topUp);
    setSaveFailed(!storeProgress(saveId, makeProgress(at.lines, at.batchSize, done, grams, topUp)));
  }

  function resume(p: WeighProgress) {
    // The lines are still at this page's size; bring them to the saved one before comparing.
    const factor = p.batchSize / (batchSize || 1);
    const r = restoreProgress(p, lines.map((l) => ({ ...l, targetG: l.targetG * factor })));
    onRescale(p.batchSize);
    setDoneKeys(r.doneKeys);
    setActual(r.actual);
    setPartial(r.partial);
    setResumed({ savedAt: p.savedAt, lost: r.lost });
    setPending(null);
  }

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

  const weighedOf = (l: WeighLine) => actual[l.key] ?? l.targetG;
  const totalWeighed = ordered.reduce((s, l) => s + (doneKeys.has(l.key) ? weighedOf(l) : (partial[l.key] ?? 0)), 0);

  /* The reading is what the balance should show, so it counts actual weights
     where they were entered. Lines still to weigh build on what is already
     ticked, so ticking out of order never puts a reading wrong. */
  let inVessel = 0;
  let ahead = totalWeighed;
  const rows = ordered.map((l) => {
    const weighed = weighedOf(l);
    const before = doneKeys.has(l.key) ? inVessel : ahead;
    const already = doneKeys.has(l.key) ? 0 : (partial[l.key] ?? 0);
    const adding = weighed - already;
    if (doneKeys.has(l.key)) inVessel += adding;
    else ahead += adding;
    return { ...l, before, after: before + adding, weighed, already, adding };
  });
  const next = rows.find((r) => !doneKeys.has(r.key));

  const done = doneKeys.size;
  const complete = done === rows.length && rows.length > 0;

  /** The worst overdose, and what the batch would have to become to match it. */
  const slip = rows
    .filter((r) => r.targetG > 0 && r.weighed > r.targetG + 1e-9)
    .map((r) => ({ name: r.name, key: r.key, factor: r.weighed / r.targetG }))
    .reduce<{ name: string; key: string; factor: number } | null>((a, b) => (a && a.factor >= b.factor ? a : b), null);

  function toggle(key: string) {
    const nextDone = new Set(doneKeys);
    if (!nextDone.delete(key)) nextDone.add(key);
    update(nextDone, actual);
  }

  function reset() {
    if (totalWeighed > 0 && !confirm(`Clear this weigh? ${g(totalWeighed)} is marked as in the vessel.`)) return;
    update(new Set(), {}, {});
    setResumed(null);
  }

  const [recordingOpen, setRecordingOpen] = useState(false);
  const [overLimitOk, setOverLimitOk] = useState(false);
  /** The server found it over a limit when this screen had not. */
  const [asked, setAsked] = useState(false);
  const readings = rows.map((r) => ({
    refId: r.refId ?? r.key.split("-")[0],
    kind: (r.kind ?? (r.isAccord ? "accord" : "ingredient")) as "ingredient" | "accord",
    dilution: r.dilution,
    targetG: r.targetG,
    actualG: r.weighed,
  }));
  const weighed = recordingOpen && limits ? analyseFormula(weighedComponents(readings), limits.ingredients, limits.accords, { concentration: limits.concentration }) : null;
  const unconfirmed = !overLimitOk && (asked || (!!weighed && batchIfra(weighed).over.length > 0));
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
    setOverLimitOk(false);
    setAsked(false);
    setRecordingOpen(true);
  }

  async function handleRecordBatch() {
    if (!formulaId) return;
    setSubmitting(true);
    setRecordError(null);

    try {
      const res = await recordWeighBatch({
        formulaId,
        batchCode: batchCode.trim() || defaultBatchCode,
        targetG: batchSize,
        actualG: totalWeighed,
        skipStock: !deductStock,
        overLimitOk,
        notes: batchNotes.trim(),
        readings,
      });

      if (res.ok && res.batchId) {
        storeProgress(saveId, null); // Recorded: the next weigh starts clean.
        setRecordSuccess({ batchId: res.batchId, batchCode: res.batchCode ?? batchCode });
      } else {
        setRecordError(res.error || "Failed to record production batch.");
        if ("overLimit" in res) setAsked(true);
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
        maxHeight="max-h-[calc(100dvh-170px)]"
        title={`Weighing — ${formulaName}`}
        subtitle={`${n1(batchSize)} g batch · ${done} of ${rows.length} lines · ${g(totalWeighed)} in the vessel`}
        footer={
          <div key="weigh-actions" className="contents">
            <Button type="button" onClick={reset} disabled={!!pending || (done === 0 && Object.keys(actual).length === 0 && Object.keys(partial).length === 0)}>
              Start over
            </Button>
            <Button type="button" className="ml-auto" onClick={onClose}>
              Close
            </Button>
            {!canRecord ? null : formulaId ? (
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
          </div>
        }
      >
      {pending ? (
        <div className="space-y-4 px-4 py-6">
          <p className="text-[14px] text-bright">
            You have a {n1(pending.batchSize)} g batch part weighed, with {g(gramsIn(pending))} in the vessel,
            saved {savedWhen(pending.savedAt)}. The page is set to {n1(batchSize)} g.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="md" variant="primary" className="min-h-14" onClick={() => resume(pending)}>
              Resume the {n1(pending.batchSize)} g batch
            </Button>
            <Button
              type="button"
              size="md"
              className="min-h-14"
              onClick={() => {
                storeProgress(saveId, null);
                setPending(null);
              }}
            >
              Discard it and weigh {n1(batchSize)} g
            </Button>
          </div>
        </div>
      ) : (
      <>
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
        <span className="ml-auto max-w-[260px] text-right text-[11px] text-mute">
          Tap each line as it goes in. If one overshoots, type the grams that went in.
          {awake && " The screen stays on."}
        </span>
      </div>

      {resumed && (
        <p role="status" className="border-b border-ink-700 px-4 py-2.5 text-[12px] text-dim">
          Picked up where you left off, saved {savedWhen(resumed.savedAt)}.
          {resumed.lost > 0 && (
            <span className="text-warn">
              {" "}The formula has changed since: {resumed.lost} weighed {resumed.lost === 1 ? "line no longer matches and is" : "lines no longer match and are"} not
              counted, though still in the vessel.
            </span>
          )}
        </p>
      )}
      {saveFailed && (
        <p role="alert" className="border-b border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          This browser is not saving your progress. Keep this page open until the batch is recorded.
        </p>
      )}

      {slip && (
        <div className="border-b border-warn/30 bg-warn/10 px-4 py-2.5">
          <p className="text-[11px] text-warn">
            {slip.name} went in at {(slip.factor * 100 - 100).toFixed(0)}% over. The batch can
            grow to match it instead of being thrown away — every other line scales with it, and
            lines already in come back to be topped up.
          </p>
          <div className="mt-1.5">
            <Button
              onClick={() => {
                const size = Number((batchSize * slip.factor).toFixed(3));
                const s = scaleUp(slip.key, doneKeys, actual, partial, lines);
                onRescale(size);
                update(s.doneKeys, s.actual, s.partial, {
                  batchSize: size,
                  lines: lines.map((l) => ({ ...l, targetG: (l.targetG * size) / batchSize })),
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
          <div className="sticky top-0 z-10 border-b border-ink-700 bg-ink-900 shadow-sm">
          {/* ── The next line, readable from the scale ── */}
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1" aria-live="polite">
              <div className="truncate text-[14px] text-dim">
                {next ? (
                  <>
                    {next.already > 0 ? "Top up" : "Add"} <span className="num font-medium text-bright">{g(next.adding)}</span> of{" "}
                    <span className="font-display italic text-bright">{next.name}</span>
                  </>
                ) : (
                  "Everything is in"
                )}
              </div>
              <div className="num mt-1 whitespace-nowrap text-[32px] font-medium leading-none text-bright">
                {g(next ? next.after : totalWeighed)}
              </div>
              <div className="mt-1 text-[12px] text-mute">{next ? "balance should read" : "in the vessel"}</div>
            </div>
            {next && (
              <Button type="button" size="md" variant="primary" className="min-h-14 shrink-0 px-5" onClick={() => toggle(next.key)}>
                It&apos;s in
              </Button>
            )}
          </div>

          {/* ── Column header ── */}
          <div className="flex items-center border-t border-ink-800 px-4 py-2">
            {/* checkbox spacer */}
            <div className="w-7 shrink-0" />
            {/* material name */}
            <div className="min-w-0 flex-1 pl-3 text-[11px] font-medium text-mute">Material</div>
            {/* target — fixed width that fits "Target (g)" on one line */}
            <div className="hidden w-24 shrink-0 text-right text-[11px] font-medium text-mute whitespace-nowrap sm:block">
              Target (g)
            </div>
            {/* actual — fixed width */}
            <div className="ml-3 w-24 shrink-0 text-right text-[11px] font-medium text-mute whitespace-nowrap">
              Went in (g)
            </div>
          </div>
          </div>

          {/* ── Rows ── */}
          <ul className="divide-y divide-ink-800">
            {rows.map((r) => {
              const ticked = doneKeys.has(r.key);
              return (
                <li
                  key={r.key}
                  className={`flex items-center gap-3 px-4 ${
                    ticked ? "bg-ink-850/60" : r.key === next?.key ? "bg-jade-muted" : ""
                  }`}
                >
                  {/* The whole line is the control; only the typed weight sits outside it. */}
                  <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    checked={ticked}
                    onChange={() => toggle(r.key)}
                    aria-label={`Weighed ${r.name}`}
                    className="h-7 w-7 shrink-0 cursor-pointer accent-jade"
                  />

                  {/* On a phone the target sits under the name, so the name keeps its width. */}
                  <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  {/* Material info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-display text-[16px] italic leading-tight ${
                          ticked ? "text-mute line-through" : "text-bright"
                        }`}
                      >
                        {r.name}
                      </span>
                      {r.isAccord && (
                        <span className="rounded border border-jade-dim bg-jade-muted px-1 text-[11px] text-jade font-medium">
                          Accord
                        </span>
                      )}
                      {r.note && <NoteTag note={r.note} />}
                      {r.dilution != null && r.dilution < 100 && (
                        <span className="num text-[11px] text-mute">{n1(r.dilution)}%</span>
                      )}
                    </div>
                    <div className="num mt-0.5 text-[13px] text-mute">
                      <span className="hidden sm:inline">{g(r.before)} → </span>
                      <span className="sm:hidden">balance reads </span>
                      <span className="text-bright">{g(r.after)}</span>
                      {r.already > 0 && <span className="text-warn"> · {g(r.already)} in, top up {g(r.adding)}</span>}
                    </div>
                  </div>

                  {/* Target weight — primary action number, jade accent */}
                  <div className="shrink-0 sm:w-24 sm:text-right">
                    <div
                      className={`num text-[16px] font-medium leading-none ${
                        ticked ? "text-mute" : "text-jade"
                      }`}
                    >
                      <span className="font-sans text-[12px] sm:hidden">target </span>
                      {g(r.targetG)}
                    </div>
                  </div>
                  </div>

                  </label>

                  {/* Actual weight input */}
                  <div className="w-24 shrink-0">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.001"
                      value={actual[r.key] ?? ""}
                      placeholder="—"
                      onChange={(e) => {
                        const typed = { ...actual };
                        if (e.target.value === "") delete typed[r.key];
                        else typed[r.key] = Math.max(0, Number(e.target.value));
                        update(doneKeys, typed);
                      }}
                      aria-label={`Grams of ${r.name} that went in`}
                      className="num h-11 w-full border border-ink-500 bg-ink-900 text-right text-[16px] font-medium text-bright placeholder:text-mute focus:border-jade focus:outline-2 focus:outline-offset-0 focus:outline-jade [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      </>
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
            <div key="record-success-actions" className="ml-auto flex items-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  setRecordingOpen(false);
                  onClose();
                }}
              >
                Done
              </Button>
              <Link href="/production" className="contents">
                <Button type="button" variant="primary">
                  View in Production Log
                </Button>
              </Link>
            </div>
          ) : (
            <div key="record-confirm-actions" className="ml-auto flex items-center gap-2">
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
                disabled={submitting || unconfirmed}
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
                  <div className="text-[11px] text-mute font-mono">Target Compound</div>
                  <div className="num mt-1 text-sm font-semibold text-bright">{g(batchSize)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-mute font-mono">Actual Weighed</div>
                  <div className="num mt-1 text-sm font-semibold text-jade">{g(totalWeighed)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-mute font-mono">Variance</div>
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
                    <span className="text-[11px] font-normal text-mute block">
                      {(((totalWeighed - batchSize) / (batchSize || 1)) * 100).toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>

              {weighed && limits && (
                <IfraCheck
                  analysis={weighed}
                  strength={`${n1(limits.concentration)}%, the strength this formula is meant for`}
                  asked={asked}
                  confirm={{ checked: overLimitOk, onChange: (e) => setOverLimitOk(e.target.checked) }}
                />
              )}

              {/* Batch Code Field */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-bright flex items-center justify-between">
                  <span>Batch code / Lot ID</span>
                  <span className="text-[11px] text-mute font-mono">Unique reference</span>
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
                <div className="flex items-center justify-between text-[11px] text-mute font-mono">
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

