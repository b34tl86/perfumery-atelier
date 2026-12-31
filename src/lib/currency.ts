/**
 * Every monetary figure in the application is stored in AED. The screens and
 * the exports give it in the currency chosen in Settings, converted by money(),
 * shownAmount() and exportAmount(); a cost box takes it back with fromShown().
 *
 * Values may be *entered* in another currency; they are converted once, on
 * save, and the original pair is kept alongside for audit. Nothing downstream
 * — costing, shopping, production — ever has to know about conversion.
 */

export const BASE = "AED";

/** `decimals` is what the currency itself uses, where that is not two. */
export const CURRENCIES: readonly { code: string; label: string; symbol: string; decimals?: number }[] = [
  { code: "AED", label: "UAE dirham", symbol: "Dh" },
  { code: "GBP", label: "Pound sterling", symbol: "£" },
  { code: "EUR", label: "Euro", symbol: "€" },
  { code: "USD", label: "US dollar", symbol: "$" },
  { code: "CHF", label: "Swiss franc", symbol: "Fr" },
  { code: "INR", label: "Indian rupee", symbol: "₹" },
  { code: "JPY", label: "Japanese yen", symbol: "¥", decimals: 0 },
  { code: "AUD", label: "Australian dollar", symbol: "A$" },
  { code: "CAD", label: "Canadian dollar", symbol: "C$" },
  { code: "SGD", label: "Singapore dollar", symbol: "S$" },
  { code: "SAR", label: "Saudi riyal", symbol: "SR" },
  { code: "QAR", label: "Qatari riyal", symbol: "QR" },
  { code: "KWD", label: "Kuwaiti dinar", symbol: "KD", decimals: 3 },
  { code: "BHD", label: "Bahraini dinar", symbol: "BD", decimals: 3 },
  { code: "OMR", label: "Omani rial", symbol: "RO", decimals: 3 },
  { code: "PHP", label: "Philippine peso", symbol: "₱" },
];

/** How many AED one unit of each currency buys. */
export type RateTable = Record<string, number>;

/**
 * Last-resort rates, used only when no cached or manual rate exists and the
 * network is unavailable. Deliberately rounded: they exist so a figure is
 * never silently wrong by an order of magnitude, not to be accurate.
 */
export const FALLBACK_RATES: RateTable = {
  AED: 1,
  GBP: 4.86,
  EUR: 4.12,
  USD: 3.6725,
  CHF: 4.4,
  INR: 0.044,
  JPY: 0.024,
  AUD: 2.4,
  CAD: 2.65,
  SGD: 2.8,
  SAR: 0.979,
  QAR: 1.009,
  KWD: 11.95,
  BHD: 9.74,
  OMR: 9.55,
  PHP: 0.063,
};

export interface ConversionResult {
  /** The value in AED. */
  aed: number;
  rate: number;
  /** True when the rate came from FALLBACK_RATES rather than a real one. */
  approximate: boolean;
}

export function convertToAed(
  amount: number,
  from: string | null | undefined,
  rates: RateTable,
): ConversionResult {
  const code = (from ?? BASE).toUpperCase();
  if (!Number.isFinite(amount)) return { aed: 0, rate: 1, approximate: false };
  if (code === BASE) return { aed: amount, rate: 1, approximate: false };

  const live = rates[code];
  if (typeof live === "number" && live > 0) {
    return { aed: amount * live, rate: live, approximate: false };
  }
  const fallback = FALLBACK_RATES[code];
  if (typeof fallback === "number") {
    return { aed: amount * fallback, rate: fallback, approximate: true };
  }
  // An unknown currency is left alone rather than guessed at.
  return { aed: amount, rate: 1, approximate: true };
}

/** Which currency the screens show, kept in a cookie like the theme. */
export const CURRENCY_COOKIE = "currency";
export const currencyOf = (v: string | undefined): string => (CURRENCIES.some((c) => c.code === v) ? v! : BASE);

