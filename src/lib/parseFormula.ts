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
  /** CAS registry number if specified or extracted from the source. */
  cas?: string;
}

export interface ParsedDoc {
  name?: string;
  lines: ParsedLine[];
  /** The total written on the sheet, to check the lines against. */
  total?: number;
  /** Anything that looked like a line but could not be read. */
  skipped: string[];
}

const NUM = String.raw`\d+(?:[.,]\d+)?`;

/** Standard CAS regex: 2 to 7 digits, hyphen, 2 digits, hyphen, 1 check digit. */
const CAS_REGEX = /\b(\d{2,7}-\d{2}-\d)\b/;

export function normalizeCas(raw?: string | null): string | null {
  if (!raw) return null;
  const m = raw.trim().match(CAS_REGEX);
  return m ? m[1] : null;
}

/** Extracts an inline CAS number from a string, returning the cleaned string and the CAS if found. */
export function extractInlineCas(s: string): { cleanText: string; cas?: string } {
  // Looks for e.g. "CAS: 8007-75-8", "(CAS 8007-75-8)", "[24851-98-7]", "8007-75-8", etc.
  const m = s.match(/(?:(?:cas|cas#|cas\s*no\.?)\s*[:=]?\s*)?(\b\d{2,7}-\d{2}-\d\b)/i);
  if (!m) return { cleanText: s };
  const cas = m[1];
  const clean = s
    .replace(new RegExp(`\\([^(]*?${cas}[^)]*?\\)`, "gi"), "")
    .replace(new RegExp(`\\[[^\\[]*?${cas}[^\\]]*?\\]`, "gi"), "")
    .replace(new RegExp(`\\b(?:cas|cas#|cas\\s*no\\.?)\\s*[:=]?\\s*${cas}\\b`, "gi"), "")
    .replace(new RegExp(`\\b${cas}\\b`, "g"), "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { cleanText: clean || s, cas };
}

const KNOWN_SOLVENTS = String.raw`dpg|tec|ipm|dep|ethanol|alcohol|etoh|bbt|bb|fco|pg|jojoba|oil`;

function isPureCarrier(s: string): boolean {
  return new RegExp(
    String.raw`^(?:in\s+[a-zA-Z0-9/]+|\b(?:${KNOWN_SOLVENTS})\b)[\s)\]>]*$`,
    "i",
  ).test(s.trim());
}

/**
 * Detects dilutions, especially when written in front of the material name (e.g. "10% Bergamot",
 * "1% in DPG Oakmoss", "0.1% Civet", "50% - PEA") or inline/trailing (e.g. "Bergamot 10%", "Bergamot (10%)").
 * Also detects explicit "neat", "pure", or "undiluted" keywords (dilution: 100).
 */
export function extractDilution(s: string): {
  cleanText: string;
  dilution?: number;
  carrier?: string;
} {
  const value = s.trim();

  // 1. Explicit neat / pure / undiluted keyword
  const neatMatch = value.match(
    /(?:^|[\s(:–—\[,/])(?:@\s*|at\s+)?(neat|pure|undiluted)(?:$|[\s):–—\],/])/i,
  );
  if (neatMatch) {
    const clean = value
      .replace(
        new RegExp(
          String.raw`(?:\(\s*)?(?:@\s*|at\s+)?(?:neat|pure|undiluted)(?:\s*\))?`,
          "gi",
        ),
        "",
      )
      .replace(/^[\s(:–—\[,/\-]+|[\s):–—\],/\-]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return {
      cleanText: clean,
      dilution: 100,
    };
  }

  // 2. Standalone pure dilution string, with optional carrier:
  // e.g. "10%", "10 %", "@10%", "(10%)", "10% in DPG", "(10% in DPG)", "10% DPG"
  const pureRegex = new RegExp(
    String.raw`^[\[(<]?(?:@\s*|at\s+|dil\.?\s+|dilution\s+)?(${NUM})\s*%` +
      String.raw`(?:\s*(?:in\s+([a-zA-Z0-9/]+)|\((?:in\s+)?([a-zA-Z0-9/]+)\)|\b(${KNOWN_SOLVENTS})\b))?[\])>]?$`,
    "i",
  );
  const pureMatch = value.match(pureRegex);
  if (pureMatch) {
    const val = parseFloat(pureMatch[1].replace(",", "."));
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      const carrierRaw = (pureMatch[2] || pureMatch[3] || pureMatch[4] || "").trim();
      let carrier: string | undefined;
      if (carrierRaw) {
        carrier = carrierRaw.toLowerCase().startsWith("in ")
          ? carrierRaw
          : `in ${carrierRaw.toUpperCase()}`;
      }
      return {
        cleanText: "",
        dilution: val,
        carrier,
      };
    }
  }

  // 3. Leading dilution in front of the material name:
  // e.g. "10% Bergamot", "10% in DPG Bergamot", "(10%) Bergamot", "[10%] Bergamot",
  // "(10% in DPG) Bergamot", "10% (DPG) Bergamot", "10% DPG Bergamot",
  // "@10% - Bergamot", "50% - PEA", "0.1% Civet", "2% Unknown Molecule"
  const leadRegex = new RegExp(
    String.raw`^[\[(<]?(?:@\s*|at\s+|dil\.?\s+|dilution\s+)?(${NUM})\s*%` +
      String.raw`(?:\s*(?:in\s+([a-zA-Z0-9/]+)|\((?:in\s+)?([a-zA-Z0-9/]+)\)|\b(${KNOWN_SOLVENTS})\b))?` +
      String.raw`[\])>]?\s*[-:•–—/,]?\s+(.+)$`,
    "i",
  );
  const leadMatch = value.match(leadRegex);
  if (leadMatch) {
    const candidateName = leadMatch[5].trim();
    if (!isPureCarrier(candidateName)) {
      const val = parseFloat(leadMatch[1].replace(",", "."));
      if (Number.isFinite(val) && val > 0 && val <= 100) {
        const carrierRaw = (leadMatch[2] || leadMatch[3] || leadMatch[4] || "").trim();
        let carrier: string | undefined;
        if (carrierRaw) {
          carrier = carrierRaw.toLowerCase().startsWith("in ")
            ? carrierRaw
            : `in ${carrierRaw.toUpperCase()}`;
        }
        return {
          cleanText: candidateName.replace(/^[\s(:–—\[,/\-]+|[\s):–—\],/\-]+$/g, "").trim(),
          dilution: val,
          carrier,
        };
      }
    }
  }

  // 4. Trailing or parenthetical dilution after the material name:
  // e.g. "Bergamot 10%", "Bergamot (10% in DPG)", "Bergamot @ 10%", "Bergamot 10% DPG", "Bergamot - 10%"
  const inlineRegex = new RegExp(
    String.raw`(?:\(\s*)?(?:@\s*|at\s+|dil\.?\s+|dilution\s+)?(${NUM})\s*%` +
      String.raw`(?:\s*(?:in\s+([a-zA-Z0-9/]+)|\((?:in\s+)?([a-zA-Z0-9/]+)\)|\b(${KNOWN_SOLVENTS})\b))?(?:\s*\))?`,
    "i",
  );
  const inlineMatch = value.match(inlineRegex);
  if (inlineMatch) {
    const val = parseFloat(inlineMatch[1].replace(",", "."));
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      const carrierRaw = (inlineMatch[2] || inlineMatch[3] || inlineMatch[4] || "").trim();
      let carrier: string | undefined;
      if (carrierRaw) {
        carrier = carrierRaw.toLowerCase().startsWith("in ")
          ? carrierRaw
          : `in ${carrierRaw.toUpperCase()}`;
      }
      const clean = value
        .replace(inlineMatch[0], "")
        .replace(/@|at\s*$/i, "")
        .replace(/^[\s(:–—\[,/\-]+|[\s):–—\],/\-]+$/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      return {
        cleanText: clean,
        dilution: val,
        carrier,
      };
    }
  }

  return { cleanText: value };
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

  // The parts column is the rightmost cell that is purely a number.
  let numIdx = -1;
  for (let i = cells.length - 1; i >= 1; i--) {
    if (new RegExp(`^${NUM}$`).test(cells[i].trim())) {
      numIdx = i;
      break;
    }
  }
  if (numIdx === -1) return null;

  const parts = parseFloat(cells[numIdx].replace(",", "."));
  if (!Number.isFinite(parts) || parts <= 0) return null;

  // Identify name column: usually index 0, unless index 0 is purely a dilution (e.g. "10%" or "10% in DPG") and index 1 has letters
  let nameIdx = 0;
  let cell0Dilution: number | null = null;
  let cell0Carrier: string | undefined = undefined;

  const cell0Dil = extractDilution(cells[0]);
  if (
    cell0Dil.dilution !== undefined &&
    cell0Dil.cleanText.length === 0 &&
    cells.length > 2 &&
    /[a-zA-Z]/.test(cells[1]) &&
    numIdx !== 1
  ) {
    nameIdx = 1;
    cell0Dilution = cell0Dil.dilution;
    cell0Carrier = cell0Dil.carrier;
  }

  let rawName = clean(cells[nameIdx]);
  if (!rawName || isNoise(rawName)) return null;

  // Extract CAS from name if present in parentheses or inline
  const fromNameCas = extractInlineCas(rawName);
  rawName = fromNameCas.cleanText;

  // Extract leading or trailing dilution from name
  const fromNameDil = extractDilution(rawName);
  rawName = fromNameDil.cleanText;

  // Other cells (for CAS, dilution, comments)
  const otherCells = cells.filter((_, i) => i !== nameIdx && i !== numIdx);
  const othersText = otherCells.join(" ");

  const fromOthersCas = extractInlineCas(othersText);
  const fromOthersDil = extractDilution(fromOthersCas.cleanText);

  const foundCas = fromNameCas.cas || fromOthersCas.cas;
  // If dilution is not specified on the line, it is neat (100%)
  const dilution = cell0Dilution ?? fromNameDil.dilution ?? fromOthersDil.dilution ?? 100;

  // Clean comment from dilution artifacts
  const cleanComment = fromOthersDil.cleanText
    ? fromOthersDil.cleanText
        .replace(new RegExp(String.raw`(?:@\s*|at\s+|dil\.?\s+|dilution\s+)?${NUM}\s*%`, "gi"), "")
        .replace(/^[\s(:–—\[,/\-]+|[\s):–—\],/\-]+$/g, "")
        .trim()
    : "";

  const carrier = cell0Carrier || fromNameDil.carrier || fromOthersDil.carrier;
  const comment = carrier
    ? cleanComment && cleanComment !== carrier
      ? `${carrier} · ${cleanComment}`
      : carrier
    : cleanComment || undefined;

  return {
    name: clean(rawName),
    parts,
    dilution,
    comment: comment || undefined,
    cas: normalizeCas(foundCas) ?? undefined,
  };
}

export function parseFormulaText(input: string): ParsedDoc {
  const lines = input.split(/\r?\n/);
  const out: ParsedLine[] = [];
  const skipped: string[] = [];
  let name: string | undefined;

  let seenLine = false;
  let total: number | undefined;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const stated = line.replace(/[|*_,\t]+(?!\d)/g, " ").match(new RegExp(String.raw`^\s*(?:grand\s+)?total\b[^\d%]*(${NUM})\s*(?:parts?|pts?|g|gr|grams?)?\s*$`, "i"));
    if (stated) {
      total = parseFloat(stated[1].replace(",", "."));
      continue;
    }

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
      cells = line
        .split("|")
        .map((c) => c.trim())
        .filter((c, i, a) => !(i === 0 && c === "") && !(i === a.length - 1 && c === ""));
    } else if (line.includes("\t")) {
      cells = line.split("\t").map((c) => c.trim());
    } else if (
      line.includes(",") &&
      line.replace(/\d,\d/g, "").includes(",") &&
      (/[a-zA-Z\x22\x27\s],|,[a-zA-Z\x22\x27\s]/.test(line) ||
        new RegExp(String.raw`,\s*${NUM}`).test(line.replace(/\d,\d/g, "")))
    ) {
      const csvSplit = line
        .split(/(?<!\d),(?!\d)|(?<=\D),(?=\d)|(?<=\d),(?=\D)/)
        .map((c) => c.trim());
      // Only treat as CSV if at least one cell is purely numeric
      if (csvSplit.some((c, i) => i > 0 && new RegExp(`^${NUM}$`).test(c))) {
        cells = csvSplit;
      }
    }

    if (!cells) {
      // Check if line ends with a dilution after the quantity, e.g. "Bergamot 18 10%", "Bergamot 18 @ 10%", "Bergamot 18 (10%)", "Bergamot 18 (10% in DPG)", "Bergamot 18, 10%"
      const trailingDilMatch = line.match(
        new RegExp(
          String.raw`^(.*?)[\s.:]+(${NUM})\s*(?:parts?|pts?|g|gr|grams?)?(?:\s*,\s*|\s+)` +
            String.raw`([\[(<]?(?:@\s*|at\s+|dil\.?\s+|dilution\s+)?${NUM}\s*%(?:\s*(?:in\s+[a-zA-Z0-9/]+|\((?:in\s+)?([a-zA-Z0-9/]+)\)|\b(?:${KNOWN_SOLVENTS})\b))?[\])>]?)$`,
          "i",
        ),
      );
      const trailingNeatMatch = line.match(
        new RegExp(
          String.raw`^(.*?)[\s.:]+(${NUM})\s*(?:parts?|pts?|g|gr|grams?)?(?:\s*,\s*|\s+)` +
            String.raw`([\[(<]?(?:@\s*|at\s+)?(?:neat|pure|undiluted)[\])>]?)$`,
          "i",
        ),
      );
      if (trailingDilMatch) {
        cells = [trailingDilMatch[1], trailingDilMatch[2], trailingDilMatch[3]];
      } else if (trailingNeatMatch) {
        cells = [trailingNeatMatch[1], trailingNeatMatch[2], trailingNeatMatch[3]];
      } else {
        // "Bergamot 18" or "Bergamot .... 18" or "10% Bergamot 18" or "Bergamot (CAS 8007-75-8) 18"
        const m = line.match(
          new RegExp(String.raw`^(.*?)[\s.:]+(${NUM})\s*(?:parts?|pts?|g|gr|grams?)?$`, "i"),
        );
        if (m) cells = [m[1], m[2]];
      }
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
    } else if (/\d/.test(line) && !isNoise(clean(cells[0] ?? ""))) {
      skipped.push(line);
    }
  }

  return { name, lines: out, skipped, total };
}

/* ----------------------------------------------------------- fuzzy matching */

/**
 * Calculates Damerau-Levenshtein distance between two strings, accounting for
 * character insertions, deletions, substitutions, and transpositions of adjacent characters.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  const matrix: number[][] = [];
  for (let i = 0; i <= al; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= bl; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= al; i++) {
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1, // deletion
        matrix[i][j - 1] + 1, // insertion
        matrix[i - 1][j - 1] + cost, // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + cost); // transposition
      }
    }
  }
  return matrix[al][bl];
}

/** Normalized similarity ratio between 0 and 1. */
export function stringSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const dist = damerauLevenshtein(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics
    .replace(/[\W_]+/g, " ") // non-alphanumeric to spaces
    .trim();
}

export type Confidence = "exact" | "close" | "weak" | "none";

export interface MatchResult<T> {
  match: T | null;
  confidence: Confidence;
  reason?: string;
}

/**
 * Autodetects an imported material against the library.
 *
 * Matching pipeline:
 * 1. CAS# match (if provided or present in line text) -> exact
 * 2. Exact case-insensitive / normalized name or synonym match -> exact
 * 3. Substring / containment match -> close
 * 4. Misspelled / typo detection via Damerau-Levenshtein distance -> close or weak
 * 5. Token overlap match -> weak
 * 6. None -> leaves as new wishlist item
 */
export function matchIngredient<
  T extends {
    id: string;
    name: string;
    synonym?: string | null;
    cas?: string | null;
    owned?: boolean;
  },
>(name: string, library: T[], rawCas?: string | null): MatchResult<T> {
  const inlineCas = extractInlineCas(name);
  const targetCas = normalizeCas(rawCas) || normalizeCas(inlineCas.cas);
  const cleanName = inlineCas.cleanText.trim();
  const normName = normalizeForMatch(cleanName);

  // 1. CAS# match
  if (targetCas) {
    const casMatched = library.find((i) => normalizeCas(i.cas) === targetCas);
    if (casMatched) {
      return {
        match: casMatched,
        confidence: "exact",
        reason: `CAS ${targetCas} (${casMatched.name})`,
      };
    }
  }

  if (!normName) return { match: null, confidence: "none", reason: "Blank name" };

  // 2. Exact name or synonym match
  const exact = library.find(
    (i) =>
      normalizeForMatch(i.name) === normName ||
      (i.synonym && normalizeForMatch(i.synonym) === normName),
  );
  if (exact) return { match: exact, confidence: "exact", reason: "Exact name match" };

  // 3. Substring / containment match (e.g. "Bergamot" vs "Bergamot FCF")
  const contains = library.find((i) => {
    const normI = normalizeForMatch(i.name);
    if (normI.length < 4 || normName.length < 4) return false;
    return normI.includes(normName) || normName.includes(normI);
  });
  if (contains) {
    return {
      match: contains,
      confidence: "close",
      reason: `Contains "${contains.name}"`,
    };
  }

  // 4. Misspelled name / fuzzy match (Damerau-Levenshtein)
  let bestFuzzy: { item: T; similarity: number; dist: number } | null = null;
  for (const item of library) {
    const normI = normalizeForMatch(item.name);
    const sim = stringSimilarity(normName, normI);
    const dist = damerauLevenshtein(normName, normI);

    if (!bestFuzzy || sim > bestFuzzy.similarity) {
      bestFuzzy = { item, similarity: sim, dist };
    }

    if (item.synonym) {
      const normSyn = normalizeForMatch(item.synonym);
      const synSim = stringSimilarity(normName, normSyn);
      const synDist = damerauLevenshtein(normName, normSyn);
      if (!bestFuzzy || synSim > bestFuzzy.similarity) {
        bestFuzzy = { item, similarity: synSim, dist: synDist };
      }
    }
  }

  if (bestFuzzy) {
    const minLen = Math.min(normName.length, bestFuzzy.item.name.length);
    // Allow edit distance of 1 for 4-5 letter words, distance <= 2 for words >= 6 chars, or similarity >= 0.80
    const isCloseTypo =
      (bestFuzzy.dist <= 1 && minLen >= 4) ||
      (bestFuzzy.dist <= 2 && minLen >= 6) ||
      bestFuzzy.similarity >= 0.82;

    if (isCloseTypo) {
      return {
        match: bestFuzzy.item,
        confidence: "close",
        reason: `Typo matched "${bestFuzzy.item.name}" (${Math.round(bestFuzzy.similarity * 100)}%)`,
      };
    }

    if (bestFuzzy.similarity >= 0.72) {
      return {
        match: bestFuzzy.item,
        confidence: "weak",
        reason: `Similar to "${bestFuzzy.item.name}"`,
      };
    }
  }

  // 5. Token overlap match (e.g. "Cedarwood Virginia" vs "Virginia Cedarwood")
  const tokens = normName.split(/\s+/).filter((t) => t.length > 2);
  let bestToken: { item: T; score: number } | null = null;
  for (const i of library) {
    const hay = `${i.name} ${i.synonym ?? ""}`.toLowerCase();
    const score = tokens.filter((t) => hay.includes(t)).length;
    if (score > 0 && (!bestToken || score > bestToken.score)) {
      bestToken = { item: i, score };
    }
  }
  if (bestToken && bestToken.score >= Math.max(1, tokens.length - 1)) {
    return {
      match: bestToken.item,
      confidence: "weak",
      reason: `Token overlap "${bestToken.item.name}"`,
    };
  }

  // 6. No match
  return { match: null, confidence: "none", reason: "Unmatched — will import to Wishlist" };
}
