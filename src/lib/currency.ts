/**
 * Every monetary figure in the application is stored in AED. The screens show it
 * in the currency chosen in Settings, converted by money() and shownAmount().
 *
 * Values may be *entered* in another currency; they are converted once, on
 * save, and the original pair is kept alongside for audit. Nothing downstream
 * — costing, shopping, production — ever has to know about conversion.
 */

export const BASE = "AED";
export const SYMBOL = "AED";

export const CURRENCIES = [
  { code: "AED", label: "UAE dirham" },
  { code: "GBP", label: "Pound sterling" },
  { code: "EUR", label: "Euro" },
  { code: "USD", label: "US dollar" },
  { code: "CHF", label: "Swiss franc" },
  { code: "INR", label: "Indian rupee" },
  { code: "JPY", label: "Japanese yen" },
  { code: "AUD", label: "Australian dollar" },
  { code: "CAD", label: "Canadian dollar" },
  { code: "SGD", label: "Singapore dollar" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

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

// ponytail: one value per running copy, set by the layout before the page draws. Two browsers showing different currencies at the same instant could cross on the server; the browser puts it right. Use a context if the app ever has several users.
let shown: { code: string; aedPerUnit: number } = { code: BASE, aedPerUnit: 1 };

export function showMoneyIn(code: string, aedPerUnit: number) {
  shown = currencyOf(code) !== BASE && aedPerUnit > 0 ? { code, aedPerUnit } : { code: BASE, aedPerUnit: 1 };
}
export const shownCode = () => shown.code;
/** An AED figure in the currency on screen. */
export const toShown = (aed: number) => aed / shown.aedPerUnit;
/** The same, written out without its currency, for a column whose header names it. Exports use amount(), which stays in AED. */
export const shownAmount = (aed: number, decimals = 2) => amount(toShown(aed), decimals);

/** The canonical way to render money. Never hand-format a figure elsewhere. */
export function money(aed: number, opts: { decimals?: number; compact?: boolean } = {}) {
  const value = toShown(aed);
  if (!Number.isFinite(value)) return `${shown.code} —`;
  const decimals = opts.decimals ?? 2;
  if (opts.compact && Math.abs(value) >= 1000) {
    return `${shown.code} ${(value / 1000).toFixed(1)}k`;
  }
  return `${shown.code} ${value.toLocaleString("en-AE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * A cost that may leave out materials with no price. Nothing priced: "—".
 * Some unpriced: "≥", because the true figure can only be higher.
 */
export function costMoney(value: number, unpriced: number, opts: { decimals?: number } = {}) {
  if (unpriced <= 0) return money(value, opts);
  return value > 0 ? `≥ ${money(value, opts)}` : "—";
}

/** Used where space is tight and the unit is already implied by a header. */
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
