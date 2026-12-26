import type { Component, Ingredient } from "@/db/schema";
import { matchIngredient, type Confidence, type ParsedDoc, type ParsedLine } from "./parseFormula";

/** A line on the check screen, on its way from a sheet to a formula. */
export interface ImportLine {
  key: string;
  name: string;
  cas?: string;
  parts: number;
  dilution: number;
  comment?: string;
  /** The material it stands for: its id, NEW to create it, or "" while none is chosen. */
  refId: string;
  confidence: Confidence;
  reason?: string;
  /** The owner looked at it and said it is right. */
  confirmed?: boolean;
}

export const NEW = "__new__";

export type LineState = "matched" | "new" | "check" | "amount" | "unset";

/** A read line, matched to the library. A material that is not there is set to be created. */
export function toImportLine(l: ParsedLine, library: Ingredient[], key: string): ImportLine {
  const { match, confidence, reason } = matchIngredient(l.name, library, l.cas);
  return {
    key,
    name: l.name.slice(0, 300),
    cas: l.cas,
    parts: l.parts,
    dilution: l.dilution && l.dilution > 0 && l.dilution <= 100 ? l.dilution : 100,
    comment: l.comment?.slice(0, 1000),
    refId: match?.id ?? NEW,
    confidence: match ? confidence : "none",
    reason,
  };
}

/** What a line still needs. Only an exact match, a new material or a confirmed guess is ready. */
export function lineState(l: ImportLine): LineState {
  if (!(l.parts > 0) || !(l.dilution > 0 && l.dilution <= 100)) return "amount";
  if (!l.refId) return "unset";
  if (l.refId === NEW) return "new";
  return l.confidence === "exact" || l.confirmed ? "matched" : "check";
}

export const isReady = (l: ImportLine) => ["matched", "new"].includes(lineState(l));

/** Whether the lines add up to the total written on the sheet. Null when the sheet gives none. */
export function totalAgrees(lines: ImportLine[], stated: number | undefined): boolean | null {
  if (!stated) return null;
  const sum = lines.reduce((s, l) => s + (l.parts > 0 ? l.parts : 0), 0);
  return Math.abs(sum - stated) <= Math.max(0.011, stated * 0.0005);
}

export type FileKind = "image" | "pdf" | "text";

/** What a chosen file is. Windows gives iPhone photos no type, so the name counts too. Null when it cannot be read here. */
export function fileKind(name: string, type: string): FileKind | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "bmp"].includes(ext)) return "image";
  if (["txt", "md", "csv", "tsv"].includes(ext) || (!ext && type.startsWith("text/"))) return "text";
  return null;
}

type Page = ParsedDoc & { unreadable: string[] };

/**
 * Several photos of one formula, in order, as one sheet. Screenshots of a long
 * list overlap, so lines that end one page and start the next count once; they
 * are listed as skipped, never dropped in silence.
 */
export function mergePages(pages: Page[]): Page {
  const same = (a: ParsedLine, b: ParsedLine) =>
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.parts === b.parts && (a.dilution ?? 100) === (b.dilution ?? 100);
  const out: Page = { lines: [], skipped: [], unreadable: [] };
  pages.forEach((page, i) => {
    let overlap = i ? Math.min(pages[i - 1].lines.length, page.lines.length) : 0;
    while (overlap > 0 && !page.lines.slice(0, overlap).every((l, k) => same(l, out.lines[out.lines.length - overlap + k]))) overlap--;
    out.skipped.push(...page.lines.slice(0, overlap).map((l) => `${l.name} ${l.parts} (repeated at the top of page ${i + 1})`), ...page.skipped);
    out.lines.push(...page.lines.slice(overlap));
    out.unreadable.push(...page.unreadable);
    out.name ??= page.name;
    out.total = page.total ?? out.total; // the grand total is on the last page that has one
  });
  return out;
}

export interface NewMaterial {
  id: string;
  name: string;
  cas: string | null;
  dilution: number;
  comment?: string;
}

/** What saving writes. A new material named on two lines is created once. */
export function planImport(lines: ImportLine[], newId: () => string): { materials: NewMaterial[]; components: Component[] } {
  const made = new Map<string, NewMaterial>();
  const components: Component[] = [];
  for (const l of lines) {
    if (!(l.parts > 0) || !l.refId) continue;
    let refId = l.refId;
    if (refId === NEW) {
      const name = l.name.trim() || "Untitled material";
      const same = name.toLowerCase();
      if (!made.has(same)) made.set(same, { id: newId(), name, cas: l.cas?.trim() || null, dilution: l.dilution, comment: l.comment });
      refId = made.get(same)!.id;
    }
    components.push({ kind: "ingredient", refId, parts: l.parts, dilution: l.dilution, comment: l.comment });
  }
  return { materials: [...made.values()], components };
}
