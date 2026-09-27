"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Accord, Component, Ingredient } from "@/db/schema";
import { matchIngredient, parseFormulaText, type ParsedLine } from "@/lib/parseFormula";
import { extractFromDocument } from "@/app/actions/extract";
import { createQuickIngredient, saveAccord, saveFormula } from "@/app/actions";
import { Button, Empty, Panel, TableWrap, Td, Th, Tr } from "./ui";

type Target = "formula" | "accord";
type Confidence = "exact" | "close" | "weak" | "none";

interface Row extends ParsedLine {
  key: string;
  /** Chosen ingredient id, "" when unresolved, "__new__" to create it. */
  refId: string;
  confidence: Confidence;
}

const MAX_BYTES = 4 * 1024 * 1024;

export function ImportClient({
  ingredients,
  accords,
  onClose,
}: {
  ingredients: Ingredient[];
  accords: Accord[];
  onClose?: () => void;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Target>("formula");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toRows = (lines: ParsedLine[]): Row[] =>
    lines.map((l, idx) => {
      const { match, confidence } = matchIngredient(l.name, ingredients);
      return { ...l, key: `${idx}-${l.name}`, refId: match?.id ?? "", confidence };
    });

  function applyDoc(
    doc: { name?: string; lines: ParsedLine[]; skipped: string[] },
    extra: string[] = [],
  ) {
    setRows(toRows(doc.lines));
    setName((n) => n || doc.name || "");
    setNotes([...doc.skipped, ...extra]);
    if (doc.lines.length === 0) {
      setError("Nothing that looked like a formula line was found.");
    }
  }

  function readText() {
    setError(null);
    applyDoc(parseFormulaText(text));
  }

  async function onFile(file: File) {
    setError(null);
    setBusy(`Reading ${file.name}…`);
    try {
      const isDoc = file.type === "application/pdf" || file.type.startsWith("image/");
      if (!isDoc) {
        // Text and markdown are parsed locally: no model, no upload, no cost.
        const content = await file.text();
        setText(content);
        applyDoc(parseFormulaText(content));
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(
          `${file.name} is ${(file.size / 1e6).toFixed(1)} MB. Images and PDFs must be under 4 MB — try a smaller scan.`,
        );
        return;
      }
      setBusy(`Scanning ${file.name}…`);
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new Error("Could not read the file"));
        r.readAsDataURL(file);
      });
      const doc = await extractFromDocument(dataUrl, file.type);
      applyDoc(
        doc,
        doc.unreadable.map((u) => `unreadable: ${u}`),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    } finally {
      setBusy(null);
    }
  }

  const patch = (i: number, next: Partial<Row>) =>
    setRows((r) => r?.map((x, k) => (k === i ? { ...x, ...next } : x)) ?? null);

  const usable = (rows ?? []).filter((r) => r.refId && r.parts > 0);
  const unresolved = (rows ?? []).filter((r) => !r.refId);

  async function save() {
    if (!rows) return;
    setSaving(true);
    setError(null);
    try {
      const components: Component[] = [];
      for (const r of rows) {
        if (!r.parts || r.parts <= 0) continue;
        let refId = r.refId;
        if (refId === "__new__") refId = await createQuickIngredient(r.name);
        if (!refId) continue;
        components.push({
          kind: "ingredient",
          refId,
          parts: r.parts,
          dilution: r.dilution,
          comment: r.comment,
        });
      }
      if (components.length === 0) {
        setError("No lines are mapped to a material yet.");
        return;
      }

      const fd = new FormData();
      fd.set("name", name.trim() || "Imported composition");
      fd.set("components", JSON.stringify(components));
      if (target === "formula") {
        fd.set("version", "1");
        fd.set("status", "concept");
        fd.set("concentration", "20");
        fd.set("brief", "Imported.");
        await saveFormula(fd);
      } else {
        fd.set("family", "woody");
        await saveAccord(fd);
        if (onClose) onClose(); else router.push("/accords");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  const CONF: Record<Confidence, { label: string; cls: string }> = {
    exact: { label: "exact", cls: "text-ok" },
    close: { label: "close", cls: "text-dim" },
    weak: { label: "guess", cls: "text-warn" },
    none: { label: "no match", cls: "text-danger" },
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex items-center justify-between pb-1 pt-2">
        <p className="text-[12px] text-mute">Paste text or upload a file to digitize a formula.</p>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-dim">Import as</span>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value as Target)}
            className="w-32"
          >
            <option value="formula">Formula</option>
            <option value="accord">Accord</option>
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Paste Area */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-mute">Paste raw text or CSV</label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            className="font-mono text-[11px] leading-relaxed resize-none transition-colors border border-ink-700 bg-ink-900 rounded p-2 focus:border-gold focus:outline-none"
            placeholder={"# Chypre Trial\n\n| Material | Parts |\n|---|---|\n| Bergamot | 18 |\n| Oakmoss 1% | 4 |"}
          />
          <div className="flex justify-end">
            <Button type="button" onClick={readText} disabled={!text.trim()}>
              Parse Text
            </Button>
          </div>
        </div>

        {/* Right: Upload Area */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-mute">Or upload a document</label>
          <label className="group relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded border border-dashed border-ink-600 bg-ink-850 hover:bg-ink-800 transition-all hover:border-gold/50">
            <input
              type="file"
              accept=".txt,.md,.csv,.pdf,image/*"
              className="absolute inset-0 opacity-0 cursor-pointer"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(f);
                e.target.value = "";
              }}
            />
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-900 border border-ink-700 text-dim group-hover:text-gold group-hover:border-gold/30 transition-colors shadow-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
            </div>
            <div className="text-center px-4">
              <span className="block text-[12px] font-medium text-bright group-hover:text-gold transition-colors">
                {busy ?? "Click to browse or drag and drop"}
              </span>
              <span className="mt-1 block text-[10px] text-mute">
                Text formats (.txt, .md, .csv) are parsed instantly.<br/>Images and PDFs are sent to Gemini to be transcribed securely.
              </span>
            </div>
          </label>
        </div>
      </div>

      {error && (
          <p className="border-t border-ink-700 px-3 py-2 text-[11px] text-danger">{error}</p>
        )}
      {rows && (
        <Panel
          title={`Review — ${usable.length} of ${rows.length} mapped`}
          right={
            <div className="flex items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name this composition"
                className="w-48"
              />
              <Button variant="primary" onClick={save} disabled={saving || usable.length === 0}>
                {saving ? "Saving…" : `Create ${target}`}
              </Button>
            </div>
          }
        >
          {unresolved.length > 0 && (
            <p className="border-b border-ink-700 px-3 py-2 text-[11px] text-warn">
              {unresolved.length} line{unresolved.length === 1 ? "" : "s"} did not match
              anything in your library. Pick a material, choose “create it”, or leave it
              unset to drop the line.
            </p>
          )}

          {rows.length === 0 ? (
            <Empty>Nothing to review.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Read as</Th>
                  <Th>Match</Th>
                  <Th>Maps to</Th>
                  <Th align="right">Parts</Th>
                  <Th align="right">Dil %</Th>
                  <Th>Comment</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <Tr key={r.key}>
                    <Td className="text-bright">{r.name}</Td>
                    <Td className={`text-[10px] ${CONF[r.confidence].cls}`}>
                      {CONF[r.confidence].label}
                    </Td>
                    <Td>
                      <select
                        value={r.refId}
                        onChange={(e) => patch(i, { refId: e.target.value })}
                        className="w-56"
                      >
                        <option value="">— drop this line —</option>
                        <option value="__new__">+ create “{r.name}”</option>
                        {ingredients.map((ing) => (
                          <option key={ing.id} value={ing.id}>
                            {ing.name}
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td align="right">
                      <input
                        type="number"
                        step="0.01"
                        value={r.parts}
                        onChange={(e) => patch(i, { parts: Number(e.target.value) })}
                        className="num w-20 text-right"
                      />
                    </Td>
                    <Td align="right">
                      <input
                        type="number"
                        step="0.1"
                        value={r.dilution ?? ""}
                        onChange={(e) =>
                          patch(i, {
                            dilution: e.target.value === "" ? undefined : Number(e.target.value),
                          })
                        }
                        className="num w-16 text-right"
                        placeholder="—"
                      />
                    </Td>
                    <Td className="text-[10px] text-mute">{r.comment ?? "—"}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}

          {notes.length > 0 && (
            <div className="border-t border-ink-700 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-mute">
                Not imported — {notes.length}
              </div>
              <ul className="mt-1 space-y-0.5">
                {notes.map((n, i) => (
                  <li key={i} className="truncate text-[10px] text-mute">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}

      <Panel title="What gets read">
        <div className="grid gap-3 p-3 text-[11px] text-mute sm:grid-cols-3">
          <p>
            <span className="text-dim">Text, markdown, CSV.</span> Markdown tables, plain
            lists, tab or comma separated. Totals and header rows are skipped. Parsed
            locally, so nothing leaves the machine.
          </p>
          <p>
            <span className="text-dim">Images and PDFs.</span> Photographs of a bench
            sheet, scans and supplier documents are transcribed by a vision model. Lines
            it cannot read confidently are listed rather than guessed.
          </p>
          <p>
            <span className="text-dim">Nothing saves automatically.</span> Every line is
            matched against your library and shown for correction first. Accords in{" "}
            {accords.length > 0 ? "your library " : ""}the source are not resolved — a
            line becomes a material or is dropped.
          </p>
        </div>
      </Panel>
    </div>
  );
}
