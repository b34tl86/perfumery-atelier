"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import {
  deleteFormula,
  saveFormula,
  bulkDelete,
  bulkConvertFormulasToAccords,
  restoreItems,
} from "@/app/actions";
import {
  Button,
  DeleteConfirmModal,
  Empty,
  Panel,
  PyramidBar,
  SearchInput,
  SelectionCheck,
  StatusTag,
  Stat,
  TableWrap,
  Td,
  Th,
  Tr,
  UndoToastBottom,
} from "./ui";
import { STATUSES, CLASSIFICATIONS, labelize, n1 } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { SYMBOL, costMoney } from "@/lib/currency";

/**
 * Deleting from the list, behind a confirmation in the row itself.
 *
 * A formula takes its evaluations and its batch records with it, and the
 * batches are the reason this asks twice: deleting credits their materials
 * back to stock, which is right, but it also erases what was made and when.
 */
function DeleteFormula({ formula, onDelete }: { formula: FormulaSummary; onDelete: () => void }) {
  return (
    <button
      type="button"
      onClick={onDelete}
      className="flex items-center justify-center w-6 h-6 rounded border border-ink-700 bg-ink-900 text-mute hover:text-danger hover:border-danger/40 transition-colors"
      title={`Delete ${formula.name}`}
      aria-label={`Delete ${formula.name}`}
    >
      ×
    </button>
  );
}

