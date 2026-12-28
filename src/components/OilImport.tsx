"use client";

import { useMemo, useRef, useState } from "react";
import { importOils } from "@/app/actions";
import { amount, fromShown, shownAmount, shownCode } from "@/lib/currency";
import { readOils } from "@/lib/importOils";
import { Modal } from "./Modal";
import { Button, TableWrap, Td, Th, Tr } from "./ui";

type Library = Parameters<typeof readOils>[1];
type Formulas = Parameters<typeof readOils>[2];

/** Adds or updates inspired oils from a table. Nothing is written until the preview has been read. */
export function OilImport({ oils, formulas, onClose }: { oils: Library; formulas: Formulas; onClose: () => void }) {
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const report = useMemo(() => readOils(raw, oils, formulas, { code: shownCode(), aedPerUnit: fromShown(1) }), [raw, oils, formulas]);
  const { rows, skipped, notes } = report;
  const created = rows.filter((r) => !r.id).length;

  const read = (text: string) => {
    setRaw(text);
    setMessage(null);
  };

  const run = async () => {
    setBusy(true);
    try {
      await importOils(rows.map(({ id, set }) => ({ id, set })));
      setRaw("");
      setMessage({ text: `Imported: ${created} added, ${rows.length - created} updated.`, bad: false });
    } catch {
      setMessage({ text: "No answer from the server. Reload the page and check the list before trying again.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  const figure = (now: number | undefined, isNew: boolean, write = amount) => (now === undefined ? <span className="text-mute">{isNew ? "—" : "same"}</span> : write(now));

  return (
    <Modal
      open
      onClose={onClose}
      width="xl"
      title="Import inspired oils"
      requireExplicitClose
      subtitle="A CSV file, or a table pasted straight from a spreadsheet"
      footer={
        <>
          <Button type="button" className="ml-auto" onClick={onClose}>Close</Button>
          <Button type="button" variant="primary" disabled={busy || rows.length === 0} onClick={run}>
            {busy ? "Importing…" : rows.length === 0 ? "Nothing to import" : `Import ${rows.length} ${rows.length === 1 ? "oil" : "oils"}`}
          </Button>
        </>
      }
    >
      <div className="space-y-3 p-4 text-[12px]">
        <p role="status" className={message ? (message.bad ? "text-danger" : "text-bright") : "hidden"}>{message?.text}</p>
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="oil-import" className="!mb-0">Paste a table</label>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.tsv"
              className="hidden"
              aria-label="CSV file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // the same file can be chosen again after a fix
                if (file) read(await file.text());
              }}
            />
            <Button type="button" onClick={() => fileRef.current?.click()}>Choose a CSV file</Button>
          </div>
          <textarea
            id="oil-import"
            rows={6}
            value={raw}
            onChange={(e) => read(e.target.value)}
            placeholder={`Oil,Supplier,Description,Batch ml,Total paid ${shownCode()}\nElysium,Luzi,Citrus and vetiver,100,75`}
            className="w-full font-mono text-[11px]"
          />
          <p className="mt-1 text-mute">
            The first line names the columns. A file exported from this page can be edited and brought back. Prices are in {shownCode()} unless a heading names another currency; a blank cell leaves the oil as it is.
          </p>
        </div>

        {raw.trim() && (
          <p className="text-bright">
            {created} to add, {rows.length - created} to update, {report.unchanged} already the same
            {skipped.length > 0 && <span className="text-warn">, {skipped.length} skipped</span>}
            {report.unknownColumns.length > 0 && <span className="text-mute">. Ignored columns: {report.unknownColumns.join(", ")}</span>}
          </p>
        )}
        {(skipped.length > 0 || notes.length > 0) && (
          <ul className="max-h-32 space-y-0.5 overflow-y-auto text-warn">
            {skipped.map((s) => <li key={s.line}>Line {s.line}: {s.reason}</li>)}
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}

        {rows.length > 0 && (
          <div className="max-h-[340px] overflow-y-auto">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Oil</Th>
                  <Th>Action</Th>
                  <Th>Supplier</Th>
                  <Th align="right">Batch ml</Th>
                  <Th align="right">Total paid {shownCode()}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id ?? `${r.name}|${r.supplier}`}>
                    <Td className="text-bright">{r.name}</Td>
                    <Td className="text-dim">{r.id ? "Update" : "Add"}</Td>
                    <Td className="text-dim">{r.set.supplier ?? r.supplier ?? "—"}</Td>
                    <Td align="right" mono>{figure(r.set.quantity, !r.id)}</Td>
                    <Td align="right" mono>{figure(r.set.price, !r.id, shownAmount)}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </div>
    </Modal>
  );
}
