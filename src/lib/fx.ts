import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { fxRates } from "@/db/schema";
import { cookies } from "next/headers";
import { BASE, CURRENCIES, CURRENCY_COOKIE, FALLBACK_RATES, LOOK_COOKIE, currencyOf, lookOf, showMoneyIn, type RateTable, type Shown } from "./currency";

/** Rates older than this are refreshed on the next read. */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Keyless, no registration, updated daily. */
const SOURCE = "https://open.er-api.com/v6/latest/AED";

/**
 * Current rates, expressed as AED per one unit of each currency.
 *
 * Reads the cache first, refreshes it in the background when stale, and never
 * throws: a failed lookup falls back to the last known figure and then to the
 * rounded constants, so a price is never blocked on a currency API.
 */
export async function getRates(): Promise<RateTable> {
  const db = getDb();
  let cached: { code: string; aedPerUnit: number; manual: boolean; updatedAt: Date }[] = [];
  try {
    cached = await db.select().from(fxRates);
  } catch {
    return { ...FALLBACK_RATES };
  }

  const table: RateTable = { ...FALLBACK_RATES, [BASE]: 1 };
  for (const r of cached) table[r.code] = r.aedPerUnit;

  const have = new Map(cached.map((r) => [r.code, r]));
  const tracked = CURRENCIES.map((c) => c.code).filter((code) => code !== BASE);

  // A currency with no row has never been fetched — it is sitting on a rounded
  // constant — so refresh for it even when the rows we do have are recent. This
  // is what makes clearing a manual override take effect immediately.
  const missing = tracked.some((code) => !have.has(code));

  // Staleness is judged by the oldest feed-set row, not the newest: one fresh
  // row must not vouch for the rest of the table.
  const oldest = tracked.reduce((min, code) => {
    const r = have.get(code);
    return r && !r.manual ? Math.min(min, r.updatedAt.getTime()) : min;
  }, Infinity);

  if (!missing && Date.now() - oldest < MAX_AGE_MS) return table;

  try {
    const res = await fetch(SOURCE, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return table;
    const body = (await res.json()) as { rates?: Record<string, number> };
    if (!body.rates) return table;

    const manual = new Set(cached.filter((c) => c.manual).map((c) => c.code));
    const rows = CURRENCIES.map((c) => c.code)
      // The API gives units-per-AED; we store AED-per-unit.
      .filter((code) => code !== BASE && body.rates![code] && !manual.has(code))
      .map((code) => ({
        code,
        aedPerUnit: 1 / body.rates![code],
        manual: false,
        updatedAt: new Date(),
      }));

    for (const row of rows) {
      await db
        .insert(fxRates)
        .values(row)
        .onConflictDoUpdate({
          target: fxRates.code,
          set: { aedPerUnit: row.aedPerUnit, updatedAt: row.updatedAt },
        });
      table[row.code] = row.aedPerUnit;
    }
    await db
      .insert(fxRates)
      .values({ code: BASE, aedPerUnit: 1, manual: false })
      .onConflictDoNothing();
  } catch {
    // Keep whatever we already had.
  }
  return table;
}

/** The currency chosen in Settings and its rate. Also sets it for what the server draws, so a page with money in a Server Component calls this itself: a page does not wait for the layout. */
export async function loadShownCurrency(): Promise<Shown> {
  const jar = await cookies();
  const code = currencyOf(jar.get(CURRENCY_COOKIE)?.value);
  const look = lookOf(jar.get(LOOK_COOKIE)?.value);
  const aedPerUnit = code === BASE ? 1 : (await getRates())[code];
  showMoneyIn(code, aedPerUnit, look);
  return { code, aedPerUnit, look };
}

export async function listRates() {
  try {
    return await getDb().select().from(fxRates);
  } catch {
    return [];
  }
}

/** The rates as last saved, without asking the feed: recording a batch does not wait for it. A currency never fetched is left out, so a rounded guess is not kept as that day's rate. */
export async function savedRates(): Promise<RateTable> {
  return Object.fromEntries((await listRates()).map((r) => [r.code, r.aedPerUnit]));
}

/** A hand-set rate wins over the feed until it is cleared. */
export async function setManualRate(code: string, aedPerUnit: number) {
  const db = getDb();
  await db
    .insert(fxRates)
    .values({ code: code.toUpperCase(), aedPerUnit, manual: true, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: fxRates.code,
      set: { aedPerUnit, manual: true, updatedAt: new Date() },
    });
}

export async function clearManualRate(code: string) {
  await getDb().delete(fxRates).where(eq(fxRates.code, code.toUpperCase()));
}
