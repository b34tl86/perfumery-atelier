"use client";

import { useRef, useState } from "react";
import { extractFromDocument } from "@/app/actions/extract";
import type { Ingredient } from "@/db/schema";
import { grams } from "@/lib/format";
import { matchBuyLines, readBuyList, type BuyList, type BuyRow } from "@/lib/importShopping";
import { Modal } from "./Modal";
import { Button, TableWrap, Td, Th, Tr } from "./ui";

const MAX_BYTES = 4 * 1024 * 1024;
const NOTHING: BuyList = { rows: [], skipped: [] };

/** Puts a list of materials to buy into the batch plan. Nothing is saved to the library. */
export function ShoppingImport({ library, onAdd, onClose }: { library: Ingredient[]; onAdd: (rows: BuyRow[]) => void; onClose: () => void }) {
  const [raw, setRaw] = useState("");
  const [list, setList] = useState<BuyList>(NOTHING);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const chosen = list.rows.filter((r) => !off.has(r.id));

  const show = (next: BuyList) => {
    setList(next);
    setOff(new Set());
    setError(null);
  };
  const read = (text: string) => {
    setRaw(text);
    show(readBuyList(text, library));
  };

  const onFile = async (file: File) => {
    if (file.type !== "application/pdf" && !file.type.startsWith("image/")) return read(await file.text());
    if (file.size > MAX_BYTES) return setError(`${file.name} is over 4 MB. Try a smaller scan.`);
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const doc = await extractFromDocument(fd);
      setRaw("");
      const found = matchBuyLines(doc.lines.map((l) => ({ name: l.name, grams: l.parts, cas: l.cas })), library);
      show({ rows: found.rows, skipped: [...found.skipped, ...doc.skipped, ...doc.unreadable.map((u) => `${u}: could not be read`)] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      width="xl"
      title="Import a shopping list"
      requireExplicitClose
      subtitle="Materials and grams, added to the batch plan"
      footer={
        <>
          <Button type="button" className="ml-auto" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" disabled={busy || chosen.length === 0} onClick={() => onAdd(chosen)}>
            {busy ? "Reading…" : chosen.length === 0 ? "Nothing to add" : `Add ${chosen.length} to the plan`}
          </Button>
        </>
      }
    >
      <div className="space-y-3 p-4 text-[12px]">
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="shopping-import" className="!mb-0">Paste a list</label>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.tsv,.md,.pdf,image/*"
              className="hidden"
              aria-label="Shopping list file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // the same file can be chosen again after a fix
                if (file) void onFile(file);
              }}
            />
            <Button type="button" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? "Reading…" : "Choose a file"}</Button>
          </div>
          <textarea
            id="shopping-import"
            rows={6}
            value={raw}
            onChange={(e) => read(e.target.value)}
            placeholder={"Material,Grams\nHedione,50\nISO E Super,25"}
            className="w-full font-mono text-[11px]"
          />
          <p className="mt-1 text-mute">
            CSV, text, an image or a PDF. Images and PDFs are read by your AI service. Amounts are grams. A material already picked in the plan takes the new amount.
          </p>
        </div>

        {list.skipped.length > 0 && (
          <div className="text-warn">
            <p>{list.skipped.length} left out</p>
            <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
              {list.skipped.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>
        )}

        {list.rows.length > 0 && (
          <div className="max-h-[340px] overflow-y-auto">
            <TableWrap fit>
              <thead>
                <tr>
                  <Th>Add</Th>
                  <Th>Material</Th>
                  <Th>Read as</Th>
                  <Th align="right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        aria-label={`Add ${r.name}`}
                        checked={!off.has(r.id)}
                        onChange={() => setOff((s) => {
                          const next = new Set(s);
                          if (!next.delete(r.id)) next.add(r.id);
                          return next;
                        })}
                      />
                    </Td>
                    <Td className="text-bright">{r.name}</Td>
                    <Td className={r.sure ? "text-dim" : "text-warn"}>{r.readAs}{!r.sure && " (similar name, check it)"}</Td>
                    <Td align="right" mono>{grams(r.grams)}</Td>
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
