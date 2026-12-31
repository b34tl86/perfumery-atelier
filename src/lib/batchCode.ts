/** Automatic batch codes: a form like PROD-DDMMYY, chosen in Settings, filled in with the batch's date. */
export type CodeKind = "production" | "oil";
export const CODE_FORMATS: Record<CodeKind, string> = { production: "PROD-DDMMYY", oil: "OIL-DDMMYY" };

/** The form as typed, or the usual one when it is empty. */
export const codeFormat = (kind: CodeKind, typed: unknown) => String(typed ?? "").trim().slice(0, 40) || CODE_FORMATS[kind];

/** DD, MM, YY and YYYY become the date (YYYY-MM-DD), unless they are part of a word. */
export function batchCode(format: string, date: string): string {
  const [year, month, day] = date.split("-");
  const part: Record<string, string> = { DD: day, MM: month, YY: year.slice(-2), YYYY: year };
  return format.replace(/(?<![A-Za-z])(?:DD|MM|YYYY|YY)+(?![A-Za-z])/g, (run) => run.replace(/DD|MM|YYYY|YY/g, (p) => part[p]));
}

/** The code, or with -2, -3 and so on after it when it is taken. */
export function freeCode(code: string, taken: readonly string[]): string {
  const used = new Set(taken);
  let free = code;
  for (let n = 2; used.has(free); n++) free = `${code}-${n}`;
  return free;
}
