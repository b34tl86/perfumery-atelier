/** Automatic batch codes: a form like PRO-YYYYMMDD-####, chosen in Settings, filled in with the batch's date and its number that day. */
export type CodeKind = "production" | "oil";
export const CODE_FORMATS: Record<CodeKind, string> = { production: "PRO-YYYYMMDD-####", oil: "OIL-YYYYMMDD-####" };

/** The form as typed, or the usual one when it is empty. */
export const codeFormat = (kind: CodeKind, typed: unknown) => String(typed ?? "").trim().slice(0, 40) || CODE_FORMATS[kind];

/** DD, MM, YY and YYYY become the date (YYYY-MM-DD), unless they are part of a word. */
export function batchCode(format: string, date: string): string {
  const [year, month, day] = date.split("-");
  const part: Record<string, string> = { DD: day, MM: month, YY: year.slice(-2), YYYY: year };
  return format.replace(/(?<![A-Za-z])(?:DD|MM|YYYY|YY)+(?![A-Za-z])/g, (run) => run.replace(/DD|MM|YYYY|YY/g, (p) => part[p]));
}

/** The first code that is not taken: #### becomes 0001, 0002 and so on, one digit for each #. Without any #, a taken code gets -2, -3 after it. */
export function freeCode(code: string, taken: readonly string[]): string {
  const used = new Set(taken);
  const numbered = (n: number) =>
    code.includes("#") ? code.replace(/#+/, (places) => String(n).padStart(places.length, "0")) : n === 1 ? code : `${code}-${n}`;
  let n = 1;
  while (used.has(numbered(n))) n++;
  return numbered(n);
}