/** How an amount is written: "USD 10.00" or "10.00 $". No decimals set means the currency's own. */
export type MoneyLook = { symbol: boolean; after: boolean; decimals: number | null };
export const PLAIN_LOOK: MoneyLook = { symbol: false, after: false, decimals: null };
export const LOOK_COOKIE = "money_look";
export const lookText = (l: MoneyLook) => `${l.symbol ? "symbol" : "code"}.${l.after ? "after" : "before"}.${l.decimals ?? "auto"}`;
export function lookOf(v: string | undefined): MoneyLook {
  const m = /^(symbol|code)\.(before|after)\.(auto|[0-4])$/.exec(v ?? "");
  return m ? { symbol: m[1] === "symbol", after: m[2] === "after", decimals: m[3] === "auto" ? null : Number(m[3]) } : PLAIN_LOOK;
}

export type Shown = { code: string; aedPerUnit: number; look: MoneyLook };

// ponytail: one value per running copy, set by the layout before the page draws. Two browsers showing different currencies at the same instant could cross on the server; the browser puts it right. Use a context if the app ever has several users.
let shown: Shown = { code: BASE, aedPerUnit: 1, look: PLAIN_LOOK };
let finder: RegExp | null = null;

export function showMoneyIn(code: string, aedPerUnit: number, look: MoneyLook = PLAIN_LOOK) {
  finder = null;
  shown = currencyOf(code) !== BASE && aedPerUnit > 0 ? { code, aedPerUnit, look } : { code: BASE, aedPerUnit: 1, look };
}
export const shownCode = () => shown.code;

/** An AED figure in the currency on screen. With `rates`, at those: what a batch cost is converted at the rate of its own day. */
export const toShown = (aed: number, rates?: RateTable, as: Shown = shown) => aed / (rates && rates[as.code] > 0 ? rates[as.code] : as.aedPerUnit);
/** What was typed in the currency on screen, in AED. */
export const fromShown = (value: number) => value * shown.aedPerUnit;

const known = (code: string) => CURRENCIES.find((c) => c.code === code);
const own = (code: string) => known(code)?.decimals ?? 2;

/**
 * How many decimals to write. A place that asks for three, for a cost per gram,
 * wants one more than usual, whatever is usual for the currency. Something
 * below one unit keeps two, so a cheap material in yen does not read as free.
 */
function places(value: number, as: Shown, asked = 2) {
  if (asked === 0) return 0;
  const d = Math.max(0, (as.look.decimals ?? own(as.code)) + asked - 2);
  return d < 2 && value !== 0 && Math.abs(value) < 1 ? 2 : d;
}

/** The figure without its currency, for a column whose header names it. */
export function shownAmount(aed: number, decimals = 2) {
  const value = toShown(aed);
  return amount(value, places(value, shown, decimals));
}

/** The same for a file: never fewer decimals than the currency has. `fine` is for a price per gram, which another currency can make very small. */
export const exportAmount = (aed: number, opts: { fine?: boolean; rates?: RateTable } = {}) =>
  amount(toShown(aed, opts.rates), exportPlaces(shown.code, opts.fine));
export const exportPlaces = (code: string, fine = false) => Math.max(2, own(code)) + (fine && code !== BASE ? 2 : 0);

/** The rate a file was made at, for its column heading, so that read back it gives the same AED. */
export const rateNote = () => (shown.code === BASE ? "" : ` (1 ${shown.code} = ${Number(shown.aedPerUnit.toPrecision(9))} AED)`);

/** The currency and the rate a column heading names, and what is left of it. */
export function headingMoney(heading: string): { label: string; code: string | null; rate: number | null } {
  const note = /\(\s*1 [A-Z]{3} = ([\d.]+) AED\s*\)/i.exec(heading);
  const bare = note ? heading.replace(note[0], "") : heading;
  const code = CURRENCIES.find((c) => new RegExp(`(^|[^a-z])${c.code}([^a-z]|$)|${c.code}\\s*$`, "i").test(bare))?.code ?? null;
  const rate = Number(note?.[1]);
  return { label: (code ? bare.replace(new RegExp(code, "i"), "") : bare).trim(), code, rate: rate > 0 ? rate : null };
}

