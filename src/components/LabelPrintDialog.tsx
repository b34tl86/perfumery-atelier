"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { openPrintWindow } from "@/lib/export";
import { dpiMismatch, paperMismatch } from "@/lib/labelBitmap";
import type { FieldKey } from "@/lib/labelFields";
import type { LayoutIssue } from "@/lib/labelLayout";
import { renderLabel } from "@/lib/labelRender";
import { clampCopies, clampStart, fitSize, imageSheetHtml, LABEL_SIZE_MM, PER_SHEET, PREVIEW_ZOOM, type LabelFormat, type SheetFormat } from "@/lib/labels";
import type { LabelTemplate } from "@/lib/labelTemplate";
import { connectPrinter, currentPrinter, directPrintSupported, printCanvas, type PrinterInfo } from "@/lib/niimbot";
import { issueText, LabelPreview, renderErrorText, type AssetInfo } from "./LabelPreview";
import { Modal } from "./Modal";
import { useCan } from "./bench-prefs";
import { Button, Segmented } from "./ui";

/** The last label and paper, and the printer's density and label type, remembered per browser. */
const PREFS_KEY = "atelier.niimbot";
type Prefs = { density?: number; labelType?: number; label?: string; printOn?: PrintOn };

/** Where a print goes. "own" is a page the label's own size, for a PDF or another label printer. */
type PrintOn = "niimbot" | SheetFormat;
const PRINT_ON: Record<PrintOn, string> = { niimbot: "NIIMBOT", "a4-21": "A4 sheet", "roll-62x29": "62 mm roll", own: "PDF" };

function loadPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

const mm = (n: number) => Math.round(n * 10) / 10;

const field = "border border-ink-700 bg-ink-950 px-3 py-2 text-bright outline-none focus:border-jade";

