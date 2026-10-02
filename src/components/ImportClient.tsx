"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Component, Ingredient } from "@/db/schema";
import {
  matchIngredient,
  parseFormulaText,
  type ParsedLine,
  type Confidence,
} from "@/lib/parseFormula";
import { extractFromDocument } from "@/app/actions/extract";
import { createQuickIngredient, saveAccord, saveFormula } from "@/app/actions";
import { ImportMaterialPicker } from "./ImportMaterialPicker";
import { Button, Empty, Panel, TableWrap, Td, Th, Tr } from "./ui";

type Target = "formula" | "accord";

interface Row extends ParsedLine {
  key: string;
  /** Chosen ingredient id, "" when unresolved, "__new__" to create it. */
  refId: string;
  confidence: Confidence;
  matchReason?: string;
  matchedName?: string;
}

const MAX_BYTES = 4 * 1024 * 1024;

export function ImportClient({
  ingredients,
  onClose,
  initialTarget = "formula",
  initialName = "",
  importCsvColumns = "Name,Parts,Dilution,CAS,Comment",
}: {
  ingredients: Ingredient[];
  onClose?: () => void;
  initialTarget?: Target;
  initialName?: string;
  importCsvColumns?: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Target>(initialTarget);
  const [text, setText] = useState("");
  const [name, setName] = useState(initialName);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toRows = (lines: ParsedLine[]): Row[] =>
    lines.map((l, idx) => {
      const { match, confidence, reason } = matchIngredient(l.name, ingredients, l.cas);
      return {
        ...l,
        key: `${idx}-${l.name}`,
        refId: match?.id ?? "__new__",
        confidence: match ? confidence : "none",
        matchReason: reason,
        matchedName: match?.name,
      };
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
      const fd = new FormData();
      fd.append("file", file);
      const doc = await extractFromDocument(fd);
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
  const newWishlistCount = (rows ?? []).filter((r) => r.refId === "__new__" && r.parts > 0).length;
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
        if (refId === "__new__") {
          refId = await createQuickIngredient({
            name: r.name,
            cas: r.cas,
            dilution: r.dilution ?? 100,
            comment: r.comment,
          });
        }
        if (!refId) continue;
        components.push({
          kind: "ingredient",
          refId,
          parts: r.parts,
          dilution: r.dilution ?? 100,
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
        fd.set("brief", "Imported composition.");
        await saveFormula(fd);
      } else {
        fd.set("family", "woody");
        await saveAccord(fd);
        if (onClose) onClose();
        else router.push("/accords");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex items-center justify-between pb-1 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
          <p className="text-[12px] text-mute">
            Paste text or upload a file to import a formula or accord.
          </p>
          <button
            type="button"
            onClick={() => {
              const cols = importCsvColumns.split(",").map(c => c.trim());
              const dummy1 = cols.map(c => c.toLowerCase() === "name" ? "Ambroxan" : c.toLowerCase() === "parts" ? "100" : c.toLowerCase() === "dilution" ? "10" : c.toLowerCase() === "cas" ? "6790-58-5" : c.toLowerCase() === "comment" ? "Base note" : "").join(",");
              const dummy2 = cols.map(c => c.toLowerCase() === "name" ? "Bergamot EO" : c.toLowerCase() === "parts" ? "200" : c.toLowerCase() === "dilution" ? "100" : c.toLowerCase() === "cas" ? "" : c.toLowerCase() === "comment" ? "Top note" : "").join(",");
              const dummy3 = cols.map(c => c.toLowerCase() === "name" ? "Iso E Super" : c.toLowerCase() === "parts" ? "150" : c.toLowerCase() === "dilution" ? "100" : c.toLowerCase() === "cas" ? "54464-57-2" : c.toLowerCase() === "comment" ? "" : "").join(",");
              const csv = `${importCsvColumns}\n${dummy1}\n${dummy2}\n${dummy3}\n`;
              const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "perfumery_import_template.csv";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }}
            className="text-[11px] font-medium text-jade hover:text-bright transition-colors flex items-center gap-1"
          >
            Download CSV template
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium text-dim">
            Import as
          </span>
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
          <label className="text-[11px] font-medium text-mute">
            Paste raw text, CSV or table
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            className="font-mono text-[11px] leading-relaxed resize-none transition-colors border border-ink-700 bg-ink-900 rounded p-2 focus:border-jade focus:outline-none"
            placeholder={
              "# Chypre Trial\n\n| Material | CAS# | Parts |\n|---|---|---|\n| Bergamot | 8007-75-8 | 18 |\n| Hedion | 24851-98-7 | 40 |\n| Oakmoss 10% | | 4 |"
            }
          />
          <div className="flex justify-end">
            <Button type="button" onClick={readText} disabled={!text.trim()}>
              Parse Text
            </Button>
          </div>
        </div>

        {/* Right: Upload Area */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-medium text-mute">
            Or upload a document
          </label>
          <label className="group relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded border border-dashed border-ink-600 bg-ink-850 hover:bg-ink-800 transition-all hover:border-jade/50">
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
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-900 border border-ink-700 text-dim group-hover:text-jade group-hover:border-jade/30 transition-colors shadow-sm">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
            </div>
            <div className="text-center px-4">
              <span className="block text-[12px] font-medium text-bright group-hover:text-jade transition-colors">
                {busy ?? "Click to browse or drag and drop"}
              </span>
              <span className="mt-1 block text-[10px] text-mute">
                Text, CSV &amp; Markdown are parsed locally with auto-detection.
                <br />
                Images and PDFs are transcribed with vision AI.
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
          title={`Review — ${usable.length} of ${rows.length} mapped${
            newWishlistCount > 0 ? ` (${newWishlistCount} new to wishlist)` : ""
          }`}
          right={
            <div className="flex items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name this composition"
                className="w-48"
              />
              <Button
                variant="primary"
                onClick={save}
                disabled={saving || usable.length === 0}
              >
                {saving ? "Saving…" : `Create ${target}`}
              </Button>
            </div>
          }
        >
          {/* Informational Banner */}
          <div className="border-b border-ink-800 bg-ink-950/60 px-3 py-2 text-[11px] text-dim flex flex-wrap items-center justify-between gap-2">
            <span>
              Materials are autodetected against your library by <strong>CAS#</strong>, exact name,
              or <strong>fuzzy typo matching</strong>.
            </span>
            {newWishlistCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-700/50 bg-indigo-950/60 px-2.5 py-0.5 text-[10px] font-medium text-indigo-300">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                {newWishlistCount} missing material{newWishlistCount === 1 ? "" : "s"} will be created as Wishlist items
              </span>
            )}
          </div>

          {unresolved.length > 0 && (
            <p className="border-b border-ink-700 px-3 py-2 text-[11px] text-warn">
              {unresolved.length} line{unresolved.length === 1 ? "" : "s"} did not match
              anything in your library. Pick a material, choose “create as wishlist”, or leave it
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
                  <Th>Autodetection</Th>
                  <Th>Maps to</Th>
                  <Th align="right">Parts</Th>
                  <Th align="right">Dil %</Th>
                  <Th>Comment</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const isNewWishlist = r.refId === "__new__";
                  const isCasMatch = r.matchReason?.startsWith("CAS");

                  return (
                    <Tr
                      key={r.key}
                      className={isNewWishlist ? "bg-indigo-950/15" : undefined}
                    >
                      <Td>
                        <div className="font-medium text-bright">{r.name}</div>
                        {r.cas && (
                          <div className="text-[10px] font-mono text-cyan-400/90 mt-0.5 flex items-center gap-1">
                            <span className="rounded bg-cyan-950/80 px-1 py-0.2 border border-cyan-800/60">
                              CAS {r.cas}
                            </span>
                          </div>
                        )}
                      </Td>
                      <Td>
                        {isNewWishlist ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-indigo-700/60 bg-indigo-950/80 px-1.5 py-0.5 text-[9px] font-medium text-indigo-300 shadow-sm">
                              <span className="text-xs leading-none">+</span> Wishlist
                            </span>
                            <span className="block text-[9px] text-mute">
                              Will import to wishlist
                            </span>
                          </div>
                        ) : isCasMatch ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-cyan-700/60 bg-cyan-950/80 px-1.5 py-0.5 text-[9px] font-medium text-cyan-300 shadow-sm">
                              CAS Match
                            </span>
                            <span className="block text-[9px] text-dim">{r.matchReason}</span>
                          </div>
                        ) : r.confidence === "exact" ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-700/60 bg-emerald-950/80 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300 shadow-sm">
                              Exact Match
                            </span>
                            {r.matchedName &&
                              r.matchedName.toLowerCase() !== r.name.toLowerCase() && (
                                <span className="block text-[9px] text-dim">
                                  as {r.matchedName}
                                </span>
                              )}
                          </div>
                        ) : r.confidence === "close" ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-amber-700/60 bg-amber-950/80 px-1.5 py-0.5 text-[9px] font-medium text-amber-300 shadow-sm">
                              Typo / Close
                            </span>
                            <span className="block text-[9px] text-dim">{r.matchReason}</span>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[9px] font-medium text-mute shadow-sm">
                              Guess
                            </span>
                            <span className="block text-[9px] text-dim">{r.matchReason}</span>
                          </div>
                        )}
                      </Td>
                      <Td className="overflow-visible">
                        <ImportMaterialPicker
                          ingredients={ingredients}
                          value={r.refId}
                          originalName={r.name}
                          originalCas={r.cas}
                          onChange={(newRefId, matchedIng) => {
                            patch(i, {
                              refId: newRefId,
                              matchedName: matchedIng?.name,
                              confidence: newRefId === "__new__" ? "none" : matchedIng ? "exact" : "none",
                              matchReason:
                                newRefId === "__new__"
                                  ? "Will import to wishlist"
                                  : matchedIng
                                  ? "Manual selection"
                                  : undefined,
                            });
                          }}
                        />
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
                          min="0.01"
                          max="100"
                          value={r.dilution ?? 100}
                          onChange={(e) =>
                            patch(i, {
                              dilution:
                                e.target.value === "" ? 100 : Number(e.target.value),
                            })
                          }
                          className="num w-16 text-right"
                          placeholder="100"
                        />
                      </Td>
                      <Td className="text-[10px] text-mute">{r.comment ?? "—"}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}

          {notes.length > 0 && (
            <div className="border-t border-ink-700 px-3 py-2">
              <div className="text-[11px] font-medium text-mute">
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
            lists, tab or comma separated. CAS numbers in dedicated columns or inline
            (e.g. <code>CAS 24851-98-7</code>) are detected and matched automatically.
          </p>
          <p>
            <span className="text-dim">Typo tolerance.</span> Misspelled material names (e.g.{" "}
            <code>Hedion</code>, <code>Bergamote</code>, <code>Ambroxane</code>) are automatically
            reconciled with your library.
          </p>
          <p>
            <span className="text-dim">Automatic Wishlist.</span> Any missing materials
            referenced by the formula or accord are imported directly as <strong>Wishlist</strong>{" "}
            items with zero stock so you never lose a line.
          </p>
        </div>
      </Panel>
    </div>
  );
}
