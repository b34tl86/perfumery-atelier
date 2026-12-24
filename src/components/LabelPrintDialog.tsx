"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { openPrintWindow } from "@/lib/export";
import { dpiMismatch, paperMismatch } from "@/lib/labelBitmap";
import type { FieldKey } from "@/lib/labelFields";
import type { LayoutIssue } from "@/lib/labelLayout";
import { renderLabel } from "@/lib/labelRender";
import { clampCopies, clampStart, imageSheetHtml, LABEL_FORMATS, LABEL_SIZE_MM, PER_SHEET, PREVIEW_ZOOM, type LabelFormat } from "@/lib/labels";
import type { LabelTemplate } from "@/lib/labelTemplate";
import { connectPrinter, currentPrinter, directPrintSupported, printCanvas, type PrinterInfo } from "@/lib/niimbot";
import { issueText, LabelPreview, renderErrorText, type AssetInfo } from "./LabelPreview";
import { Modal } from "./Modal";
import { Button } from "./ui";

/** Density and label type, remembered per browser. */
const PREFS_KEY = "atelier.niimbot";
type Prefs = { density?: number; labelType?: number };

function loadPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

const field = "border border-ink-700 bg-ink-950 px-3 py-2 text-bright outline-none focus:border-jade";

/** A label the app draws itself, as a page, on the format in Settings. */
export type BuiltInLabel = {
  key: string;
  name: string;
  /** What is on it. */
  hint: string;
  format: LabelFormat;
  html: (o: { copies: number; startAt?: number; preview?: boolean }) => string;
};

/**
 * The one label dialog, for a batch or an inspired oil: which label, how many,
 * where on a part-used A4 sheet, a preview, then Cancel and Print. A saved
 * template's title can be edited for this print only, and it prints through
 * the browser's print dialog (A4, roll) or the NIIMBOT printer bar.
 */
