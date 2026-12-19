import { attrUrl, cssUrl, PRINT_AFTER_FONT_SCRIPT } from "./brandAssets";
/**
 * One column specification drives every export format, so a table can never
 * disagree with its own CSV.
 */

export interface Column<T> {
  key: string;
  header: string;
  /** Plain-text value for this row. Formatting belongs here, not in the writer. */
  value: (row: T) => string | number | null | undefined;
  align?: "left" | "right";
}

export type ExportFormat = "csv" | "txt" | "md" | "pdf";

const cell = (v: unknown) => (v == null ? "" : String(v));

/**
 * Newlines are legal inside a quoted CSV field but they destroy a Markdown
 * table and a fixed-width text table. Descriptions and notes are textareas,
 * so this is a real value, not a theoretical one.
 */
const flat = (v: unknown) => cell(v).replace(/\s*\r?\n\s*/g, " ").trim();

/** RFC 4180: quote anything containing a delimiter, quote or newline. */
function csvCell(v: string) {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * A spreadsheet runs a cell that starts with = + - or @ as a formula, and a
 * name or note can come from an import or a feed. Such text is written with a
 * leading apostrophe so it opens as text. Signed figures, with or without a
 * unit, are left exactly as they are.
 */
function inertText(v: string) {
  if (v.length < 2 || !/^[=+\-@\t\r]/.test(v)) return v;
  if (/^[+-]\s?\d[\d.,]*\s*[a-zA-Z%°µ/ ]*$/.test(v)) return v;
  return `'${v}`;
}

export function toCsv<T>(rows: T[], cols: Column<T>[]): string {
  const head = cols.map((c) => csvCell(c.header)).join(",");
  const body = rows.map((r) =>
    cols
      .map((c) => {
        const v = c.value(r);
        return csvCell(typeof v === "string" ? inertText(v) : cell(v));
      })
      .join(","),
  );
  return [head, ...body].join("\r\n");
}

/** Fixed-width columns, so it stays readable pasted into a note or an email. */
export function toText<T>(rows: T[], cols: Column<T>[], title?: string): string {
  const matrix = [cols.map((c) => c.header), ...rows.map((r) => cols.map((c) => flat(c.value(r))))];
  const widths = cols.map((_, i) => Math.max(...matrix.map((m) => m[i].length)));
  const line = (m: string[]) =>
    m
      .map((v, i) => (cols[i].align === "right" ? v.padStart(widths[i]) : v.padEnd(widths[i])))
      .join("  ")
      .trimEnd();
  const rule = widths.map((w) => "-".repeat(w)).join("  ");
  return [
    ...(title ? [title, "=".repeat(title.length), ""] : []),
    line(matrix[0]),
    rule,
    ...matrix.slice(1).map(line),
    "",
    `${rows.length} row${rows.length === 1 ? "" : "s"}`,
  ].join("\n");
}

export function toMarkdown<T>(rows: T[], cols: Column<T>[], title?: string): string {
  const esc = (v: string) => v.replace(/\|/g, "\\|");
  const head = `| ${cols.map((c) => esc(c.header)).join(" | ")} |`;
  const sep = `| ${cols.map((c) => (c.align === "right" ? "---:" : ":---")).join(" | ")} |`;
  const body = rows.map((r) => `| ${cols.map((c) => esc(flat(c.value(r)))).join(" | ")} |`);
  return [...(title ? [`# ${title}`, ""] : []), head, sep, ...body, "", `${rows.length} rows`].join(
    "\n",
  );
}

/**
 * A self-contained page opened in a new window for the browser's own print
 * pipeline. That keeps the export dependency-free and gives real pagination
 * and selectable text, which a canvas-rendered PDF does not.
 */
export function toPrintableHtml<T>(
  rows: T[],
  cols: Column<T>[],
  title: string,
  brand?: { fontUrl?: string; logoUrl?: string },
): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const head = cols
    .map((c) => `<th style="text-align:${c.align ?? "left"}">${esc(c.header)}</th>`)
    .join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${cols
          .map(
            (c) =>
              `<td style="text-align:${c.align ?? "left"}">${esc(cell(c.value(r)))}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { margin: 14mm; }
  body { font: 11px -apple-system, "Segoe UI", system-ui, sans-serif; color: #111; }
  h1 { font-size: 15px; margin: 0 0 2px; }
  .meta { color: #666; font-size: 10px; margin-bottom: 10px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #ddd; padding: 4px 6px; vertical-align: top; }
  th { border-bottom: 1.5px solid #333; font-size: 9px; letter-spacing: .06em;
       text-transform: uppercase; color: #333; }
  tr { break-inside: avoid; }
  thead { display: table-header-group; }${
    brand?.fontUrl
      ? `\n  @font-face { font-family: "Atelier Print"; src: url("${cssUrl(brand.fontUrl)}"); }\n  body { font-family: "Atelier Print", -apple-system, "Segoe UI", system-ui, sans-serif; }`
      : ""
  }
</style></head><body>
${brand?.logoUrl ? `<img src="${attrUrl(brand.logoUrl)}" alt="" style="height:12mm;margin-bottom:3mm">\n` : ""}<h1>${esc(title)}</h1>
<div class="meta">${rows.length} row${rows.length === 1 ? "" : "s"} · ${new Date().toLocaleString("en-GB")}</div>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
${brand?.fontUrl ? PRINT_AFTER_FONT_SCRIPT : `<script>window.addEventListener("load", () => { window.focus(); window.print(); });<\/script>`}
</body></html>`;
}

const MIME: Record<Exclude<ExportFormat, "pdf">, string> = {
  csv: "text/csv;charset=utf-8",
  txt: "text/plain;charset=utf-8",
  md: "text/markdown;charset=utf-8",
};

/** Opens a self-printing page in a new window. Fails, with a message, when pop-ups are blocked. */
export function openPrintWindow(html: string): { ok: boolean; message?: string } {
  const w = window.open("", "_blank");
  if (!w) {
    return { ok: false, message: "The browser blocked the print window. Allow pop-ups and retry." };
  }
  w.document.write(html);
  w.document.close();
  return { ok: true };
}

export function exportRows<T>(
  format: ExportFormat,
  rows: T[],
  cols: Column<T>[],
  title: string,
  brand?: { fontUrl?: string; logoUrl?: string },
): { ok: boolean; message?: string } {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "pdf") return openPrintWindow(toPrintableHtml(rows, cols, title, brand));

  const text =
    format === "csv"
      ? toCsv(rows, cols)
      : format === "md"
        ? toMarkdown(rows, cols, title)
        : toText(rows, cols, title);

  const blob = new Blob([text], { type: MIME[format] });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}-${stamp}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked on the next tick so the download has certainly started.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true };
}
