"use client";

import { useRef, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { importIngredients } from "@/app/actions";
import { readMaterials, type ImportReport } from "@/lib/importMaterials";
import { Modal } from "./Modal";
import { Button, Empty, TableWrap, Td, Th, Tr } from "./ui";
import { amount } from "@/lib/currency";
import { labelize } from "@/lib/format";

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
}: {
  library: Ingredient[];
  open: boolean;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ created: number; updated: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function read(text: string, from?: string) {
    setRaw(text);
    setFileName(from ?? null);
    setDone(null);
    setReport(text.trim() ? readMaterials(text, library) : null);
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => read(String(reader.result ?? ""), file.name);
    reader.readAsText(file);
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
            disabled={rows.length === 0 || busy}
            onClick={run}
          >
            {busy
              ? "Importing…"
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

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={onFile}
            className="text-[11px] text-mute file:mr-2 file:rounded file:border file:border-ink-600 file:bg-ink-800 file:px-2.5 file:py-1 file:text-[11px] file:text-dim"
            aria-label="Choose a file of materials"
          />
          {fileName && <span className="text-[10px] text-mute">{fileName}</span>}
        </div>

        <div>
          <label htmlFor="import-paste">Or paste the table</label>
          <textarea
            id="import-paste"
            rows={5}
            value={raw}
            onChange={(e) => read(e.target.value)}
            placeholder={"Material,CAS,Maker,Family,Note,AED/g,Stock (g)\nIso E Super,54464-57-2,IFF,woody,base,0.42,250"}
            className="font-mono text-[11px]"
          />
          <p className="mt-0.5 text-[10px] text-mute">
            The first row is the header. A file exported from this table imports back
            unchanged, so export, edit in a spreadsheet, and import is a safe round trip.
          </p>
        </div>

        {report && (
          <>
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
              <Empty>Nothing readable yet. A header row and one material is enough.</Empty>
            ) : (
              <div className="-mx-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Material</Th>
                      <Th>Action</Th>
                      <Th>Family</Th>
                      <Th>Note</Th>
                      <Th>Maker</Th>
                      <Th align="right">AED/g</Th>
                      <Th align="right">Stock</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 12).map((r) => (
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
                        <Td className="text-dim">{labelize(r.family)}</Td>
                        <Td className="text-dim">{labelize(r.note)}</Td>
                        <Td className="text-dim">{r.maker ?? "—"}</Td>
                        <Td align="right" mono>
                          {amount(r.pricePerG, 3)}
                        </Td>
                        <Td align="right" mono>
                          {amount(r.stockG, 2)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
                {rows.length > 12 && (
                  <p className="px-4 pt-1.5 text-[10px] text-mute">
                    Showing 12 of {rows.length}. All of them will be imported.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