/** A figure for a cost box, rounded to be read, but never to nothing. */
export function boxFigure(aed: number) {
  if (shown.code === BASE) return String(Number(aed.toFixed(4)));
  const value = toShown(aed);
  return String(Number(Math.abs(value) < 1 ? value.toPrecision(4) : value.toFixed(Math.max(2, own(shown.code)))));
}

/** The canonical way to render money. Never hand-format a figure elsewhere. `as` is for trying a look out before it is saved. */
export function money(aed: number, opts: { decimals?: number; compact?: boolean; rates?: RateTable; as?: Shown } = {}) {
  const as = opts.as ?? shown;
  const value = toShown(aed, opts.rates, as);
  const tag = as.look.symbol ? (known(as.code)?.symbol ?? as.code) : as.code;
  const write = (figure: string) => (as.look.after ? `${figure} ${tag}` : `${tag}${/[a-z]$/i.test(tag) ? " " : ""}${figure}`);
  if (!Number.isFinite(value)) return write("—");
  if (opts.compact && Math.abs(value) >= 1000) return write(`${(value / 1000).toFixed(1)}k`);
  return write(amount(value, places(value, as, opts.decimals)));
}

const escape = (s: string) => s.replace(/[$]/g, "\\$&");
/** Whether a text has an amount in it, in any currency and any look, for privacy mode. */
export const hasMoney = (text: string) => (finder ??= moneyFinder()).test(text);
function moneyFinder() {
  // A symbol in letters is looked for only when it is the one in use: "SR 5" can be a product's name.
  const symbol = known(shown.code)?.symbol ?? "";
  const tags = [...CURRENCIES.flatMap((c) => (/[a-z]$/i.test(c.symbol) ? [c.code] : [c.code, escape(c.symbol)])), ...(shown.look.symbol ? [escape(symbol)] : [])].join("|");
  return new RegExp(`(?<![a-z])(?:${tags})\\s?-?\\d|\\dk?\\s?(?:${tags})(?![a-z])`, "i");
}

/**
 * A cost that may leave out materials with no price. Nothing priced: "—".
 * Some unpriced: "≥", because the true figure can only be higher.
 */
export function costMoney(value: number, unpriced: number, opts: { decimals?: number; rates?: RateTable; as?: Shown } = {}) {
  if (unpriced <= 0) return money(value, opts);
  return value > 0 ? `≥ ${money(value, opts)}` : "—";
}

/** What is left after a cost that may leave materials out: "≤" then, because the true figure can only be lower. */
export const profitMoney = (value: number, unpriced: number) => `${unpriced > 0 ? "≤ " : ""}${money(value)}`;

/** The change between two amounts as they are written, so a difference that can be seen between them is never shown as none. */
export function moneyChange(a: number, b: number, opts: { decimals?: number } = {}) {
  const [x, y] = [toShown(a), toShown(b)];
  const d = Math.max(places(x, shown, opts.decimals), places(y, shown, opts.decimals));
  const by = Number((Number(y.toFixed(d)) - Number(x.toFixed(d))).toFixed(d));
  return { by, text: by === 0 ? "—" : `${by > 0 ? "+" : "−"}${money(fromShown(Math.abs(by)), opts)}` };
}

/** A plain number with its decimals: grams, millilitres, or money already converted. */
export function amount(value: number, decimals = 2) {
  return Number.isFinite(value)
    ? value.toLocaleString("en-AE", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : "—";
}

/** A short note for the UI when a figure was entered in another currency. */
export function auditNote(original?: number | null, currency?: string | null) {
  if (original == null || !currency || currency.toUpperCase() === BASE) return null;
  return `entered as ${currency.toUpperCase()} ${original.toLocaleString("en-AE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