/** A label the app draws itself, as a page, on the format in Settings. */
export type BuiltInLabel = {
  key: string;
  name: string;
  /** What is on it. */
  hint: string;
  /** The format in Settings, unless another is picked here. */
  format: LabelFormat;
  html: (o: { format: LabelFormat; copies: number; startAt?: number; preview?: boolean }) => string;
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
  const canDesign = useCan()("labels", "edit");
  /** A built-in label's key or a template's id. */
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [choice, setChoice] = useState(() =>
    [...builtIn.map((l) => l.key), ...templates.map((t) => t.id)].find((k) => k === prefs.label) ?? builtIn[0]?.key ?? templates[0]?.id ?? "",
  );
  const saved = templates.find((t) => t.id === choice);
  const page = saved ? undefined : builtIn.find((l) => l.key === choice);
  // A label drawn for a sheet or another paper size has no roll in the NIIMBOT to match.
  const papers: PrintOn[] = saved
    ? [...(saved.paper.target === "niimbot" ? (["niimbot"] as const) : []), "a4-21", "roll-62x29", "own"]
    : ["a4-21", "roll-62x29"];
  const [picked, setPicked] = useState<PrintOn | null>(null);
  const offeredPaper = (p: PrintOn | null | undefined) => (p && papers.includes(p) ? p : null);
  const printOn = offeredPaper(picked) ?? (saved ? offeredPaper(prefs.printOn) ?? saved.paper.target : page?.format ?? "a4-21");
  const niimbot = printOn === "niimbot";
  /** The template as this print draws it: black and white dots for the NIIMBOT, smooth for the rest. */
  const template = useMemo(
    () => saved && { ...saved, paper: { ...saved.paper, target: printOn === "own" ? ("a4-21" as const) : printOn } },
    [saved, printOn],
  );
  const fit = saved && printOn !== "niimbot" ? fitSize([saved.paper.widthMm, saved.paper.heightMm], printOn) : null;
  const [copiesText, setCopies] = useState(String(defaultCopies));
  const copies = clampCopies(copiesText);
  const [startText, setStart] = useState("1");
  const onA4 = printOn === "a4-21";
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

  const [printer, setPrinter] = useState<PrinterInfo | null>(currentPrinter);
  const [connecting, setConnecting] = useState(false);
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
  const hasCode = !!template?.layout.elements.some((e) => e.kind === "qr" || e.kind === "barcode");
  const noTitle = usesTitle && !title.trim() ? "This label has no title: type one first" : null;
  // Render errors and layout issues are already listed under the preview: they block Print but aren't repeated here.

  /** Why Print is off, said beside it. */
  const why =
    noTitle ??
    (issues.length > 0 || renderError ? "Print is off until the problem under the preview is fixed" : null) ??
    (niimbot && !directPrintSupported() ? "The NIIMBOT needs Chrome or Edge. Pick another paper to print here" : null) ??
    (niimbot && !printer ? "Connect the printer, or pick another paper" : null);

  const print = async () => {
    setBusy(true);
    setError(null);
    try {
      if (page) {
        const res = openPrintWindow(page.html({ format: printOn as LabelFormat, copies, startAt }));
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
        const res = openPrintWindow(
          imageSheetHtml({ format: printOn as SheetFormat, sizeMm: [template.paper.widthMm, template.paper.heightMm], png: url, copies, startAt }),
        );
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
      width="lg"
      steady
      footer={
        <>
          {progress ? (
            <span className="text-[12px] text-dim" role="status">Printing label {progress.page} of {progress.total}</span>
          ) : error ? (
            <span className="min-w-0 flex-1 text-[12px] text-danger" role="alert">{error}</span>
          ) : (
            why && <span className="min-w-0 flex-1 text-[12px] text-warn" role="status">{why}</span>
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
      {nothing ? (
        <div className="space-y-4 p-4">
          {nameField}
          <p className="text-[12px] text-dim">
            This prints on a saved label template, and there are none yet.{" "}
            {canDesign && <Link href="/labels" className="text-dim underline hover:text-jade">Design one in Labels</Link>}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 p-4 md:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-3 self-start md:sticky md:top-4">
        {page && (
          // No scripts run in here, and the page carries none: a preview can never print itself.
          <iframe
            title={`Preview of ${page.name}`}
            sandbox="allow-same-origin"
            tabIndex={-1}
            srcDoc={page.html({ format: printOn as LabelFormat, copies, preview: true })}
            className="mx-auto block max-w-full border border-ink-600"
            style={{ width: `${LABEL_SIZE_MM[printOn as LabelFormat][0] * PREVIEW_ZOOM}mm`, height: `${LABEL_SIZE_MM[printOn as LabelFormat][1] * PREVIEW_ZOOM}mm`, boxSizing: "content-box" }}
          />
        )}

            {template && (
            <LabelPreview
              template={template}
              values={values}
              assets={assets}
              onIssues={(i, err) => setDrawn({ template, values, issues: i, error: err })}
            />
            )}
            <p className="text-center text-[12px] text-dim">
              {fit && saved
                ? fit.scale < 1
                  ? `Shrunk from ${saved.paper.widthMm} × ${saved.paper.heightMm} mm to ${mm(fit.size[0])} × ${mm(fit.size[1])} mm to fit this paper.${hasCode ? " Scan the code on a test print first." : ""}`
                  : `Prints at its real size, ${saved.paper.widthMm} × ${saved.paper.heightMm} mm.`
                : saved
                  ? `${saved.paper.widthMm} × ${saved.paper.heightMm} mm`
                  : null}
            </p>
          </div>

          <div className="min-w-0 space-y-4">
            {nameField}
            {builtIn.length + templates.length > 1 && (
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Label</span>
              <select name="labelKind" value={choice} disabled={busy} onChange={(e) => {
                  setChoice(e.target.value);
                  setPicked(null);
                  savePrefs({ label: e.target.value });
                }} className={`${field} w-full`}>
                {builtIn.map((l) => (
                  <option key={l.key} value={l.key}>{l.name}</option>
                ))}
                {builtIn.length > 0 && templates.length > 0 ? (
                  <optgroup label="Saved templates">{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
                ) : (
                  templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
                )}
              </select>
              {page && <span className="mt-1 block text-[11px] text-dim">{page.hint}</span>}
            </label>
            )}
            {template && (
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Title</span>
              <input value={title} onChange={(e) => setTyped({ for: titleFor, title: e.target.value })} disabled={busy} className={`${field} w-full`} />
              <span className="mt-1 block text-[11px] text-dim">
                {title === baseValues.title ? `from ${titleSource}` : "Changed for this print only"}
              </span>
            </label>
            )}
            <div>
              <span className="mb-1 block text-[12px] text-dim">Print on</span>
              <Segmented
                label="Print on"
                options={Object.fromEntries(papers.map((p) => [p, PRINT_ON[p]])) as Record<PrintOn, string>}
                value={printOn}
                onChange={(p) => {
                  if (busy) return;
                  setError(null);
                  setPicked(p);
                  if (saved) savePrefs({ printOn: p });
                }}
              />
              {printOn === "own" && <span className="mt-1 block text-[11px] text-dim">A page the exact size of the label. Choose Save as PDF, or another label printer, in the window that opens.</span>}
            </div>
        {niimbot && (
          <div className="space-y-3">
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
                {connecting && <span className="text-[11px] text-dim">Connecting…</span>}
              </div>
            ) : (
              <>
                <p className="text-[12px] text-bright">
                  {printer.model}
                  <span className="text-dim">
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
            <label className="block">
              <span className="mb-1 block text-[12px] text-dim">Copies</span>
              <input type="number" min={1} max={500} step={1} value={copiesText} disabled={busy} onChange={(e) => setCopies(e.target.value)} className={`num w-28 ${field}`} />
            </label>
            {onA4 && <SheetPicker startAt={startAt} copies={copies} disabled={busy} onChange={(n) => setStart(String(n))} />}
          </div>
        </div>
      )}
    </Modal>
  );
}

/** A small A4 sheet: pick the first label still on it. Radio buttons, so the arrow keys work. */
function SheetPicker({ startAt, copies, disabled, onChange }: { startAt: number; copies: number; disabled: boolean; onChange: (n: number) => void }) {
  const sheets = Math.ceil((startAt - 1 + copies) / PER_SHEET);
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-[12px] text-dim">First unused label on the sheet</legend>
      <div className="grid w-44 grid-cols-3 gap-1 rounded-md border border-ink-700 bg-ink-950 p-2">
        {Array.from({ length: PER_SHEET }, (_, i) => i + 1).map((n) => (
          <label
            key={n}
            className={`num relative grid h-6 cursor-pointer place-items-center rounded-sm border text-[11px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-bright ${
              n < startAt ? "border-dashed border-ink-600 text-dim" : n < startAt + copies ? "border-jade bg-jade text-ink-950" : "border-ink-600 text-dim hover:border-jade"
            }`}
          >
            <input type="radio" name="startAt" className="sr-only" checked={n === startAt} onChange={() => onChange(n)} aria-label={`Start at label ${n}`} />
            {n}
          </label>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-dim">
        {copies} label{copies === 1 ? "" : "s"} on {sheets} sheet{sheets === 1 ? "" : "s"}. {startAt > 1 && `Places before ${startAt} are left empty.`}
      </p>
    </fieldset>
  );
}
