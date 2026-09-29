"use client";

import { useRef, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { importIngredients } from "@/app/actions";
import { readMaterials, type ImportReport } from "@/lib/importMaterials";
import { Modal } from "./Modal";
import { Button, Empty, TableWrap, Td, Th, Tr } from "./ui";
import { amount } from "@/lib/currency";
import { labelize } from "@/lib/format";
import { extractFromDocument } from "@/app/actions/extract";

/**
 * Brings a table of materials into the library — a supplier's price list, a
 * spreadsheet, or a file this app exported earlier.
 *
 * Nothing is written until the preview has been read: the dialog says exactly
 * how many materials it would create, how many it would update, and which
 * lines it could not read at all.
 */
export function MaterialImport({
  library,
  open,
  onClose,
  rates,
}: {
  library: Ingredient[];
  open: boolean;
  onClose: () => void;
  rates?: Record<string, number>;
}) {
  const [raw, setRaw] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | boolean>(false);
  const [error, setError] = useState<string | null>(null);
  /** Only consulted for a bare list, where nothing says whether you own it. */
  const [listStatus, setListStatus] = useState<"owned" | "wishlist">("wishlist");
  const [importPage, setImportPage] = useState(1);
  const [done, setDone] = useState<{ created: number; updated: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const MAX_BYTES = 4 * 1024 * 1024;

  function read(text: string, from?: string, status = listStatus) {
    setRaw(text);
    setFileName(from ?? null);
    setDone(null);
    setImportPage(1);
    setReport(text.trim() ? readMaterials(text, library, status, rates) : null);
  }

  function changeListStatus(status: "owned" | "wishlist") {
    setListStatus(status);
    if (raw.trim()) setReport(readMaterials(raw, library, status, rates));
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(`Reading ${file.name}…`);
    
    try {
      const isDoc = file.type === "application/pdf" || file.type.startsWith("image/");
      if (!isDoc) {
        const content = await file.text();
        read(content, file.name);
        return;
      }
      
      if (file.size > MAX_BYTES) {
        setError(`${file.name} is ${(file.size / 1e6).toFixed(1)} MB. Images and PDFs must be under 4 MB.`);
        return;
      }
      
      setBusy(`Scanning ${file.name}…`);
      const fd = new FormData();
      fd.append("file", file);
      const doc = await extractFromDocument(fd);
      
      // Convert extracted lines to a simple CSV text so `readMaterials` can parse it.
      let csv = "Material,CAS\n";
      for (const line of doc.lines) {
        csv += `"${line.name.replace(/"/g, '""')}","${line.cas ?? ""}"\n`;
      }
      read(csv, file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setRaw("");
    setReport(null);
    setFileName(null);
    setDone(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function run() {
    if (!report || report.rows.length === 0) return;
    setBusy(true);
    const res = await importIngredients(report.rows, report.fields);
    setBusy(false);
    setDone(res);
    setRaw("");
    setReport(null);
    setFileName(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const rows = report?.rows ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="xl"
      title="Import materials"
      subtitle="CSV, tab-separated or semicolon — a file, or pasted straight from a spreadsheet"
      footer={
        <div key="import-actions" className="contents">
          <Button
            type="button"
            variant="primary"
            disabled={rows.length === 0 || !!busy}
            onClick={run}
          >
            {busy
              ? (typeof busy === "string" ? busy : "Importing…")
              : rows.length === 0
                ? "Nothing to import"
                : `Import ${rows.length} material${rows.length === 1 ? "" : "s"}`}
          </Button>
          <Button type="button" onClick={onClose}>
            Close
          </Button>
          {raw && (
            <span className="ml-auto">
              <Button type="button" onClick={reset}>
                Clear
              </Button>
            </span>
          )}
        </div>
      }
    >
      <div className="space-y-3 p-4">
        {done && (
          <p className="rounded border border-ok/30 bg-ok/10 px-3 py-2 text-[11px] text-ok">
            Imported — {done.created} created, {done.updated} updated. They are in the library now.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Left: Paste Area */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="import-paste" className="text-[11px] font-semibold uppercase tracking-wider text-mute">
              Paste raw text, CSV or table
            </label>
            <textarea
              id="import-paste"
              rows={6}
              value={raw}
              onChange={(e) => read(e.target.value)}
              placeholder={
                "A table:\nMaterial,CAS,Maker,Family,Note,AED/g,Stock (g)\nIso E Super,54464-57-2,IFF,woody,base,0.42,250\n\nor just a list of names:\nIso E Super\nCashmeran\nJavanol"
              }
              className="font-mono text-[11px] leading-relaxed resize-none transition-colors border border-ink-700 bg-ink-900 rounded p-2 focus:border-gold focus:outline-none w-full"
            />
            <p className="text-[9px] text-mute leading-snug">
              A table needs a header row. A file exported from this page imports back unchanged. A plain list of names works too.
            </p>
          </div>

          {/* Right: Upload Area */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-mute">
              Or upload a document
            </label>
            <label className="group relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded border border-dashed border-ink-600 bg-ink-850 hover:bg-ink-800 transition-all hover:border-gold/50 min-h-[140px]">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.csv,.pdf,image/*"
                className="absolute inset-0 opacity-0 cursor-pointer"
                onChange={onFile}
              />
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-900 border border-ink-700 text-dim group-hover:text-gold group-hover:border-gold/30 transition-colors shadow-sm">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              </div>
              <div className="text-center">
                <span className="block text-[11px] font-medium text-bright group-hover:text-gold transition-colors">Choose file to upload</span>
                <span className="mt-0.5 block text-[9px] text-mute">PDF, PNG, JPG, or CSV</span>
                {fileName && <span className="mt-1 block text-[10px] text-ok font-mono">{fileName}</span>}
              </div>
            </label>
          </div>
        </div>

        {error && (
          <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-[11px] text-danger">
            {error}
          </p>
        )}

        {report && (
          <>
            {report.mode === "list" && (
              <div className="flex flex-wrap items-center gap-2 rounded border border-ink-700 bg-ink-850 px-3 py-2 text-[11px]">
                <span className="text-mute">
                  Read as a list of names. Everything else takes the defaults of the
                  material form, for you to correct later.
                </span>
                <label className="ml-auto mb-0 flex items-center gap-1.5 normal-case tracking-normal">
                  <span className="text-mute">Bring them in as</span>
                  <select
                    value={listStatus}
                    onChange={(e) => changeListStatus(e.target.value as "owned" | "wishlist")}
                    className="w-auto"
                  >
                    <option value="wishlist">Wishlist — not bought yet</option>
                    <option value="owned">Owned</option>
                  </select>
                </label>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-ink-700 bg-ink-850 px-3 py-2 text-[11px]">
              <span>
                <span className="num text-ok">{report.created}</span>{" "}
                <span className="text-mute">to create</span>
              </span>
              <span>
                <span className="num text-gold">{report.updated}</span>{" "}
                <span className="text-mute">to update</span>
              </span>
              {report.skipped.length > 0 && (
                <span>
                  <span className="num text-danger">{report.skipped.length}</span>{" "}
                  <span className="text-mute">skipped</span>
                </span>
              )}
              {report.unknownColumns.length > 0 && (
                <span className="text-mute">
                  ignored columns: {report.unknownColumns.join(", ")}
                </span>
              )}
            </div>

            {report.skipped.length > 0 && (
              <ul className="space-y-0.5 text-[10px] text-danger">
                {report.skipped.slice(0, 6).map((s) => (
                  <li key={s.line}>
                    Line {s.line}: {s.reason}
                  </li>
                ))}
                {report.skipped.length > 6 && (
                  <li className="text-mute">…and {report.skipped.length - 6} more.</li>
                )}
              </ul>
            )}

            {rows.length === 0 ? (
              <Empty>
                Nothing readable yet. One material name on a line is enough.
              </Empty>
            ) : (() => {
              const PAGE = 20;
              const totalPages = Math.ceil(rows.length / PAGE);
              return (
              <div className="-mx-4">
                <div className="max-h-[340px] overflow-y-auto">
                  <TableWrap>
                    <thead className="sticky top-0 z-10 bg-ink-900">
                      <tr>
                        <Th>Material</Th>
                        <Th>Action</Th>
                        {report.mode === "table" && (
                          <>
                            <Th>Family</Th>
                            <Th>Note</Th>
                            <Th>Maker</Th>
                            <Th align="right">AED/g</Th>
                            <Th align="right">Stock</Th>
                          </>
                        )}
                        {report.mode === "list" && <Th>Status</Th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice((importPage - 1) * PAGE, importPage * PAGE).map((r) => (
                        <Tr key={r.name}>
                          <Td>
                            <span className="text-bright">{r.name}</span>
                          </Td>
                          <Td>
                            {r.id ? (
                              <span className="text-gold">update</span>
                            ) : (
                              <span className="text-ok">new</span>
                            )}
                          </Td>
                          {report.mode === "table" && (
                            <>
                              <Td className="text-dim">{labelize(r.family)}</Td>
                              <Td className="text-dim">{labelize(r.note)}</Td>
                              <Td className="text-dim">{r.maker ?? "—"}</Td>
                              <Td align="right" mono>
                                {amount(r.pricePerG, 2)}
                              </Td>
                              <Td align="right" mono>
                                {amount(r.stockG, 2)}
                              </Td>
                            </>
                          )}
                          {report.mode === "list" && (
                            <Td className={r.owned ? "text-ok" : "text-warn"}>
                              {r.owned ? "Owned" : "Wishlist"}
                            </Td>
                          )}
                        </Tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 pt-2">
                    <span className="text-[10px] text-mute">
                      Page {importPage} of {totalPages} · {rows.length} materials
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        disabled={importPage <= 1}
                        onClick={() => setImportPage((p) => Math.max(1, p - 1))}
                      >
                        ← Prev
                      </Button>
                      <Button
                        type="button"
                        disabled={importPage >= totalPages}
                        onClick={() => setImportPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next →
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              );
            })()}
          </>
        )}
      </div>
    </Modal>
  );
}
