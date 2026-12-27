"use client";

import { useRef, useState } from "react";
import type { Ingredient } from "@/db/schema";
import { grams } from "@/lib/format";
import { fileKind } from "@/lib/formulaImport";
import { matchBuyLines, readBuyList, type BuyList, type BuyRow } from "@/lib/importShopping";
import { Modal } from "./Modal";
import { cannotRead, scanFile } from "./scanImage";
import { useCan } from "./bench-prefs";
import { Button, TableWrap, Td, Th, Tr } from "./ui";

const NOTHING: BuyList = { rows: [], skipped: [] };

/** Puts a list of materials to buy into the batch plan. Nothing is saved to the library. */
export function ShoppingImport({ library, onAdd, onClose }: { library: Ingredient[]; onAdd: (rows: BuyRow[]) => void; onClose: () => void }) {
  const can = useCan();
  /** Images and PDFs go to the AI service, which only people who add things may use. */
  const canScan = (["materials", "oils", "formulas", "accords"] as const).some((m) => can(m, "edit"));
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
    const kind = fileKind(file.name, file.type);
    if (!kind) return setError(cannotRead(file.name));
    if (kind === "text") return read(await file.text());
    if (!canScan) return setError("Choose a CSV or text file, or paste the list.");
    setBusy(true);
    setError(null);
    try {
      const scan = await scanFile(file);
      if (!scan.ok) return setError(scan.error);
      const { doc } = scan;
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
              accept={`.csv,.txt,.tsv,.md${canScan ? ",.pdf,image/*" : ""}`}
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
            {canScan ? "CSV, text, an image or a PDF. Images and PDFs are read by your AI service." : "CSV or text."} Amounts are grams. A material already picked in the plan takes the new amount.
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
