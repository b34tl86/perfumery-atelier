"use client";

import { useEffect, useRef, useState } from "react";
import { useBenchPrefs } from "./bench-prefs";
import { printBrand } from "@/lib/brandAssets";
import { asMenu } from "@/lib/motion";
import { exportRows, type Column, type ExportFormat } from "@/lib/export";

const FORMATS: { key: ExportFormat; label: string }[] = [
  { key: "csv", label: "To CSV" },
  { key: "txt", label: "To TXT" },
  { key: "md", label: "To Markdown" },
  { key: "pdf", label: "To PDF" },
];
/** They open the same window, which reads whichever kind it is given. */
const IMPORTS = ["From CSV / TXT...", "Import from image", "Import from PDF"];

const HEADING = "px-3 py-1.5 text-[11px] font-semibold tracking-wider text-mute";
const ITEM = "px-3 py-1.5 text-left text-[11px] text-bright transition-colors hover:bg-ink-800 disabled:opacity-40";

/**
 * One button for a page's Import and Export; a page with nothing to import has Export alone.
 * Exports exactly what the table is showing — the caller passes the filtered
 * rows, so search and filters carry into the file.
 */
export function ExportMenu<T>({
  rows,
  columns,
  title,
  label = "Export",
  up = false,
  onImport,
  importDocs = true,
  onPreview,
}: {
  rows: T[];
  columns: Column<T>[];
  title: string;
  /** Heads the export half, e.g. "Export 3 selected". */
  label?: string;
  /** Open above the button, for footers inside a clipped container. */
  up?: boolean;
  /** Opens the page's import window. */
  onImport?: () => void;
  /** Whether that window also reads images and PDFs. */
  importDocs?: boolean;
  /** Opens a window that shows the text first, to read or copy. */
  onPreview?: () => void;
}) {
  const [open, setOpen] = useState(false);
  /** Which edge the menu lines up with: on a phone the button can stand at the left, with no room beside it. */
  const [side, setSide] = useState<"left-0" | "right-0">("right-0");
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const prefs = useBenchPrefs();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  function run(format: ExportFormat) {
    const res = exportRows(format, rows, columns, title, printBrand(prefs, location.origin));
    setOpen(false);
    setNote(res.ok ? null : (res.message ?? "Export failed."));
  }

  return (
    <div ref={box} className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          setSide(e.currentTarget.getBoundingClientRect().right < 210 ? "left-0" : "right-0");
          setOpen((v) => !v);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={rows.length === 0 && !onImport}
        className="m-btn m-bevel-raised m-btn-sec rounded-full px-3 py-1.5 text-xs font-medium text-bright disabled:opacity-40"
      >
        {onImport ? "Import / Export" : "Export"} ▾
      </button>

      {open && (
        <div
          ref={asMenu}
          role="menu"
          style={{ transformOrigin: `${up ? "bottom" : "top"} ${side === "left-0" ? "left" : "right"}` }}
          className={`absolute ${side} z-40 flex w-48 flex-col ${up ? "bottom-full mb-1" : "top-full mt-1"} rounded-md border border-ink-700 bg-ink-900 py-1 shadow-xl`}
        >
          {onImport && (
            <>
              <div className={HEADING}>Import</div>
              {IMPORTS.slice(0, importDocs ? undefined : 1).map((label) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onImport();
                  }}
                  className={ITEM}
                >
                  {label}
                </button>
              ))}
              <div className="my-1 border-t border-ink-700" />
            </>
          )}
          <div className={HEADING}>{label}</div>
          {FORMATS.map((f) => (
            <button key={f.key} type="button" role="menuitem" disabled={rows.length === 0} onClick={() => run(f.key)} className={ITEM}>
              {f.label}
            </button>
          ))}
          {onPreview && (
            <button type="button" role="menuitem" disabled={rows.length === 0} onClick={() => { setOpen(false); onPreview(); }} className={ITEM}>
              Preview and copy...
            </button>
          )}
        </div>
      )}

      {note && (
        <p role="alert" className={`absolute ${side} w-56 ${up ? "bottom-full mb-1" : "top-full mt-1"} rounded border border-danger/40 bg-danger/10 px-2 py-1 text-[11px] text-danger`}>
          {note}
        </p>
      )}
    </div>
  );
}
