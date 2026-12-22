"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openPrintWindow } from "@/lib/export";
import { dpiMismatch, paperMismatch } from "@/lib/labelBitmap";
import type { FieldKey } from "@/lib/labelFields";
import type { LayoutIssue } from "@/lib/labelLayout";
import { renderLabel } from "@/lib/labelRender";
import { imageSheetHtml } from "@/lib/labels";
import type { LabelTemplate } from "@/lib/labelTemplate";
import { connectPrinter, currentPrinter, directPrintSupported, printCanvas, type PrinterInfo } from "@/lib/niimbot";
import { issueText, LabelPreview, renderErrorText, type AssetInfo } from "./LabelPreview";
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

/**
 * A saved template printed for one batch: its title (editable for this print
 * only), a preview, and either the browser's print dialog (A4, roll) or the
 * NIIMBOT printer bar.
 */
export function LabelTemplatePrint({
  template,
  values: baseValues,
  titleSource,
  assets,
  copies,
  onPrinted,
}: {
  template: LabelTemplate;
  /** The batch's field values, with the resolved title. */
  values: Record<FieldKey, string>;
  /** Where the title came from, e.g. "batch oil". */
  titleSource: string;
  assets: AssetInfo[];
  copies: number;
  /** The print dialog opened: the label dialog can close. */
  onPrinted: () => void;
}) {
  const [title, setTitle] = useState(baseValues.title);
  const values = useMemo(() => ({ ...baseValues, title, house: title }), [baseValues, title]);
  const [issues, setIssues] = useState<LayoutIssue[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ page: number; total: number } | null>(null);
  /** From the click until the print is sent or fails, so a second click can't start another. */
  const [busy, setBusy] = useState(false);
  /** False until the preview has drawn the current title: its issues aren't known before then. */
  const [previewed, setPreviewed] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []); // closing the dialog cancels the print

  const niimbot = template.paper.target === "niimbot";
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
  const mismatch = niimbot && printer ? paperMismatch(template.paper, printer.roll) : null;
  const dpiWarning = niimbot && printer ? dpiMismatch(template.paper, printer.dpi) : null;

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

  const usesTitle = template.layout.elements.some((e) =>
    /\{(title|house)\}/.test(e.kind === "text" ? e.text : e.kind === "qr" || e.kind === "barcode" ? e.content : ""),
  );
  const noTitle = usesTitle && !title.trim() ? "This label has no title — type one above" : null;
  // Render errors and layout issues are already listed under the preview: they block Print but aren't repeated here.
  const blocker = noTitle ?? renderError ?? (issues.length ? issueText(issues[0], template) : null);

  const print = async () => {
    setBusy(true);
    setError(null);
    try {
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
        const res = openPrintWindow(imageSheetHtml({ format, png: url, copies }));
        if (res.ok) onPrinted();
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

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-[12px] text-dim">Title</span>
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setPreviewed(false);
          }}
          disabled={busy}
          className={`${field} w-full`}
        />
        <span className="mt-1 block text-[11px] text-mute">
          {title === baseValues.title ? `from ${titleSource}` : "Changed for this print only"}
        </span>
      </label>

      <LabelPreview
        template={template}
        values={values}
        assets={assets}
        onIssues={(i, err) => {
          setIssues(i);
          setRenderError(err);
          setPreviewed(true);
        }}
      />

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

      <div className="flex flex-wrap items-center justify-end gap-2">
        {progress ? (
          <>
            <span className="mr-auto text-[12px] text-dim" role="status">
              Printing label {progress.page} of {progress.total}
            </span>
            <Button type="button" onClick={() => abort.current?.abort()}>Cancel</Button>
          </>
        ) : (
          noTitle && <span className="mr-auto text-[11px] text-danger">{noTitle}</span>
        )}
        <Button
          type="button"
          variant="primary"
          onClick={print}
          disabled={busy || !previewed || issues.length > 0 || !!blocker || (niimbot && !printer)}
        >
          {mismatch || dpiWarning ? "Print anyway" : "Print"}
        </Button>
      </div>
      {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
    </div>
  );
}
