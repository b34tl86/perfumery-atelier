/**
 * Parses a pasted or uploaded formula into named lines with parts.
 *
 * Perfumers write formulas in a handful of shapes — plain lists, markdown
 * tables, CSV out of a spreadsheet — and all of them are unambiguous enough
 * to read without a model. Only images and PDFs need one.
 */

export interface ParsedLine {
  name: string;
  parts: number;
  /** Dilution in percent, where the source states one. */
  dilution?: number;
  comment?: string;
}

export interface ParsedDoc {
  name?: string;
  lines: ParsedLine[];
  /** Anything that looked like a line but could not be read. */
  skipped: string[];
}

const NUM = String.raw`\d+(?:[.,]\d+)?`;

/** "10%", "10 %", "at 10%", "@10%" anywhere in a cell or trailing a line. */
function takeDilution(s: string): { rest: string; dilution?: number } {
  const m = s.match(new RegExp(String.raw`(?:@|at\s+)?(${NUM})\s*%`, "i"));
  if (!m) return { rest: s };
  return {
    rest: (s.slice(0, m.index) + s.slice((m.index ?? 0) + m[0].length)).trim(),
    dilution: parseFloat(m[1].replace(",", ".")),
  };
}

const clean = (s: string) =>
  s
    .replace(/^[-*•–—\s]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

/** Rows that are headers or totals rather than materials. */
const isNoise = (name: string) =>
  /^(material|ingredient|component|name|total|sum|subtotal|parts|qty|quantity|notes?)$/i.test(
    name.trim(),
  ) || /^[-:\s|]+$/.test(name);

function parseRow(cells: string[]): ParsedLine | null {
  if (cells.length < 2) return null;
  // The parts column is the first cell that is purely a number.
  const numIdx = cells.findIndex((c, i) => i > 0 && new RegExp(`^${NUM}$`).test(c.trim()));
  if (numIdx === -1) return null;
  const rawName = clean(cells[0]);
  if (!rawName || isNoise(rawName)) return null;

  const parts = parseFloat(cells[numIdx].replace(",", "."));
  if (!Number.isFinite(parts) || parts <= 0) return null;

  const others = cells.filter((_, i) => i !== 0 && i !== numIdx).join(" ");
  const { rest, dilution } = takeDilution(others);
  const fromName = takeDilution(rawName);

  return {
    name: fromName.rest || rawName,
    parts,
    dilution: dilution ?? fromName.dilution,
    comment: clean(rest) || undefined,
  };
}

export function parseFormulaText(input: string): ParsedDoc {
  const lines = input.split(/\r?\n/);
  const out: ParsedLine[] = [];
  const skipped: string[] = [];
  let name: string | undefined;

  let seenLine = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // A markdown heading, or a "Name: X" label, titles the formula.
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      name ??= clean(heading[1]);
      continue;
    }
    const labelled = line.match(/^(?:name|formula|accord|title)\s*[:=]\s*(.+)$/i);
    if (labelled) {
      name ??= clean(labelled[1]);
      continue;
    }

    // Markdown table row, or CSV / tab-separated.
    let cells: string[] | null = null;
    if (line.includes("|")) {
      cells = line.split("|").map((c) => c.trim()).filter((c, i, a) => !(i === 0 && c === "") && !(i === a.length - 1 && c === ""));
    } else if (line.includes("\t")) {
      cells = line.split("\t").map((c) => c.trim());
    } else if (line.includes(",") && new RegExp(`,\\s*${NUM}`).test(line)) {
      cells = line.split(",").map((c) => c.trim());
    } else {
      // "Bergamot 18" or "Bergamot .... 18" or "Bergamot 10% 18"
      const m = line.match(new RegExp(String.raw`^(.*?)[\s.:]+(${NUM})\s*(?:parts?|pts?|g|gr|grams?)?$`, "i"));
      if (m) cells = [m[1], m[2]];
    }

    if (!cells) {
      // A short, number-free line before any material is most likely the title.
      if (
        !seenLine &&
        name === undefined &&
        !/\d/.test(line) &&
        // A delimiter means it is a header row, not a title.
        !/[,|\t]/.test(line) &&
        !isNoise(line) &&
        line.length <= 60 &&
        !/^(notes?|brief|by|date|made|for)\b/i.test(line)
      ) {
        name = clean(line);
        continue;
      }
      if (/\d/.test(line)) skipped.push(line);
      continue;
    }
    const parsed = parseRow(cells);
    if (parsed) {
      out.push(parsed);
      seenLine = true;
    }
    else if (/\d/.test(line) && !isNoise(clean(cells[0] ?? ""))) skipped.push(line);
  }

  return { name, lines: out, skipped };
}

/**
 * Matches an extracted name against the library. Exact, then case-insensitive,
 * then containment, then a token overlap — anything weaker is left unmatched
 * for the user to resolve rather than guessed at.
 */
export function matchIngredient<T extends { id: string; name: string; synonym?: string | null }>(
  name: string,
  library: T[],
): { match: T | null; confidence: "exact" | "close" | "weak" | "none" } {
  const n = name.trim().toLowerCase();
  if (!n) return { match: null, confidence: "none" };

  const exact = library.find(
    (i) => i.name.toLowerCase() === n || (i.synonym ?? "").toLowerCase() === n,
  );
  if (exact) return { match: exact, confidence: "exact" };

  const contains = library.find((i) => {
    const a = i.name.toLowerCase();
    return a.includes(n) || n.includes(a);
  });
  if (contains) return { match: contains, confidence: "close" };

  const tokens = n.split(/\s+/).filter((t) => t.length > 2);
  let best: { item: T; score: number } | null = null;
  for (const i of library) {
    const hay = `${i.name} ${i.synonym ?? ""}`.toLowerCase();
    const score = tokens.filter((t) => hay.includes(t)).length;
    if (score > 0 && (!best || score > best.score)) best = { item: i, score };
  }
  if (best && best.score >= Math.max(1, tokens.length - 1))
    return { match: best.item, confidence: "weak" };

  return { match: null, confidence: "none" };
}
