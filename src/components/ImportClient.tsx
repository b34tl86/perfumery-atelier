"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { importComposition } from "@/app/actions";
import type { Ingredient } from "@/db/schema";
import { NEW, fileKind, isReady, lineState, toImportLine, totalAgrees, type ImportLine } from "@/lib/formulaImport";
import { parseFormulaText, type ParsedDoc } from "@/lib/parseFormula";
import { Icon } from "./icons";
import { ImportMaterialPicker } from "./ImportMaterialPicker";
import { Modal } from "./Modal";
import { cannotRead, scanFile } from "./scanImage";
import { Button, NumberInput, PageHeader } from "./ui";

type Target = "formula" | "accord";
/** What the lines were read from, kept beside them so they can be compared. */
type Source = { kind: "image" | "pdf"; name: string; url: string } | { kind: "text"; name: string; text: string };

const round = (n: number) => String(Math.round(n * 1000) / 1000);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Brings in a formula or accord: add the source, check each line against it,
 * then create it. Nothing is saved before the last step, and no line is left
 * out without the owner removing it.
 */
export function ImportClient({ ingredients, onClose, initialTarget = "formula" }: {
  ingredients: Ingredient[];
  /** Given when it opens as a window. Without it, it is a page. */
  onClose?: () => void;
  initialTarget?: Target;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Target>(initialTarget);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [lines, setLines] = useState<ImportLine[] | null>(null);
  const [stated, setStated] = useState<number | undefined>();
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [removed, setRemoved] = useState<{ line: ImportLine; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const nextKey = useRef(0);

  const url = source && source.kind !== "text" ? source.url : null;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const blank = (lineName: string, reason?: string): ImportLine => ({
    key: `l${nextKey.current++}`, name: lineName.slice(0, 300), parts: 0, dilution: 100, refId: "", confidence: "none", reason,
  });

  function review(doc: ParsedDoc, unreadable: string[] = []) {
    const read = doc.lines.map((l) => toImportLine(l, ingredients, `l${nextKey.current++}`));
    const unclear = unreadable.map((u) => blank(u, "Could not be read clearly"));
    if (read.length + unclear.length === 0) {
      setError({ text: "No formula lines were found. Each line needs a material and an amount, such as Hedione 40." });
      return;
    }
    setLines([...read, ...unclear]);
    setStated(doc.total);
    setLeftOut(doc.skipped);
    setRemoved(null);
    setName((n) => n || doc.name || "");
  }

  async function readFile(f: File) {
    if (busy) return;
    setError(null);
    const kind = fileKind(f.name, f.type);
    if (!kind) return setError({ text: cannotRead(f.name) });
    if (kind === "text") {
      const content = await f.text();
      setText(content);
      setFile(null);
      setSource({ kind: "text", name: f.name, text: content });
      return review(parseFormulaText(content));
    }
    setFile(f);
    setSource({ kind, name: f.name, url: URL.createObjectURL(f) });
    setBusy(true);
    const scan = await scanFile(f);
    setBusy(false);
    if (scan.ok) review(scan.doc, scan.doc.unreadable);
    else setError({ text: scan.error, detail: scan.detail });
  }

  function readText() {
    setError(null);
    setFile(null);
    setSource({ kind: "text", name: "Pasted text", text });
    review(parseFormulaText(text));
  }

  function startOver() {
    if (!window.confirm("Go back and add a different source? Your changes to these lines will be lost.")) return;
    setLines(null);
    setFile(null);
    setSource(null);
    setError(null);
    setName("");
  }

  // A copied screenshot can be pasted anywhere on the first step.
  useEffect(() => {
    if (lines) return;
    const onPaste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files[0];
      if (!f) return;
      e.preventDefault();
      void readFile(f);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  const patch = (key: string, next: Partial<ImportLine>) => setLines((all) => all?.map((l) => (l.key === key ? { ...l, ...next } : l)) ?? null);

  /** A corrected name is looked up again, unless the owner already chose the material. */
  function rename(l: ImportLine, to: string) {
    const clean = to.trim();
    if (!clean || clean === l.name) return;
    if (l.confirmed) return patch(l.key, { name: clean });
    const again = toImportLine({ name: clean, parts: l.parts }, ingredients, l.key);
    patch(l.key, { name: clean, refId: again.refId, confidence: again.confidence, reason: again.reason, cas: undefined });
  }

  function remove(l: ImportLine) {
    if (!lines) return;
    setRemoved({ line: l, at: lines.indexOf(l) });
    setLines(lines.filter((x) => x !== l));
  }

  function undoRemove() {
    if (!removed || !lines) return;
    setLines(lines.toSpliced(removed.at, 0, removed.line));
    setRemoved(null);
  }

  async function create() {
    if (!lines || saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await importComposition({ target, name, lines });
      if (saved.ok) {
        onClose?.();
        router.push(saved.path);
        return;
      }
      setError({ text: saved.error });
    } catch {
      setError({ text: "The app did not answer, so it may or may not be saved. Look in the library before you try again." });
    }
    setSaving(false);
  }

  const waiting = (lines ?? []).filter((l) => !isReady(l));
  const newNames = new Set((lines ?? []).filter((l) => l.refId === NEW).map((l) => l.name.trim().toLowerCase()));
  const sum = (lines ?? []).reduce((s, l) => s + (l.parts > 0 ? l.parts : 0), 0);
  const agrees = totalAgrees(lines ?? [], stated);

  function showNext() {
    const row = list.current?.querySelector<HTMLElement>(`[data-line="${waiting[0]?.key}"]`);
    row?.scrollIntoView({ block: "center" });
    row?.querySelector<HTMLElement>("[data-fix]")?.focus({ preventScroll: true });
  }

  const problem = error && (
    <div role="alert" className="text-[13px]">
      <p className="text-danger">{error.text}</p>
      {error.detail && (
        <details className="mt-1 text-[12px] text-dim">
          <summary className="cursor-pointer">What each AI answered</summary>
          <p className="mt-1 break-words">{error.detail}</p>
        </details>
      )}
    </div>
  );

  const add = (
    <div
      className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) void readFile(f);
      }}
    >
      <input
        ref={picker}
        type="file"
        accept=".txt,.md,.csv,.tsv,.pdf,.heic,.heif,image/*"
        className="hidden"
        aria-label="Formula file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // the same file can be chosen again
          if (f) void readFile(f);
        }}
      />
      <section
        aria-label="Photo or file"
        aria-busy={busy}
        className={`flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-[16px] border border-dashed p-5 text-center transition-colors ${dragging ? "border-bright bg-ink-800" : "border-ink-600 bg-ink-850"}`}
      >
        {file && source?.kind === "image" && <Photo key={source.url} url={source.url} name={source.name} className="max-h-40" />}
        {busy ? (
          <div role="status">
            <p className="text-[15px] text-bright">Reading {file?.name}</p>
            <p className="mt-1 text-[12.5px] text-dim">This can take up to a minute.</p>
            <div aria-hidden className="mx-auto mt-4 h-1 w-40 rounded-full bg-dim motion-safe:animate-pulse" />
          </div>
        ) : (
          <>
            {problem ?? (
              <div>
                <p className="text-[15px] text-bright">{dragging ? "Drop it to read it" : "Drop a photo or file here"}</p>
                <p className="mt-1 text-[12.5px] text-dim">Photo, screenshot, PDF, text or CSV. You can also paste a copied image.</p>
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {error && file && <Button type="button" variant="primary" onClick={() => void readFile(file)}>Try again</Button>}
              <Button type="button" variant={error && file ? "default" : "primary"} onClick={() => picker.current?.click()}>
                {error && file ? "Choose another" : "Choose a file"}
              </Button>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col">
        <label htmlFor="import-text" className="text-[13px] text-bright">Or paste the formula as text</label>
        <textarea
          id="import-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="mt-2 min-h-[180px] w-full flex-1 resize-y font-mono text-[12px] leading-relaxed"
          placeholder={"Citrus Chypre\nBergamot 18\nHedione 40\nOakmoss 10% in DPG 4\nTotal 62"}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-dim">Read on this device, without AI.</p>
          <Button type="button" onClick={readText} disabled={busy || !text.trim()}>Read text</Button>
        </div>
      </section>
    </div>
  );

  const check = lines && (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-0 lg:self-start" aria-label="Source">
        <details open className="m-fold">
          <summary><span>Source</span><span className="m-fold-note">{source?.name}</span></summary>
          {source?.kind === "image" && (
            <a href={source.url} target="_blank" rel="noreferrer" title="Open full size" className="block">
              <Photo url={source.url} name={source.name} className="max-h-[36vh] lg:max-h-[52vh]" />
            </a>
          )}
          {source?.kind === "pdf" && <a href={source.url} target="_blank" rel="noreferrer" className="text-[13px] text-bright underline">Open the PDF beside this window</a>}
          {source?.kind === "text" && <pre className="max-h-[36vh] overflow-auto whitespace-pre-wrap break-words rounded-[12px] bg-ink-850 p-3 font-mono text-[12px] leading-relaxed text-dim lg:max-h-[52vh]">{source.text}</pre>}
        </details>
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-52 text-[12px] text-dim">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Imported composition" className="mt-1 w-full" />
          </label>
          <div className="m-seg" role="group" aria-label="Create as">
            {(["formula", "accord"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={t === target} onClick={() => setTarget(t)} className={t === target ? "m-bevel-raised font-medium !text-bright" : ""}>
                {t === "formula" ? "Formula" : "Accord"}
              </button>
            ))}
          </div>
        </div>

        <div aria-hidden className={`${ROW} mt-5 border-b border-ink-700 pb-1.5 text-[11px] text-dim max-sm:hidden`}>
          <span>Read as</span><span>Material</span><span className="text-right">Parts</span><span className="text-right">Strength %</span><span />
        </div>
        <ul ref={list} className="max-sm:mt-3 max-sm:border-t max-sm:border-ink-700">
          {lines.map((l) => {
            const state = lineState(l);
            return (
              <li key={l.key} data-line={l.key} className={`${ROW} border-b border-ink-800 py-2.5`}>
                <div className="min-w-0 max-sm:col-span-2">
                  <input
                    key={l.name}
                    defaultValue={l.name}
                    onBlur={(e) => { if (e.target.value.trim()) rename(l, e.target.value); else e.target.value = l.name; }}
                    aria-label="Name as read"
                    placeholder="Material name"
                    className="w-full"
                  />
                  {(l.cas || l.comment) && <p className="mt-1 break-words text-[11px] text-dim">{[l.cas && `CAS ${l.cas}`, l.comment].filter(Boolean).join(" · ")}</p>}
                </div>
                <div className="min-w-0 max-sm:order-1 max-sm:col-span-3" {...(state === "unset" ? { "data-fix": true, tabIndex: -1 } : {})}>
                  <ImportMaterialPicker
                    ingredients={ingredients}
                    value={l.refId}
                    originalName={l.name}
                    originalCas={l.cas}
                    onChange={(id, picked, typed) => {
                      if (!id) return remove(l);
                      patch(l.key, { refId: id, confirmed: true, confidence: picked ? "exact" : "none", reason: undefined, ...(typed ? { name: typed } : {}) });
                    }}
                  />
                  {state === "check" && (
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-warn">
                      Is this the same material?
                      <button data-fix type="button" onClick={() => patch(l.key, { confirmed: true })} className="tap font-medium text-bright underline">Yes, it is</button>
                    </p>
                  )}
                  {state === "new" && <p className="mt-1 text-[11.5px] text-dim">Not in your library. It is added to your wishlist.</p>}
                  {state === "unset" && <p className="mt-1 text-[11.5px] text-warn">{l.reason ? `${l.reason}. ` : ""}Choose the material.</p>}
                  {state === "amount" && <p className="mt-1 text-[11.5px] text-warn">{l.reason && !l.refId ? `${l.reason}. ` : ""}{l.parts > 0 ? "Strength must be above 0 and up to 100." : "Enter the parts, or remove the line."}</p>}
                </div>
                <label className="max-sm:order-2 max-sm:text-[11px] max-sm:text-dim">
                  <span className="sm:sr-only">Parts</span>
                  <NumberInput {...(state === "amount" && !(l.parts > 0) ? { "data-fix": true } : {})} step="any" min="0" value={l.parts} onChange={(e) => patch(l.key, { parts: Number(e.target.value) })} className="num w-full text-right" />
                </label>
                <label className="max-sm:order-2 max-sm:text-[11px] max-sm:text-dim">
                  <span className="sm:sr-only">Strength %</span>
                  <NumberInput {...(state === "amount" && l.parts > 0 ? { "data-fix": true } : {})} step="any" min="0" max="100" value={l.dilution} onChange={(e) => patch(l.key, { dilution: Number(e.target.value) })} className="num w-full text-right" />
                </label>
                <button type="button" onClick={() => remove(l)} aria-label={`Remove ${l.name || "line"}`} title="Remove line" className="tap grid h-8 w-8 place-items-center justify-self-end rounded-full text-dim hover:bg-ink-800 hover:text-bright">
                  <Icon name="close" width={14} height={14} />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-[12.5px] text-dim">
          <Button type="button" onClick={() => setLines([...lines, blank("")])}>Add a line</Button>
          {removed && (
            <span role="status">Removed {removed.line.name || "a line"}. <button type="button" onClick={undoRemove} className="tap font-medium text-bright underline">Undo</button></span>
          )}
        </div>

        {leftOut.length > 0 && (
          <section className="mt-5 text-[12.5px]">
            <h3 className="text-bright">Not read as lines</h3>
            <ul className="mt-1">
              {leftOut.map((s, i) => (
                <li key={`${i}-${s}`} className="flex items-center justify-between gap-3 border-b border-ink-800 py-1.5 text-dim">
                  <span className="min-w-0 break-words">{s}</span>
                  <button
                    type="button"
                    className="tap shrink-0 font-medium text-bright underline"
                    onClick={() => {
                      setLines([...lines, blank(s)]);
                      setLeftOut(leftOut.filter((_, k) => k !== i));
                    }}
                  >
                    Add as a line
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );

  const actions = lines && (
    <>
      <Button type="button" onClick={startOver} disabled={saving}>Start over</Button>
      <div className="min-w-0 flex-1 basis-60 text-[12.5px] text-dim" aria-live="polite">
        {error ? problem : (
          <>
            <p>
              <span className="num text-bright">{round(sum)}</span> parts in {plural(lines.length, "line")}
              {agrees === true && <span className="text-ok">, same as the source</span>}
              {agrees === false && <span className="text-warn">, but the source says {round(stated!)}</span>}
            </p>
            {newNames.size > 0 && <p>{plural(newNames.size, "new material")} for your wishlist</p>}
          </>
        )}
      </div>
      {waiting.length > 0 && <Button type="button" onClick={showNext}>{plural(waiting.length, "line")} to check</Button>}
      <Button type="button" variant="primary" onClick={create} disabled={saving || lines.length === 0 || waiting.length > 0}>
        {saving ? "Creating" : `Create ${target}`}
      </Button>
    </>
  );

  const heading = lines ? `Check the ${target}` : `Import ${target === "accord" ? "an accord" : "a formula"}`;
  const hint = lines ? "Compare each line with the source, then create it." : "Add the source. You check every line before anything is saved.";

  if (onClose) {
    return (
      <Modal open onClose={onClose} title={heading} subtitle={hint} width="xl" requireExplicitClose steady={!!lines} footer={actions}>
        <div className="px-4 pb-5 pt-2">{lines ? check : add}</div>
      </Modal>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title={heading} meta={hint} />
      {lines ? check : add}
      {actions && <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2 border-t border-ink-700 bg-ink-950 py-3.5">{actions}</div>}
    </div>
  );
}

/** One line: columns on a desk, a short stack on a phone. */
const ROW = "grid items-start gap-x-3 gap-y-2 grid-cols-[1fr_1fr_2.75rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_5rem_5rem_2rem]";

/** The added photo. A browser that cannot show its type, such as an iPhone's HEIC, gets its name. */
function Photo({ url, name, className }: { url: string; name: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="text-[12.5px] text-dim">{name}. This browser cannot show it.</span>;
  // eslint-disable-next-line @next/next/no-img-element -- a local file that never leaves the browser through this tag
  return <img src={url} alt={`Source: ${name}`} onError={() => setFailed(true)} className={`mx-auto w-auto max-w-full rounded-[12px] object-contain ${className}`} />;
}
