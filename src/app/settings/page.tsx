import { Button, Panel, TableWrap, Td, Th, Tr } from "@/components/ui";
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";
import { getSettings } from "@/db/queries";
import { BASE, CURRENCIES, FALLBACK_RATES } from "@/lib/currency";
import { getRates, listRates } from "@/lib/fx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings — Atelier" };

export default async function SettingsPage() {
  // getRates first: it refreshes a stale cache, so the table below is current.
  const [settings, rates, rows] = await Promise.all([getSettings(), getRates(), listRates()]);
  const cached = new Map(rows.map((r) => [r.code, r]));
  const entries = CURRENCIES.filter((c) => c.code !== BASE).map((c) => {
    const row = cached.get(c.code);
    return {
      ...c,
      rate: rates[c.code] ?? FALLBACK_RATES[c.code] ?? 0,
      manual: row?.manual ?? false,
      // No row at all means nothing has been fetched or set: the figure shown
      // is the rounded constant, and it is honest to say so.
      source: row ? (row.manual ? "set by hand" : "feed") : "estimate",
      updatedAt: row?.updatedAt ?? null,
    };
  });
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Bench defaults">
        <form action={saveSettings} className="grid grid-cols-2 gap-2.5 p-3">
          <div>
            <label>Display currency</label>
            <div className="rounded border border-ink-700 bg-ink-900 px-2 py-1.5 text-[12px] text-dim">
              AED — United Arab Emirates dirham
            </div>
            <p className="mt-0.5 text-[10px] text-mute">
              Every figure is stored and shown in AED. Prices may be entered in another
              currency and are converted on save.
            </p>
          </div>
          <div>
            <label>Ethanol price / kg</label>
            <input
              type="number"
              step="0.01"
              name="alcoholPricePerKg"
              defaultValue={settings.alcoholPricePerKg}
            />
          </div>
          <div>
            <label>Maceration days</label>
            <input
              type="number"
              step="1"
              name="macerationDays"
              defaultValue={settings.macerationDays}
            />
          </div>
          <div className="col-span-2">
            <Button type="submit" variant="primary">
              Save settings
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title="About this install">
        <div className="space-y-2 p-3 text-[11px] text-mute">
          <p>
            <span className="text-dim">Storage.</span> Everything lives in a Neon
            Postgres database provisioned through the Vercel Marketplace. The app reads
            it directly, so any device you sign into sees the same bench.
          </p>
          <p>
            <span className="text-dim">Install.</span> In Chrome on Android, open the
            menu and choose &ldquo;Add to Home screen&rdquo;. On iOS, use Share &rarr; Add to
            Home Screen. It opens standalone, without browser chrome.
          </p>
          <p>
            <span className="text-dim">Offline.</span> The shell is cached, but formulas
            are always fetched live — a stale formula is worse than none.
          </p>
        </div>
      </Panel>

      <Panel
        title="Currency rates"
        className="lg:col-span-2"
        right={
          <span className="text-[10px] text-mute">
            AED per unit · refreshed daily · a hand-set rate is never overwritten
          </span>
        }
      >
        <TableWrap>
          <thead>
            <tr>
              <Th>Currency</Th>
              <Th align="right">AED per 1</Th>
              <Th>Source</Th>
              <Th>Updated</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <Tr key={e.code}>
                <Td>
                  <span className="text-bright">{e.code}</span>{" "}
                  <span className="text-mute">{e.label}</span>
                </Td>
                <Td align="right" mono>
                  {e.rate.toFixed(4)}
                </Td>
                <Td>
                  <span className={e.source === "estimate" ? "text-danger" : "text-mute"}>
                    {e.source}
                  </span>
                </Td>
                <Td className="text-mute">
                  {e.updatedAt ? e.updatedAt.toISOString().slice(0, 10) : "—"}
                </Td>
                <Td>
                  <div className="flex items-center gap-1.5">
                    <form action={saveManualRate} className="flex items-center gap-1.5">
                      <input type="hidden" name="code" value={e.code} />
                      <input
                        type="number"
                        step="0.0001"
                        name="aedPerUnit"
                        defaultValue={e.rate.toFixed(4)}
                        className="num w-24 text-right"
                        aria-label={`AED per ${e.code}`}
                      />
                      <Button type="submit">Pin</Button>
                    </form>
                    {e.manual && (
                      <form action={clearRateOverride}>
                        <input type="hidden" name="code" value={e.code} />
                        <Button type="submit" variant="danger">
                          Clear
                        </Button>
                      </form>
                    )}
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
        <p className="border-t border-ink-700 px-3 py-2 text-[10px] text-mute">
          Pin a rate when you know what a purchase actually cost — the bank&rsquo;s figure
          including its fee is the true cost of the material, and it beats a mid-market
          rate. Clearing an override hands the currency back to the feed.
        </p>
      </Panel>
    </div>
  );
}
