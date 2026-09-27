"use client";
import { useState, useTransition, useEffect } from "react";
import { Button, Panel, TableWrap, Td, Th, Tr } from "@/components/ui";
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";

export function SettingsClient({
  settings,
  entries,
  aiGatewayConnected
}: {
  settings: any;
  entries: any[];
  aiGatewayConnected: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSaveDefaults = (formData: FormData) => {
    startTransition(async () => {
      await saveSettings(formData);
      showToast("Bench defaults saved successfully");
    });
  };

  const handlePinRate = (formData: FormData) => {
    startTransition(async () => {
      await saveManualRate(formData);
      showToast("Currency rate pinned");
    });
  };

  const handleClearRate = (formData: FormData) => {
    startTransition(async () => {
      await clearRateOverride(formData);
      showToast("Currency override cleared");
    });
  };

  
  const [privacy, setPrivacy] = useState(false);

  useEffect(() => {
    setPrivacy(localStorage.getItem("privacy_mode") === "true");
  }, []);

  const togglePrivacy = () => {
    const next = !privacy;
    setPrivacy(next);
    window.dispatchEvent(new CustomEvent("toggle-privacy", { detail: { active: next } }));
    showToast(next ? "Privacy Mode Enabled (Prices hidden)" : "Privacy Mode Disabled");
  };

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {/* Privacy Mode */}
      <Panel title="Security & Privacy" className="lg:col-span-2">
        <div className="flex items-center justify-between p-3 text-[12px]">
          <div>
            <span className="font-semibold text-bright">Privacy Mode</span>
            <p className="text-[10px] text-mute mt-1">
              Obfuscate all financial costs, AED values, and prices across the dashboard to protect trade secrets during presentations or screen sharing.
            </p>
          </div>
          <button
            onClick={togglePrivacy}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-gold/50 ${
              privacy ? "bg-gold" : "bg-ink-700"
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-ink-950 transition-transform ${
                privacy ? "translate-x-5" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </Panel>

      {/* AI Gateway Status */}
      <Panel title="System Status" className="lg:col-span-2">
        <div className="flex items-center justify-between p-3 text-[12px]">
          <div>
            <span className="font-semibold text-bright">AI Gateway Integration</span>
            <p className="text-[10px] text-mute mt-1">
              Required for multimodal features like image extraction.
            </p>
          </div>
          {aiGatewayConnected ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-ok/10 border border-ok/30 text-ok text-[11px] font-medium tracking-wide">
              <div className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
              CONNECTED
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-danger/10 border border-danger/30 text-danger text-[11px] font-medium tracking-wide">
              <div className="w-1.5 h-1.5 rounded-full bg-danger" />
              MISSING API KEY
            </div>
          )}
        </div>
      </Panel>

      <Panel title="Bench defaults">
        <form action={handleSaveDefaults} className="grid grid-cols-2 gap-2.5 p-3">
          <div>
            <label>Display currency</label>
            <div className="rounded border border-ink-700 bg-ink-900 px-2 py-1.5 text-[12px] text-dim">
              AED — United Arab Emirates dirham
            </div>
            <p className="mt-0.5 text-[10px] text-mute">
              Every figure is stored and shown in AED.
            </p>
          </div>
          <div>
            <label>Ethanol price / g</label>
            <input
              type="number"
              step="0.01"
              name="alcoholPricePerG"
              defaultValue={settings.alcoholPricePerG}
              className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-[12px]"
            />
          </div>
          <div>
            <label>Maceration days</label>
            <input
              type="number"
              step="1"
              name="macerationDays"
              defaultValue={settings.macerationDays}
              className="w-full bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-[12px]"
            />
          </div>
          <div>
          <div className="col-span-2 mt-2">
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending ? "Saving..." : "Save settings"}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title="About this install">
        <div className="space-y-2 p-3 text-[11px] text-mute">
          <p>
            <span className="text-dim">Storage.</span> Everything lives in a Neon
            Postgres database.
          </p>
          <p>
            <span className="text-dim">Install.</span> Open the
            menu and choose &ldquo;Add to Home screen&rdquo;.
          </p>
        </div>
      </Panel>

      <Panel
        title="Currency rates"
        className="lg:col-span-2 relative"
        right={
          <span className="text-[10px] text-mute">
            AED per unit · refreshed daily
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
                  {e.updatedAt ? new Date(e.updatedAt).toISOString().slice(0, 10) : "—"}
                </Td>
                <Td>
                  <div className="flex items-center gap-1.5">
                    <form action={handlePinRate} className="flex items-center gap-1.5">
                      <input type="hidden" name="code" value={e.code} />
                      <input
                        type="number"
                        step="0.0001"
                        name="aedPerUnit"
                        defaultValue={e.rate.toFixed(4)}
                        className="num w-24 text-right bg-ink-900 border border-ink-700 rounded px-1"
                        aria-label={`AED per ${e.code}`}
                      />
                      <Button type="submit" disabled={isPending}>Pin</Button>
                    </form>
                    {e.manual && (
                      <form action={handleClearRate}>
                        <input type="hidden" name="code" value={e.code} />
                        <Button type="submit" variant="danger" disabled={isPending}>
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
      </Panel>

      {/* Global Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 fade-in bg-ok text-ink-950 px-4 py-2 rounded shadow-lg text-[13px] font-medium flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          {toast}
        </div>
      )}
    </div>
  );
}
