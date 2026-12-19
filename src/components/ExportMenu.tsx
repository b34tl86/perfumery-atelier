"use client";

import { useEffect, useRef, useState } from "react";
import { useBenchPrefs } from "./bench-prefs";
import { printBrand } from "@/lib/brandAssets";
import { exportRows, type Column, type ExportFormat } from "@/lib/export";

const FORMATS: { key: ExportFormat; label: string; hint: string }[] = [
  { key: "csv", label: "CSV", hint: "Spreadsheets" },
  { key: "txt", label: "Text", hint: "Fixed-width, paste anywhere" },
  { key: "md", label: "Markdown", hint: "Obsidian, docs" },
  { key: "pdf", label: "PDF", hint: "Opens the print dialog" },
];

/**
 * Exports exactly what the table is showing — the caller passes the filtered
 * rows, so search and filters carry into the file.
 */
export function ExportMenu<T>({
  rows,
  columns,
  title,
  label = "Export",
  up = false,
}: {
  rows: T[];
  columns: Column<T>[];
  title: string;
  label?: string;
  /** Open above the button, for footers inside a clipped container. */
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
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
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={rows.length === 0}
        className="rounded-md border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-dim transition-colors hover:border-ink-500 hover:text-bright disabled:opacity-40"
      >
        {label}
        <span className="num ml-1 text-mute">{rows.length}</span>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-40 w-56 ${up ? "bottom-full mb-1" : "top-full mt-1"} overflow-hidden rounded-md border border-ink-600 bg-ink-900 shadow-xl`}
        >
          {FORMATS.map((f) => (
            <button
              key={f.key}
              role="menuitem"
              onClick={() => run(f.key)}
              className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-ink-800"
            >
              <span className="text-[11px] text-bright">{f.label}</span>
              <span className="text-[11px] text-mute">{f.hint}</span>
            </button>
          ))}
          <p className="border-t border-ink-700 px-3 py-1.5 text-[11px] text-mute">
            Exports the {rows.length} row{rows.length === 1 ? "" : "s"} currently shown.
          </p>
        </div>
      )}

      {note && (
        <p role="alert" className={`absolute right-0 w-56 ${up ? "bottom-full mb-1" : "top-full mt-1"} rounded border border-danger/40 bg-danger/10 px-2 py-1 text-[11px] text-danger`}>
          {note}
        </p>
      )}
    </div>
  );
}