export function LabelPrintDialog({
  title: heading,
  subtitle,
  nameField,
  builtIn = [],
  templates,
  values: baseValues,
  titleSource,
  assets,
  defaultCopies = 1,
  onClose,
}: {
  title: string;
  subtitle?: string;
  /** The internal name's own field, which saves where these labels read it. */
  nameField?: React.ReactNode;
  builtIn?: BuiltInLabel[];
  templates: LabelTemplate[];
  /** The field values, with the resolved title. */
  values: Record<FieldKey, string>;
  /** Where the title came from, e.g. "batch oil". */
  titleSource: string;
  assets: AssetInfo[];
  defaultCopies?: number;
  onClose: () => void;
}) {
  /** A built-in label's key or a template's id. */
  const [choice, setChoice] = useState(builtIn[0]?.key ?? templates[0]?.id ?? "");
  const template = templates.find((t) => t.id === choice);
  const page = template ? undefined : builtIn.find((l) => l.key === choice);
  const [copiesText, setCopies] = useState(String(defaultCopies));
  const copies = clampCopies(copiesText);
  const [startText, setStart] = useState("1");
  const onA4 = (template?.paper.target ?? page?.format) === "a4-21";
  const startAt = onA4 ? clampStart(startText) : 1;

  // A title typed for this print holds only while the label and the saved title stay the same.
  const titleFor = `${choice}:${baseValues.title}`;
  const [typed, setTyped] = useState<{ for: string; title: string } | null>(null);
  const title = typed?.for === titleFor ? typed.title : baseValues.title;
  const values = useMemo(() => ({ ...baseValues, title, house: title }), [baseValues, title]);
  /** What the preview last drew: its issues are only known for that template and those values. */
  const [drawn, setDrawn] = useState<{ template: LabelTemplate; values: typeof values; issues: LayoutIssue[]; error: string | null } | null>(null);
  const previewed = !template || (drawn?.template === template && drawn.values === values);
  const issues = template && previewed ? drawn!.issues : [];
  const renderError = template && previewed ? drawn!.error : null;
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ page: number; total: number } | null>(null);
  /** From the click until the print is sent or fails, so a second click can't start another. */
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []); // closing the dialog cancels the print

  const niimbot = template?.paper.target === "niimbot";
  const [printer, setPrinter] = useState<PrinterInfo | null>(currentPrinter);
  const [connecting, setConnecting] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [rollTypeOverride, setRollTypeOverride] = useState(false);

  const savePrefs = (p: Prefs) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // private mode: remembered for this dialog only
    }
  };

  const density = printer
    ? Math.min(printer.densityMax, Math.max(printer.densityMin, prefs.density ?? printer.densityDefault))
    : 3;
  const offered = (v: number | undefined) => printer?.labelTypes.some((t) => t.value === v);
  // The loaded roll knows its own type; the remembered one is for rolls without a tag.
  const labelType =
    (!rollTypeOverride && offered(printer?.roll?.labelType) ? printer?.roll?.labelType : undefined) ??
    (offered(prefs.labelType) ? prefs.labelType : undefined) ??
    printer?.labelTypes[0]?.value ??
    1;
  const mismatch = template && niimbot && printer ? paperMismatch(template.paper, printer.roll) : null;
  const dpiWarning = template && niimbot && printer ? dpiMismatch(template.paper, printer.dpi) : null;

  const connect = async (via: "bluetooth" | "serial") => {
    setError(null);
    setConnecting(true);
    try {
      setPrinter(await connectPrinter(via));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  };

  const usesTitle = !!template?.layout.elements.some((e) =>
    /\{(title|house)\}/.test(e.kind === "text" ? e.text : e.kind === "qr" || e.kind === "barcode" ? e.content : ""),
  );
  const noTitle = usesTitle && !title.trim() ? "This label has no title — type one above" : null;
  // Render errors and layout issues are already listed under the preview: they block Print but aren't repeated here.

  const print = async () => {
    setBusy(true);
    setError(null);
    try {
      if (page) {
        const res = openPrintWindow(page.html({ copies, startAt }));
        if (res.ok) onClose();
        else setError(res.message ?? "The labels could not be printed.");
      }
      if (!template) return;
      // Drawn again here and checked: nothing with a layout issue is printed, whatever the preview has shown so far.
      const canvas = document.createElement("canvas");
      const r = await renderLabel(canvas, { template, values, mono: niimbot }).catch((e) => {
        throw new Error(renderErrorText(e, assets));
      });
      if (r.issues.length) throw new Error(issueText(r.issues[0], template));
      if (!niimbot) {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
        if (!blob) throw new Error("The label could not be drawn.");
        // A blob URL: every copy shares one image instead of repeating its bytes.
        const url = URL.createObjectURL(blob);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        const format = template.paper.target === "roll-62x29" ? "roll-62x29" : "a4-21";
        const res = openPrintWindow(imageSheetHtml({ format, png: url, copies, startAt }));
        if (res.ok) onClose();
        else setError(res.message ?? "The labels could not be printed.");
        return;
      }
      abort.current = new AbortController();
      setProgress({ page: 1, total: copies });
      await printCanvas(canvas, {
        copies,
        density,
        labelType,
        signal: abort.current.signal,
        onProgress: (page, total) => setProgress({ page, total }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      abort.current = null;
      setProgress(null);
      setBusy(false);
      if (niimbot) setPrinter(currentPrinter()); // the roll's count, or the bar again after a disconnect
    }
  };

  const nothing = !template && !page;
  return (
    <Modal
      open
      onClose={onClose}
      title={heading}
      subtitle={subtitle}
      width="md"
      footer={
        <>
          {progress ? (
            <span className="text-[12px] text-dim" role="status">Printing label {progress.page} of {progress.total}</span>
          ) : error ? (
            <span className="min-w-0 flex-1 text-[12px] text-danger" role="alert">{error}</span>
          ) : (
            noTitle && <span className="text-[12px] text-danger">{noTitle}</span>
          )}
          {/* While labels are coming out, Cancel stops them and keeps the dialog. */}
          <Button type="button" className="ml-auto" onClick={progress ? () => abort.current?.abort() : onClose}>Cancel</Button>
          <Button
            type="button"
            variant="primary"
            onClick={print}
            disabled={busy || !previewed || issues.length > 0 || !!noTitle || !!renderError || nothing || (niimbot && !printer)}
          >
            {mismatch || dpiWarning ? "Print anyway" : "Print"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 p-4">
        {nameField}
        {nothing ? (
          <p className="text-[12px] text-mute">
            This prints on a saved label template, and there are none yet.{" "}
            <Link href="/labels" className="text-dim underline hover:text-jade">Design one in Labels</Link>
          </p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Label</span>
              <select name="labelKind" value={choice} disabled={busy} onChange={(e) => setChoice(e.target.value)} className={`${field} w-full`}>
                {builtIn.map((l) => (
                  <option key={l.key} value={l.key}>{l.name}</option>
                ))}
                {builtIn.length > 0 && templates.length > 0 ? (
                  <optgroup label="Saved templates">{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
                ) : (
                  templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
                )}
              </select>
              {page && (
                <span className="mt-1 block text-[11px] text-mute">
                  {page.hint}. Prints on {LABEL_FORMATS.find((f) => f.key === page.format)?.label}.{" "}
                  <Link href="/settings" className="text-dim underline hover:text-jade">Change in Settings</Link>
                </span>
              )}
            </label>
            <div className="flex flex-wrap gap-4">
              <label className="block">
                <span className="mb-1 block text-[12px] text-dim">Copies</span>
                <input type="number" min={1} max={500} step={1} value={copiesText} disabled={busy} onChange={(e) => setCopies(e.target.value)} className={`num w-28 ${field}`} />
              </label>
              {onA4 && (
                <label className="block">
                  <span className="mb-1 block text-[12px] text-dim">Start at label</span>
                  <input type="number" min={1} max={PER_SHEET} step={1} value={startText} disabled={busy} onChange={(e) => setStart(e.target.value)} className={`num w-28 ${field}`} />
                  <span className="mt-1 block text-[11px] text-mute">For a part-used sheet: 1 is top left, counting across to {PER_SHEET}.</span>
                </label>
              )}
            </div>
          </>
        )}

        {page && (
          // No scripts run in here, and the page carries none: a preview can never print itself.
          <iframe
            title={`Preview of ${page.name}`}
            sandbox="allow-same-origin"
            tabIndex={-1}
            srcDoc={page.html({ copies, preview: true })}
            className="mx-auto block max-w-full border border-ink-600"
            style={{ width: `${LABEL_SIZE_MM[page.format][0] * PREVIEW_ZOOM}mm`, height: `${LABEL_SIZE_MM[page.format][1] * PREVIEW_ZOOM}mm`, boxSizing: "content-box" }}
          />
        )}

        {template && (
          <>
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Title</span>
              <input value={title} onChange={(e) => setTyped({ for: titleFor, title: e.target.value })} disabled={busy} className={`${field} w-full`} />
              <span className="mt-1 block text-[11px] text-mute">
                {title === baseValues.title ? `from ${titleSource}` : "Changed for this print only"}
              </span>
            </label>
            <LabelPreview
              template={template}
              values={values}
              assets={assets}
              onIssues={(i, err) => setDrawn({ template, values, issues: i, error: err })}
            />
          </>
        )}

        {niimbot && (
          <div className="space-y-3 rounded-md border border-ink-700 p-3">
            {!directPrintSupported() ? (
              <p className="text-[12px] text-warn">{"Direct printing needs Chrome or Edge"}</p>
            ) : !printer ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="md" disabled={connecting || !("bluetooth" in navigator)} onClick={() => connect("bluetooth")}>
                  Connect via Bluetooth
                </Button>
                <Button type="button" size="md" disabled={connecting || !("serial" in navigator)} onClick={() => connect("serial")}>
                  Connect via USB
                </Button>
                {connecting && <span className="text-[11px] text-mute">Connecting…</span>}
              </div>
            ) : (
              <>
                <p className="text-[12px] text-bright">
                  {printer.model}
                  <span className="text-mute">
                    {" · "}
                    {printer.roll
                      ? [
                          printer.roll.widthMm !== undefined && printer.roll.heightMm !== undefined
                            ? `${printer.roll.widthMm} × ${printer.roll.heightMm} mm roll`
                            : "Roll loaded",
                          printer.roll.remaining !== undefined ? `${printer.roll.remaining} labels left` : null,
                        ].filter(Boolean).join(", ")
                      : "No roll tag read"}
                  </span>
                </p>
                <div className="flex flex-wrap gap-3">
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-dim">
                      Density ({printer.densityMin}–{printer.densityMax})
                    </span>
                    <select value={density} disabled={busy} onChange={(e) => savePrefs({ density: Number(e.target.value) })} className={field}>
                      {Array.from({ length: printer.densityMax - printer.densityMin + 1 }, (_, k) => printer.densityMin + k).map((d) => (
                        <option key={d} value={d}>{d}{d === printer.densityDefault ? " (default)" : ""}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-dim">Label type</span>
                    <select
                      value={labelType}
                      disabled={busy}
                      onChange={(e) => {
                        setRollTypeOverride(true);
                        savePrefs({ labelType: Number(e.target.value) });
                      }}
                      className={field}
                    >
                      {printer.labelTypes.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {mismatch && <p className="text-[12px] text-warn" role="alert">{mismatch}</p>}
                {dpiWarning && <p className="text-[12px] text-warn" role="alert">{dpiWarning}</p>}
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