export function FormulasClient({
  formulas,
  ingredients,
  accords,
  alcoholPricePerG,
  startNew = false,
}: {
  formulas: FormulaSummary[];
  ingredients: Ingredient[];
  accords: Accord[];
  alcoholPricePerG: number;
  /** Deep link: ?new=1 opens a blank formula form. */
  startNew?: boolean;
}) {
  const [creating, setCreating] = useState(startNew);
  const [status, setStatus] = useState("");
  const [classification, setClassification] = useState("");
  const [search, setSearch] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [undoToast, setUndoToast] = useState<{ ids: string[]; message: string; expiresAt: number; count: number } | null>(null);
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

  const handleBulkConvert = async () => {
    if (selected.size === 0) return;
    await bulkConvertFormulasToAccords(Array.from(selected));
    setSelected(new Set());
    setSelecting(false);
  };

  const handleBulkDelete = () => {
    if (selected.size === 0) return;
    setDeleteIds(Array.from(selected));
  };

  const handleConfirmDelete = async () => {
    if (!deleteIds || deleteIds.length === 0) return;
    const ids = [...deleteIds];
    setIsDeleting(true);
    try {
      await bulkDelete("formulas", ids);
      setUndoToast({
        ids,
        count: ids.length,
        expiresAt: Date.now() + 10000,
        message: `Deleted ${ids.length} formula${ids.length === 1 ? "" : "s"}`,
      });
      setUndoNow(Date.now());
      setSelected((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (selected.size <= ids.length) {
        setSelecting(false);
      }
      setDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await restoreItems("formulas", undoToast.ids);
    setUndoToast(null);
  };

  const rows = formulas
    .filter((f) => (!status || f.status === status) && (!classification || f.classification === classification))
    .filter((f) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        (f.code && f.code.toLowerCase().includes(q)) ||
        (f.brief && f.brief.toLowerCase().includes(q))
      );
    })
    .map((f) => ({
      formula: f,
      analysis: analyseFormula(f.components, ingredients, accords, {
        concentration: f.concentration,
        alcoholPricePerG,
      }),
    }));

  const toggleSelectAll = () => {
    const allSelected = selected.size === rows.length && rows.length > 0;
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(rows.map((r) => r.formula.id)));
    }
    setCascadingSelection(true);
    if (cascadeTimer.current) clearTimeout(cascadeTimer.current);
    cascadeTimer.current = setTimeout(() => setCascadingSelection(false), 700);
  };

  const totalFormulas = formulas.length;
  const activeTrials = formulas.filter((f) => f.status === "trial" || f.status === "concept").length;

  const columns: Column<(typeof rows)[number]>[] = [
    { key: "name", header: "Formula", value: (r) => r.formula.name },
    { key: "code", header: "Code", value: (r) => r.formula.code ?? "" },
    { key: "version", header: "Version", value: (r) => r.formula.version, align: "right" },
    { key: "status", header: "Status", value: (r) => labelize(r.formula.status) },
    { key: "classification", header: "Class", value: (r) => r.formula.classification },
    { key: "conc", header: "Concentration %", value: (r) => n1(r.formula.concentration), align: "right" },
    { key: "lines", header: "Materials", value: (r) => r.analysis.lines.length, align: "right" },
    { key: "top", header: "Top %", value: (r) => n1(r.analysis.pyramid.top), align: "right" },
    { key: "heart", header: "Heart %", value: (r) => n1(r.analysis.pyramid.heart), align: "right" },
    { key: "base", header: "Base %", value: (r) => n1(r.analysis.pyramid.base), align: "right" },
    { key: "cost", header: "AED/g", value: (r) => amount(r.analysis.costPerGCompound, 3), align: "right" },
    { key: "unpriced", header: "Unpriced materials", value: (r) => r.analysis.unpriced, align: "right" },
    {
      key: "ifra",
      header: "IFRA over limit",
      value: (r) => r.analysis.ifra.filter((x) => x.ratio > 1).length,
      align: "right",
    },
    { key: "brief", header: "Brief", value: (r) => r.formula.brief ?? "" },
  ];

  return (
    <div className="space-y-4">
      {/* Dashboard Stats */}
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Total formulas" value={totalFormulas} />
        <Stat label="Active trials" value={activeTrials} />
      </div>

      <Panel
        title={search || status || classification ? `Results — ${rows.length}` : `Formulas — ${rows.length}`}
        right={
          <div className="flex items-center gap-2">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Search formulas…"
              containerClassName="w-48 mr-2"
            />
            <button
              onClick={() => {
                if (selecting) setSelected(new Set());
                setSelecting(!selecting);
              }}
              title={selecting ? "Done selecting" : "Select rows"}
              className={`p-1.5 rounded transition-colors ${
                selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 11 12 14 22 4"></polyline>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1 2-2h11"></path>
              </svg>
            </button>
            <ExportMenu rows={rows} columns={columns} title="Formulas" />
            <select value={classification} onChange={(e) => setClassification(e.target.value)} className="w-32">
              <option value="">All classes</option>
              {CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-28">
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelize(s)}
                </option>
              ))}
            </select>
            <Button variant="primary" onClick={() => setCreating((c) => !c)}>
              {creating ? "Cancel" : "+ New formula"}
            </Button>
          </div>
        }
      >
        {creating && (
          <form action={saveFormula} className="grid grid-cols-2 gap-2.5 border-b border-ink-700 p-3 sm:grid-cols-6">
            <input type="hidden" name="components" value="[]" />
            <input type="hidden" name="version" value="1" />
            <div className="col-span-2">
              <label>Name</label>
              <input name="name" required autoFocus placeholder="Fougère Study" />
            </div>
            <div>
              <label>Code</label>
              <input name="code" placeholder="FG-01" />
            </div>
            <div>
              <label>Classification</label>
              <select name="classification" defaultValue="Original">
                {CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Status</label>
              <select name="status" defaultValue="concept">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelize(s)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Concentration %</label>
              <input type="number" step="0.5" name="concentration" defaultValue={20} />
            </div>
            <div className="col-span-2 sm:col-span-6">
              <label>Brief</label>
              <input name="brief" placeholder="What this is meant to be." />
            </div>
            <div className="col-span-2 sm:col-span-6">
              <Button type="submit" variant="primary">
                Create formula
              </Button>
            </div>
          </form>
        )}

        {rows.length === 0 ? (
          <Empty>No formulas yet. Create one to open the bench.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-8 shrink-0" align="center">
                    <SelectionCheck
                      checked={selected.size === rows.length && rows.length > 0}
                      indeterminate={selected.size > 0 && selected.size < rows.length}
                      onChange={toggleSelectAll}
                      ariaLabel={selected.size === rows.length ? "Clear selection" : "Select all formulas"}
                    />
                  </Th>
                )}
                <Th>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (selecting) setSelected(new Set());
                        setSelecting(!selecting);
                      }}
                      disabled={rows.length === 0}
                      title={selecting ? "Done selecting" : "Select rows"}
                      className={`flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-50 ${
                        selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                      </svg>
                    </button>
                    Formula
                  </div>
                </Th>
                <Th>Status</Th>
                <Th align="right">Ver</Th>
                <Th align="right">Conc %</Th>
                <Th align="right">Lines</Th>
                <Th>Structure T / H / B</Th>
                <Th align="right">{SYMBOL}/g cpd</Th>
                <Th align="right">IFRA</Th>
                <Th>Updated</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ formula: f, analysis: a }, index) => {
                const breaches = a.ifra.filter((x) => x.ratio > 1).length;
                const near = a.ifra.filter((x) => x.ratio > 0.8 && x.ratio <= 1).length;
                return (
                  <Tr key={f.id} className={selecting ? "select-none" : ""}>
                    {selecting && (
                      <Td align="center" className="w-8 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <SelectionCheck
                          checked={selected.has(f.id)}
                          delayMs={cascadingSelection ? Math.min(index * 24, 480) : 0}
                          onChange={() => {
                            const next = new Set(selected);
                            if (next.has(f.id)) next.delete(f.id);
                            else next.add(f.id);
                            setSelected(next);
                          }}
                          ariaLabel={`Select ${f.name}`}
                        />
                      </Td>
                    )}
                    <Td>
                      <Link
                        href={`/formulas/${f.id}`}
                        className="font-medium text-bright hover:text-jade"
                      >
                        {f.name}
                      </Link>
                      {f.code && <span className="num ml-2 text-[11px] text-mute">{f.code}</span>}
                      {f.brief && (
                        <div className="max-w-[360px] truncate text-[11px] text-mute">{f.brief}</div>
                      )}
                    </Td>
                    <Td>
                      <StatusTag status={f.status} />
                    </Td>
                    <Td align="right" mono>{f.version}</Td>
                    <Td align="right" mono>{n1(f.concentration)}</Td>
                    <Td align="right" mono>{a.lines.length}</Td>
                    <Td className="w-40">
                      <PyramidBar pyramid={a.pyramid} height={6} />
                      <div className="num mt-0.5 text-[11px] text-mute">
                        {n1(a.pyramid.top)} / {n1(a.pyramid.heart)} / {n1(a.pyramid.base)}
                      </div>
                    </Td>
                    <Td align="right" mono>{costMoney(a.costPerGCompound, a.unpriced, { decimals: 3 })}</Td>
                    <Td
                      align="right"
                      mono
                      className={breaches ? "text-danger" : near ? "text-warn" : "text-ok"}
                    >
                      {breaches ? `${breaches} over` : near ? `${near} near` : "clear"}
                    </Td>
                    <Td mono className="text-mute">
                      {new Date(f.updatedAt).toISOString().slice(0, 10)}
                    </Td>
                    <Td align="right">
                      <DeleteFormula formula={f} onDelete={() => setDeleteIds([f.id])} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      {undoToast && (
        <UndoToastBottom
          message={undoToast.message}
          secondsLeft={Math.max(0, Math.ceil((undoToast.expiresAt - undoNow) / 1000))}
          onUndo={handleUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}

      <DeleteConfirmModal
        open={Boolean(deleteIds && deleteIds.length > 0)}
        count={deleteIds?.length ?? 0}
        itemName="formula"
        onCancel={() => setDeleteIds(null)}
        onConfirm={handleConfirmDelete}
        loading={isDeleting}
      />

      {selecting && selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50">
          <span className="text-sm font-medium text-bright">{selected.size} selected</span>
          <div className="flex gap-2">
            <Button variant="default" onClick={handleBulkConvert}>Convert to Accord</Button>
            <Button variant="danger" onClick={handleBulkDelete}>Delete</Button>
            <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
      )}
    </div>
  );
}
