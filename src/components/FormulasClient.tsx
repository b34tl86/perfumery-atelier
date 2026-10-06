"use client";

import Link from "next/link";
import { useState } from "react";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { analyseFormula } from "@/lib/calc";
import { deleteFormula, saveFormula, bulkDelete, bulkConvertFormulasToAccords } from "@/app/actions";
import {
  Button,
  Empty,
  Panel,
  PyramidBar,
  SearchInput,
  StatusTag,
  Stat,
  TableWrap,
  Td,
  Th,
  Tr,
} from "./ui";
import { STATUSES, CLASSIFICATIONS, labelize, n1 } from "@/lib/format";
import { ExportMenu } from "./ExportMenu";
import { amount } from "@/lib/currency";
import type { Column } from "@/lib/export";
import { SYMBOL, money } from "@/lib/currency";

/**
 * Deleting from the list, behind a confirmation in the row itself.
 *
 * A formula takes its evaluations and its batch records with it, and the
 * batches are the reason this asks twice: deleting credits their materials
 * back to stock, which is right, but it also erases what was made and when.
 */
function DeleteFormula({ formula }: { formula: Formula }) {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <Button
        onClick={() => setArmed(true)}
        title={`Delete ${formula.name}`}
        aria-label={`Delete ${formula.name}`}
      >
        ×
      </Button>
    );
  }

  return (
    <span className="flex items-center justify-end gap-1.5">
      <span className="whitespace-nowrap text-[10px] text-danger">delete it?</span>
      <form action={deleteFormula}>
        <input type="hidden" name="id" value={formula.id} />
        <Button type="submit" variant="danger">
          Yes
        </Button>
      </form>
      <Button onClick={() => setArmed(false)}>No</Button>
    </span>
  );
}

export function FormulasClient({
  formulas,
  ingredients,
  accords,
  alcoholPricePerG,
  startNew = false,
}: {
  formulas: Formula[];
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

  const handleBulkConvert = async () => {
    if (selected.size === 0) return;
    await bulkConvertFormulasToAccords(Array.from(selected));
    setSelected(new Set());
    setSelecting(false);
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    if (confirm(`Delete ${selected.size} formulas?`)) {
      await bulkDelete("formulas", Array.from(selected));
      setSelected(new Set());
      setSelecting(false);
    }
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
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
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
                  <Th className="w-10" align="center">
                    <input
                      type="checkbox"
                      checked={selected.size === rows.length && rows.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelected(new Set(rows.map((r) => r.formula.id)));
                        else setSelected(new Set());
                      }}
                      className="accent-jade"
                    />
                  </Th>
                )}
                <Th>Formula</Th>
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
              {rows.map(({ formula: f, analysis: a }) => {
                const breaches = a.ifra.filter((x) => x.ratio > 1).length;
                const near = a.ifra.filter((x) => x.ratio > 0.8 && x.ratio <= 1).length;
                return (
                  <Tr key={f.id}>
                    {selecting && (
                      <Td align="center">
                        <input
                          type="checkbox"
                          checked={selected.has(f.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(f.id);
                            else next.delete(f.id);
                            setSelected(next);
                          }}
                          className="accent-jade"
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
                      {f.code && <span className="num ml-2 text-[10px] text-mute">{f.code}</span>}
                      {f.brief && (
                        <div className="max-w-[360px] truncate text-[10px] text-mute">{f.brief}</div>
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
                      <div className="num mt-0.5 text-[10px] text-mute">
                        {n1(a.pyramid.top)} / {n1(a.pyramid.heart)} / {n1(a.pyramid.base)}
                      </div>
                    </Td>
                    <Td align="right" mono>{money(a.costPerGCompound, { decimals: 3 })}</Td>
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
                      <DeleteFormula formula={f} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>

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
