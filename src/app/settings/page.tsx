import { Button, Panel } from "@/components/ui";
import { saveSettings } from "@/app/actions";
import { getSettings } from "@/db/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings — Atelier" };

export default async function SettingsPage() {
  const settings = await getSettings();
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Bench defaults">
        <form action={saveSettings} className="grid grid-cols-2 gap-2.5 p-3">
          <div>
            <label>Currency symbol</label>
            <input name="currency" defaultValue={settings.currency} />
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
    </div>
  );
}
