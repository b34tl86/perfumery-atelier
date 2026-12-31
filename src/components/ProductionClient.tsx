"use client";

import { LotBack } from "./LotBack";
import { useBenchPrefs, useCan } from "./bench-prefs";
import { LIST_VIEWS, useCompactRows, useLastView } from "./compact-rows-store";
import { usePaged } from "./paging";
import { printBrand } from "@/lib/brandAssets";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import type { Accord, Batch, Ingredient, FormulaSummary } from "@/db/schema";
import type { PageSettings } from "@/lib/visibleData";
import { batchCosting, type BatchRecord } from "@/lib/batchRecord";
import { isWeighed } from "@/lib/batchEdit";
import { analyseFormula, stockDraw } from "@/lib/calc";
import type { Bottle } from "@/lib/dilutionBottles";
import { findAlcoholIngredient } from "@/lib/inspiredOilStock";
import { deleteBatch, deleteBatchDirect, restoreBatch, saveBatch, saveBatchInternalName, setBatchDone } from "@/app/actions";
import {
  Button,
  Chip,
  DeleteConfirmModal,
  Empty,
  IdTag,
  Meter,
  PageHeader,
  SearchInput,
  SortField,
  TableWrap,
  Td,
  Th,
  ToolField,
  Tr,
  MaybeLink,
  MoreMenu,
  ViewSwitch,
  type ViewMode,
  UndoToastBottom,
  menuItem,
  MoneyField,
  NumberInput,
} from "./ui";
import { EditBatchForm } from "./EditBatchForm";
import { Modal } from "./Modal";
import { PinBar } from "./PinBar";
import { grams, n1 } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { type Column } from "@/lib/export";
import { labelFormat, labelSheetHtml, readyOn, type LabelKind } from "@/lib/labels";
import { labelValues, resolveTitle, type TitleOil } from "@/lib/labelFields";
import type { LabelTemplate } from "@/lib/labelTemplate";
import type { AssetInfo } from "./LabelPreview";
import { LabelPrintDialog, type BuiltInLabel } from "./LabelPrintDialog";
import { IfraCheck } from "./IfraCheck";
import { InternalNameField } from "./InternalNameField";
import type { LotReturns } from "@/lib/finance";
import { amount, costMoney, exportAmount, fromShown, money, shownCode, toShown } from "@/lib/currency";

/** The formula as it was when the batch was made, at the prices of that day. */
function MadeFrom({ made, compoundG }: { made: BatchRecord; compoundG: number }) {
  return (
    <details>
      <summary className="cursor-pointer text-[12px] text-dim hover:text-bright">Recipe as made · v{made.version}, {made.lines.length} {made.lines.length === 1 ? "line" : "lines"}</summary>
      <div className="pt-2 max-sm:-mx-2">
        <TableWrap fit>
          <thead>
            <tr><Th dense>Material</Th><Th dense align="right" className="max-sm:hidden">Share</Th><Th dense align="right">Strength</Th><Th dense align="right">Weight</Th><Th dense align="right">Price / g</Th></tr>
          </thead>
          <tbody>
            {made.lines.map((l, i) => (
              <Tr key={i}>
                <Td dense>{l.name}{l.via.length > 0 && <span className="text-mute"> · {l.via.join(" › ")}</span>}</Td>
                <Td dense align="right" mono className="max-sm:hidden">{n1(l.pct)}%</Td>
                <Td dense align="right" mono>{l.dilution === 100 ? "Neat" : `${n1(l.dilution)}%`}</Td>
                <Td dense align="right" mono className="whitespace-nowrap">{grams((l.pct / 100) * compoundG)}</Td>
                <Td dense align="right" mono className="whitespace-nowrap">{l.pricePerG > 0 ? money(l.pricePerG, { rates: made.rates }) : "unpriced"}</Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      </div>
    </details>
  );
}

/** What a batch shows in Compact rows. */
const SHORT_FACTS = new Set(["Compound", "Units", "Vol", "Batch cost", "Costs", "Ready"]);

const onHashChange = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

export function ProductionClient({
  batches,
  formulas,
  ingredients,
  accords,
  settings,
  bottles,
  returns,
  templates,
  assets,
  oils,
  startOpen = false,
  startFormulaId,
  startEditId,
}: {
  batches: Batch[];
  formulas: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  settings: PageSettings;
  /** Diluted bottles: a batch uses these before the neat material. */
  bottles: Bottle[];
  /** What each batch sold and brought back, for the owner. */
  returns?: LotReturns;
  /** Saved label templates, offered after the built-in labels. */
  templates: LabelTemplate[];
  assets: AssetInfo[];
  /** Inspired oils, deleted too: the title rule skips those itself. */
  oils: TitleOil[];
  /** Deep link: /production?new=1 opens the batch form on arrival. */
  startOpen?: boolean;
  /** Deep link: ?formula=<id> also preselects that formula. */
  startFormulaId?: string;
  /** The batch to open for editing, from the bottles in Orders. */
  startEditId?: string;
}) {
  const can = useCan();
  const [open, setOpen] = useState(startOpen);
  const [query, setQuery] = useState("");
  const [view, setView] = useLastView<ViewMode>("production", LIST_VIEWS, "list");
  const [compactRows, setCompactRows] = useCompactRows("production", false);
  const cards = view === "cards";
  const compact = compactRows && !cards;
  const [sort, setSort] = useState<"date" | "code" | "name" | "progress" | "cost">("date");
  const [desc, setDesc] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);
  const [editTarget, setEditTarget] = useState<Batch | null>(() => (can("production", "edit") && batches.find((b) => b.id === startEditId)) || null);
  const [labelTarget, setLabelTarget] = useState<{ batch: Batch; formula: FormulaSummary } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ batch: Batch; message: string; expiresAt: number } | null>(null);
  const [undoNow, setUndoNow] = useState(0);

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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const batch = deleteTarget;
    setIsDeleting(true);
    try {
      const res = await deleteBatchDirect(batch.id);
      if (!res.ok) {
        setDeleteTarget(null);
        setMarkError({ id: batch.id, text: res.error });
        return;
      }
      setUndoToast({
        batch,
        message: `Deleted batch ${batch.code}`,
        expiresAt: Date.now() + 10000,
      });
      setUndoNow(Date.now());
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await restoreBatch(undoToast.batch);
    setUndoToast(null);
  };

  /** The batch being marked, then what went wrong with it, if anything did. */
  const [marking, setMarking] = useState("");
  const [markError, setMarkError] = useState<{ id: string; text: string } | null>(null);
  const markDone = async (id: string, done: boolean) => {
    setMarking(id);
    setMarkError(null);
    try {
      const res = await setBatchDone(id, done);
      if (!res.ok) setMarkError({ id, text: res.error });
    } catch (err) {
      unstable_rethrow(err);
      setMarkError({ id, text: "Not saved. Please try again." });
    } finally {
      setMarking("");
    }
  };

  const rows = batches.map((b) => {
    const now = formulas.find((x) => x.id === b.formulaId);
    // The version is the one it was made from; the name follows the formula, as its labels do.
    const f = now && b.made ? { ...now, version: b.made.version } : now;
    const { costing, unpriced } = batchCosting(b, now?.components, ingredients, accords, settings.alcoholPricePerG);
    return { batch: b, formula: f, costing, unpriced };
  });

  // The concentrate rests, then the diluted batch macerates: both from Settings.
  const restDays = settings.maturationDays + settings.macerationDays;
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const needle = query.trim().toLowerCase();
  const shown = rows
    .map((x) => {
      const ready = readyOn(x.batch.date, settings.maturationDays, settings.macerationDays);
      const left = Math.max(0, Math.round((Date.parse(ready) - today) / 86_400_000) || 0);
      const day = Math.max(0, restDays - left);
      return { ...x, ready, day, status: x.batch.doneOn ? `Done ${x.batch.doneOn}` : left > 0 ? `Day ${day} / ${restDays}` : "Ready to bottle" };
    })
    .filter((x) => `${x.batch.code} ${x.formula?.name ?? "deleted"} ${x.status}`.toLowerCase().includes(needle))
    .sort((a, b) => {
      const by = {
        date: a.batch.date.localeCompare(b.batch.date), code: a.batch.code.localeCompare(b.batch.code),
        name: (a.formula?.name ?? "").localeCompare(b.formula?.name ?? ""), progress: a.day - b.day, cost: a.costing.totalCost - b.costing.totalCost,
      }[sort];
      return desc ? -by : by;
    });

  // The Bench links to one batch: open on the page it is on.
  const hash = useSyncExternalStore(onHashChange, () => location.hash, () => "");
  const linked = shown.findIndex((x) => `#batch-${x.batch.id}` === hash);
  const { size, grid, paged, pager, setPage } = usePaged("production", shown, { cards, first: (at) => Math.floor(Math.max(0, linked) / at) + 1 });
  const onLaterPage = linked >= size;
  useEffect(() => {
    if (onLaterPage) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, onLaterPage]);
  const search = (text: string) => { setQuery(text); setPage(1); };

  const totalUnits = rows.reduce((s, r) => s + r.batch.units, 0);
  // Added up as shown: each batch at the rate of its own day.
  const totalCost = fromShown(rows.reduce((s, r) => s + toShown(r.costing.totalCost, r.batch.made?.rates), 0));
  const totalCompound = rows.reduce((s, r) => s + r.costing.batchCompoundG, 0);

  const batchColumns: Column<(typeof rows)[number]>[] = [
    { key: "code", header: "Batch", value: (r) => r.batch.code },
    { key: "formula", header: "Formula", value: (r) => (r.formula ? `${r.formula.name} v${r.formula.version}` : "deleted") },
    { key: "date", header: "Date", value: (r) => r.batch.date },
    { key: "vol", header: "Volume ml", value: (r) => amount(r.batch.volumeMl, 0), align: "right" },
    { key: "conc", header: "Conc %", value: (r) => n1(r.batch.concentration), align: "right" },
    { key: "units", header: "Units", value: (r) => r.batch.units, align: "right" },
    { key: "compound", header: "Compound g", value: (r) => amount(r.costing.batchCompoundG), align: "right" },
    { key: "cpd", header: `Compound ${shownCode()}`, value: (r) => exportAmount(r.costing.compoundCost, { rates: r.batch.made?.rates }), align: "right" },
    { key: "alc", header: `Alcohol ${shownCode()}`, value: (r) => exportAmount(r.costing.alcoholCost, { rates: r.batch.made?.rates }), align: "right" },
    { key: "pack", header: `Packaging ${shownCode()}`, value: (r) => exportAmount(r.costing.packagingCost, { rates: r.batch.made?.rates }), align: "right" },
    { key: "unit", header: `Unit cost ${shownCode()}`, value: (r) => exportAmount(r.costing.unitCost, { rates: r.batch.made?.rates }), align: "right" },
    { key: "total", header: `Batch cost ${shownCode()}`, value: (r) => exportAmount(r.costing.totalCost, { rates: r.batch.made?.rates }), align: "right" },
    { key: "unpriced", header: "Unpriced materials", value: (r) => r.unpriced, align: "right" },
    { key: "basis", header: "Cost basis", value: (r) => (r.batch.made ? "Prices on the day" : "Estimate at today's prices") },
  ];

  return (
    <div className="space-y-[18px]">
      <PageHeader
        title="Production"
        meta={`${rows.length} ${rows.length === 1 ? "batch" : "batches"} · ${totalUnits} ${totalUnits === 1 ? "unit" : "units"} · ${grams(totalCompound)} of compound · ${costMoney(totalCost, rows.filter((r) => r.unpriced).length)} in all`}
        actions={
          <>
            <ExportMenu rows={rows} columns={batchColumns} title="Production batches" />
            {can("production", "edit") && (
              <Button variant="primary" size="md" onClick={() => setOpen((o) => !o)}>
                {open ? "Cancel" : "+ Record batch"}
              </Button>
            )}
          </>
        }
      />
      {open && (
        <section className="ov-card overflow-hidden" aria-label="Record a batch">
          <BatchForm
            formulas={formulas}
            ingredients={ingredients}
            accords={accords}
            settings={settings}
            bottles={bottles}
            startFormulaId={startFormulaId}
            onDone={() => setOpen(false)}
          />
        </section>
      )}

      <section className="ov-card m-section min-w-0" aria-label="Batches">
        <div className="m-toolbar">
          <ToolField label="Search" className="min-w-[180px] flex-1">
            <SearchInput showIcon={false} value={query} onChange={(e) => search(e.target.value)} onClear={() => search("")} placeholder="Search batch code, formula, status…" />
          </ToolField>
          <SortField
            options={{ date: "Date", code: "Batch code", name: "Formula", progress: "Progress", cost: "Batch cost" }}
            sort={sort} desc={desc} onSort={(k) => { setSort(k); setPage(1); }} onFlip={() => { setDesc(!desc); setPage(1); }}
          />
          <div className="m-view">
            <ViewSwitch view={view} onChange={setView} compact={compact} onCompact={setCompactRows} />
          </div>
        </div>

        <PinBar title="Production" search={query} onSearch={search} placeholder="Search batch code, formula, status…">
        {shown.length === 0 ? (
          <Empty>{rows.length === 0 ? "No batches recorded yet." : "No matching batches."}</Empty>
        ) : (
          <ul ref={grid} data-arriving="" className={cards ? "m-cards" : "flex flex-col gap-3"}>
            {paged.map(({ batch: b, formula: f, costing: c, unpriced, ready, day, status }) => {
              const on = { rates: b.made?.rates };
              const resting = day < restDays;
              const facts: [string, ReactNode][] = [
                ["Compound", grams(c.batchCompoundG)],
                ["Units", b.units],
                ["Vol", `${n1(b.volumeMl)} ml`],
                ["Conc", `${n1(b.concentration)}%`],
                ["Batch cost", costMoney(c.totalCost, unpriced, on)],
                ["Unit cost", costMoney(c.unitCost, unpriced, on)],
                ["Compound cost", costMoney(c.compoundCost, unpriced, on)],
                ["Alcohol", money(c.alcoholCost, on)],
                ["Packaging", money(c.packagingCost, on)],
                ...(b.made ? [] : [["Costs", <span key="estimate" className="text-warn">estimated at today’s prices</span>] as [string, ReactNode]]),
                ...(returns?.[b.id] ? [["Bottles", <LotBack key="back" back={returns?.[b.id]} />] as [string, ReactNode]] : []),
                ["Made", b.date],
                ["Ready", ready],
                ["Drew", b.deductions.length ? grams(b.deductions.reduce((s, d) => s + d.grams, 0)) : "not taken"],
              ];
              return (
                <li key={b.id} id={`batch-${b.id}`} className={`m-lot scroll-mt-40 ${resting || b.doneOn ? "m-bevel-raised" : "is-waiting m-hatch"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <IdTag>{b.code}</IdTag>
                      {f ? (
                        <MaybeLink href={can("formulas", "view") ? `/formulas/${f.id}` : undefined} className={`${cards ? "min-w-0 [overflow-wrap:anywhere]" : "truncate"} text-[14.5px] font-medium text-bright hover:text-jade`}>
                          {f.name} v{f.version}
                        </MaybeLink>
                      ) : (
                        <span className="text-danger">{b.made ? `${b.made.name} v${b.made.version} ` : ""}· deleted ·</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {b.doneOn ? <Chip>{status}</Chip> : resting ? <Chip dot="m-glow-pip">{status}</Chip> : <Chip accent>{status}</Chip>}
                      {can("production", "edit") && (b.doneOn || !resting) && (
                        <Button type="button" disabled={marking === b.id} onClick={() => markDone(b.id, !b.doneOn)} aria-label={b.doneOn ? `Undo done for batch ${b.code}` : `Mark batch ${b.code} done`}>
                          {b.doneOn ? "Undo" : "Mark done"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        disabled={!f}
                        onClick={() => f && setLabelTarget({ batch: b, formula: f })}
                        title={f ? `Print labels for batch ${b.code}` : "The formula for this batch was deleted"}
                        aria-label={`Print labels for batch ${b.code}`}
                      >
                        Label
                      </Button>
                      {can("production", "edit") && (
                        <Button type="button" onClick={() => setEditTarget(b)} aria-label={`Edit batch ${b.code}`}>Edit</Button>
                      )}
                      {can("production", "full") && (
                        <MoreMenu about={`More for batch ${b.code}`}>
                          <button type="button" className={`${menuItem} !text-danger`} onClick={() => setDeleteTarget(b)}>Delete batch</button>
                        </MoreMenu>
                      )}
                    </div>
                  </div>
                  {markError?.id === b.id && <p role="alert" className="text-[12px] text-danger">{markError.text}</p>}
                  <div className="m-bar h-1.5 overflow-hidden rounded-full bg-ink-800" role="img" aria-label={status}>
                    <div className={`h-full rounded-full ${resting || b.doneOn ? "bg-dim" : "m-glow-pip"}`} style={{ width: `${(day / Math.max(restDays, 1)) * 100}%` }} />
                  </div>
                  <dl className={`num text-[12px] ${cards ? "flex flex-col gap-1" : "flex flex-wrap gap-x-[18px] gap-y-1"}`}>
                    {facts.filter(([k]) => !compact || SHORT_FACTS.has(k)).map(([k, v]) => (
                      <div key={k} className={`flex gap-1.5 ${cards ? "justify-between" : ""}`}><dt className="text-dim">{k}:</dt><dd className="font-medium text-bright">{v}</dd></div>
                    ))}
                  </dl>
                  {b.made && can("formulas", "view") && <MadeFrom made={b.made} compoundG={c.batchCompoundG} />}
                </li>
              );
            })}
          </ul>
        )}
        </PinBar>
        {pager}
      </section>

      <details className="ov-card px-6 py-4">
        <summary className="cursor-pointer text-[13px] text-dim hover:text-bright">How these costs are worked out</summary>
        <div className="grid gap-3 pt-3 text-[12px] text-mute sm:grid-cols-3">
          <p>
            <span className="text-dim">Compound cost</span> comes from the formula as
            written: each line&apos;s neat material at its price per gram, plus the
            carrier solvent its dilution brings in. A batch keeps the recipe and prices of the day
            it was recorded; one from before that was kept is estimated at today’s prices.
          </p>
          <p>
            <span className="text-dim">Unit cost</span> is compound + ethanol + packaging
            for one finished bottle, using the batch density to convert millilitres to
            grams.
          </p>
          <p>
            <span className="text-dim">Ready</span> adds {settings.maturationDays} days of concentrate
            maturation and {settings.macerationDays} days of maceration to the batch date.{can("settings", "edit") && " Change either in Settings."}
            {" "}Mark a batch done once it is bottled, and the dashboard stops reminding you of it.
          </p>
          <p>
            <span className="text-dim">Stock.</span> Recording a batch draws its materials
            from inventory and remembers exactly what it took, so deleting the batch puts
            back that same amount even if the formula has changed since.
            Editing one moves stock only when its size changes.
          </p>
        </div>
      </details>

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete batch ${deleteTarget.code}?` : undefined}
        subtitle="This will delete the batch record and return its consumed ingredients back to stock. You can undo for 10 seconds."
        count={1}
        itemName="batch"
        loading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {editTarget && (
        <Modal
          open
          width="md"
          title={`Edit batch ${editTarget.code}`}
          subtitle={(() => {
            const f = rows.find((r) => r.batch.id === editTarget.id)?.formula;
            return f && `${f.name} v${f.version}`;
          })()}
          onClose={() => setEditTarget(null)}
        >
          <EditBatchForm
            batch={editTarget}
            formula={formulas.find((f) => f.id === editTarget.formulaId)}
            weighed={isWeighed(editTarget, oils.find((o) => o.id === `batch-${editTarget.id}`))}
            ingredients={ingredients}
            accords={accords}
            settings={settings}
            bottles={bottles}
            onDone={() => setEditTarget(null)}
          />
        </Modal>
      )}

      {labelTarget && (
        <LabelDialog
          key={labelTarget.batch.id}
          batch={labelTarget.batch}
          formula={labelTarget.formula}
          formulas={formulas}
          settings={settings}
          templates={templates}
          assets={assets}
          oils={oils}
          onClose={() => setLabelTarget(null)}
        />
      )}

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}
    </div>
  );
}


/**
 * Labels for one batch. The label and the copies are asked each time, because
 * a run of bottles and the macerating jar want different labels and counts.
 * The built-in labels print on the format in Settings; a saved template
 * carries its own paper.
 */
function LabelDialog({
  batch: b,
  formula: f,
  formulas,
  settings,
  templates,
  assets,
  oils,
  onClose,
}: {
  batch: Batch;
  formula: FormulaSummary;
  formulas: FormulaSummary[];
  settings: PageSettings;
  templates: LabelTemplate[];
  assets: AssetInfo[];
  oils: TitleOil[];
  onClose: () => void;
}) {
  const format = labelFormat(settings.labelFormat);
  const prefs = useBenchPrefs();
  const can = useCan();

  const { title, source } = useMemo(() => resolveTitle({ batchId: b.id, formula: f, formulas, oils }), [b.id, f, formulas, oils]);
  const savedName = oils.find((o) => o.id === `batch-${b.id}` && !o.deletedAt)?.internalName ?? "";
  const values = useMemo(
    () => labelValues({ batch: b, formula: f, title, maturationDays: settings.maturationDays, macerationDays: settings.macerationDays }),
    [b, f, title, settings.maturationDays, settings.macerationDays],
  );

  const html = (kind: LabelKind): BuiltInLabel["html"] => (o) =>
    labelSheetHtml({
      ...o,
      kind,
      batch: { code: b.code, date: b.date, volumeMl: Number(b.volumeMl.toFixed(2)), concentration: b.concentration, formulaName: f.name, formulaVersion: f.version },
      readyOn: readyOn(b.date, settings.maturationDays, settings.macerationDays),
      houseName: settings.houseName,
      fontUrl: printBrand(prefs, location.origin).fontUrl,
    });

  return (
    <LabelPrintDialog
      title={`Labels for ${b.code}`}
      subtitle={`${f.name} v${f.version}`}
      nameField={
        can("production", "edit") && (
          <InternalNameField
            saved={savedName}
            save={(name) => saveBatchInternalName(b.id, name)}
            hint="Saved on this batch, for every label printed from it."
          />
        )
      }
      builtIn={[
        { key: "bench", name: "Bench (built-in)", hint: "Formula, batch code, made and ready dates, size and strength", format, html: html("bench") },
        { key: "bottle", name: "Bottle (built-in)", hint: "House name, product, strength, size and batch code", format, html: html("bottle") },
      ]}
      templates={templates}
      values={values}
      titleSource={source}
      assets={assets}
      defaultCopies={b.units}
      onClose={onClose}
    />
  );
}

/**
 * Batch entry with a live preview of what the batch will take out of stock,
 * because recording one moves inventory and that should never be a surprise.
 */
function BatchForm({
  formulas,
  ingredients,
  accords,
  settings,
  bottles,
  startFormulaId,
  onDone,
}: {
  formulas: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  settings: PageSettings;
  bottles: Bottle[];
  startFormulaId?: string;
  onDone: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const preselected = formulas.find((f) => f.id === startFormulaId);
  const [formulaId, setFormulaId] = useState(preselected?.id ?? "");
  const [volumeMl, setVolumeMl] = useState(50);
  const [concentration, setConcentration] = useState(preselected?.concentration ?? 20);
  const [density, setDensity] = useState(0.87);
  const [units, setUnits] = useState(1);
  const [skipStock, setSkipStock] = useState(false);
  const [refused, setRefused] = useState("");
  /** The recipe and strength the server refused as over a limit, when this screen had not seen it. */
  const [askedFor, setAskedFor] = useState("");

  const formula = formulas.find((f) => f.id === formulaId);
  const totalBatchG = volumeMl * density * units;
  const compoundG = (totalBatchG * concentration) / 100;
  const alcoholG = Math.max(0, totalBatchG - compoundG);
  const alcohol = findAlcoholIngredient(ingredients);

  const analysis = useMemo(
    () => (formula ? analyseFormula(formula.components, ingredients, accords, { concentration, alcoholPricePerG: settings.alcoholPricePerG }) : null),
    [formula, ingredients, accords, concentration, settings.alcoholPricePerG],
  );
  const dose = `${formulaId}-${concentration}`;
  const draw = useMemo(() => {
    if (!analysis) return [];
    return stockDraw(analysis, compoundG, alcohol && alcoholG > 0 ? { ingredient: alcohol, grams: alcoholG } : undefined, bottles);
  }, [analysis, compoundG, alcohol, alcoholG, bottles]);

  const shortages = draw.filter((d) => d.short);
  const short = skipStock ? 0 : shortages.length;

  return (
    <form
      action={async (fd) => {
        fd.set("skipStock", skipStock ? "1" : "0");
        setRefused("");
        try {
          const res = await saveBatch(fd);
          if (res.ok) onDone();
          else {
            setRefused(res.error);
            if (res.overLimit) setAskedFor(dose);
          }
        } catch (err) {
          unstable_rethrow(err);
          setRefused("No answer from the app. Reload and look whether the batch is in the list before you record it again.");
        }
      }}
      // After an action React puts a form back as it was. A refused batch keeps what was typed.
      onReset={(e) => e.preventDefault()}
      className="border-b border-ink-700"
    >
      <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4 lg:grid-cols-8">
        <div className="col-span-2">
          <label>Formula</label>
          <select
            name="formulaId"
            required
            value={formulaId}
            onChange={(e) => {
              setFormulaId(e.target.value);
              const f = formulas.find((x) => x.id === e.target.value);
              // A formula carries its intended concentration; start from that.
              if (f) setConcentration(f.concentration);
            }}
          >
            <option value="" disabled>
              Select…
            </option>
            {formulas.filter((f) => !f.deletedAt || f.id === formulaId).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} v{f.version}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="batch-code">Batch code (optional)</label>
          <input id="batch-code" name="code" placeholder="Automatic" />
        </div>
        <div className="col-span-2">
          <label>Internal name</label>
          <input name="internalName" maxLength={120} placeholder="Your name for it, printed on its labels" />
        </div>
        <div>
          <label>Date</label>
          <input type="date" name="date" defaultValue={today} />
        </div>
        <div>
          <label>Volume ml</label>
          <NumberInput
            step="1"
            name="volumeMl"
            value={volumeMl}
            onChange={(e) => setVolumeMl(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Conc %</label>
          <NumberInput
            step="0.5"
            name="concentration"
            value={concentration}
            onChange={(e) => setConcentration(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Density g/ml</label>
          <NumberInput
            step="0.001"
            name="density"
            value={density}
            onChange={(e) => setDensity(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Units</label>
          <NumberInput
            step="1"
            name="units"
            value={units}
            onChange={(e) => setUnits(Number(e.target.value))}
          />
        </div>
        <div>
          <label>Packaging / unit ({shownCode()})</label>
          <MoneyField name="packagingCost" defaultValue={0} aria-label={`Packaging per unit in ${shownCode()}`} />
        </div>
        <div className="col-span-2 sm:col-span-3 lg:col-span-7">
          <label>Notes</label>
          <input name="notes" placeholder="Maceration, filtration, observations." />
        </div>
      </div>

      {analysis && (
        <div className="border-t border-ink-700 px-3 py-2.5">
          {/* A new key for another recipe or strength, so a tick given for one does not carry over. */}
          <IfraCheck key={dose} analysis={analysis} strength={`${n1(concentration)}%`} asked={askedFor === dose} confirm={{ name: "overLimitOk", value: "1", required: true }} />
        </div>
      )}

      {formula && (
        <div className="border-t border-ink-700 px-3 py-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-mute">
              Will draw from stock — {grams(compoundG)} of compound across {draw.length}{" "}
              materials
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 normal-case tracking-normal">
              <input
                type="checkbox"
                checked={skipStock}
                onChange={(e) => setSkipStock(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              <span className="text-[11px] text-dim">
                Record without touching stock
              </span>
            </label>
          </div>

          {short > 0 && (
            <p className="mb-1.5 text-[12px] text-warn">
              You have too little of {short} {short === 1 ? "material" : "materials"} for this batch. Correct the stock
              first, record without touching stock, or accept below that {short === 1 ? "it goes" : "they go"} to zero.
            </p>
          )}

          <div className="max-h-52 overflow-y-auto rounded border border-ink-700">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Material</Th>
                  <Th align="right">Takes neat</Th>
                  <Th align="right">Have</Th>
                  <Th align="right">Left</Th>
                  <Th>Level after</Th>
                </tr>
              </thead>
              <tbody>
                {draw.map((d) => (
                  <Tr key={d.ingredient.id}>
                    <Td className={d.short ? "text-warn" : "text-bright"}>
                      {d.ingredient.name}
                      {d.bottles.map((b) => (
                        <span key={b.percent} className="num block text-[11px] text-mute">{grams(b.grams)} from the {b.percent}% bottle</span>
                      ))}
                    </Td>
                    <Td align="right" mono className="text-jade">{grams(d.needed)}</Td>
                    <Td align="right" mono className="text-dim">
                      {grams(d.ingredient.stockG)}
                    </Td>
                    <Td
                      align="right"
                      mono
                      className={d.short ? "text-danger" : d.after <= d.ingredient.reorderG ? "text-warn" : "text-dim"}
                    >
                      {d.short ? "short" : grams(d.after)}
                    </Td>
                    <Td className="w-24">
                      <Meter
                        value={Math.max(0, d.after)}
                        max={Math.max(d.ingredient.stockG, 1)}
                        tone={d.short ? "danger" : d.after <= d.ingredient.reorderG ? "warn" : "jade"}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
          {!alcohol && alcoholG > 0 && (
            <p className="mt-2 text-[11px] text-mute">No alcohol in Materials, so {grams(alcoholG)} of alcohol is not taken from stock.</p>
          )}
        </div>
      )}

      {short > 0 && (
        // Required, so neither the button nor Enter in a field records it unread. A new size asks again.
        <label key={`${formulaId}-${compoundG}`} className="flex cursor-pointer items-center gap-2 border-t border-warn/30 bg-warn/10 px-3 py-2.5 text-[12px] text-bright">
          <input type="checkbox" required className="h-4 w-4 shrink-0" />
          Set {short === 1 ? "the short material" : `the ${short} short materials`} to 0 g in stock
        </label>
      )}

      {refused && <p role="alert" className="border-t border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">{refused}</p>}
      <div className="flex items-center gap-2 border-t border-ink-700 px-3 py-2">
        <Button type="submit" variant={short > 0 ? "default" : "primary"}>
          {short > 0 ? `Record and set ${short} to zero` : "Record batch"}
        </Button>
        <Button type="button" onClick={onDone}>
          Cancel
        </Button>
        <span className="ml-auto text-[11px] text-mute">
          Ready after {settings.maturationDays} days maturation and {settings.macerationDays} days maceration.
        </span>
      </div>
    </form>
  );
}
