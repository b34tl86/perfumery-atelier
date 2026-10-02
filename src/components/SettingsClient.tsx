"use client";
import { useState, useTransition } from "react";
import { Button, Panel, SearchInput, TableWrap, Td, Th, Tr } from "@/components/ui";
import { Tooltip } from "@/components/Tooltip";

function Field({ label, help, children, span = 1 }: { label: string; help?: string; children: React.ReactNode; span?: 1 | 2 }) {
  const cls = span === 2 ? "col-span-2" : "";
  return (
    <div className={`flex flex-col gap-1.5 ${cls}`}>
      <div className="flex items-center gap-1.5 mb-0.5">
        <label className="mb-0 text-[11px] font-medium text-mute">{label}</label>
        {help && (
          <Tooltip label={help} side="top">
            <span className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-ink-800 text-[9px] font-bold text-mute transition-colors hover:bg-ink-700 hover:text-bright">
              ?
            </span>
          </Tooltip>
        )}
      </div>
      {children}
    </div>
  );
}
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";

type SettingsRecord = Record<string, string | number | boolean | null | undefined>;
type RateEntry = { code: string; label: string; rate: number; manual?: boolean };

export function SettingsClient({
  settings,
  entries,
  aiGatewayConnected,
  ingredients = []
}: {
  settings: SettingsRecord;
  entries: RateEntry[];
  aiGatewayConnected: boolean;
  ingredients?: Array<{ id: string; name: string }>;
}) {
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [privacy, setPrivacy] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("privacy_mode") === "true";
  });
  const [fixatives, setFixatives] = useState<string[]>(() => {
    const raw = typeof settings.customFixatives === "string"
      ? settings.customFixatives
      : "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505";
    return raw.split(",").map((s: string) => s.trim()).filter(Boolean);
  });
  const [fixativeSearch, setFixativeSearch] = useState("");
  const valueText = (value: SettingsRecord[string]) => value == null ? "" : String(value);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSaveDefaults = (formData: FormData) => {
    startTransition(async () => {
      await saveSettings(formData);
      showToast("Settings saved successfully");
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

  const togglePrivacy = () => {
    const next = !privacy;
    setPrivacy(next);
    localStorage.setItem("privacy_mode", String(next));
    window.dispatchEvent(new Event("storage"));
    showToast(next ? "Privacy mode enabled" : "Privacy mode disabled");
  };

  const tabs = [
    { id: "profile", label: "Profile & Account" },
    { id: "bench", label: "Bench Defaults" },
    { id: "inspiredOils", label: "Inspired Oils Costing" },
    { id: "currency", label: "Currency & Rates" },
    { id: "ai", label: "AI & Integrations" },
    { id: "security", label: "Security & System" },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-medium text-bright">Settings</h1>
        <p className="text-xs text-mute mt-1">Manage your account, preferences, and system configurations.</p>
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar Tabs */}
        <nav className="md:w-48 shrink-0 flex flex-col gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`text-left px-3 py-2 rounded-md text-[12px] transition-colors ${
                activeTab === tab.id
                  ? "bg-ink-800 text-bright font-medium"
                  : "text-dim hover:text-bright hover:bg-ink-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          {activeTab === "profile" && (
            <Panel title="Profile & Account">
              <form action={handleSaveDefaults} className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label>Name</label>
                    <input type="text" name="profileName" defaultValue={valueText(settings.profileName)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="Master Perfumer" />
                  </div>
                  <div>
                    <label>Email</label>
                    <input type="email" name="profileEmail" defaultValue={valueText(settings.profileEmail)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="hello@example.com" />
                  </div>
                  <div>
                    <label>Phone</label>
                    <input type="tel" name="profilePhone" defaultValue={valueText(settings.profilePhone)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="+1234567890" />
                  </div>
                  <div>
                    <label>Language</label>
                    <select name="profileLanguage" defaultValue={valueText(settings.profileLanguage)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1">
                      <option value="en">English</option>
                      <option value="ar">Arabic</option>
                      <option value="fr">French</option>
                    </select>
                  </div>
                  <div>
                    <label>Timezone</label>
                    <input type="text" name="profileTimezone" defaultValue={valueText(settings.profileTimezone)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="Asia/Dubai" />
                  </div>
                  <div>
                    <label>Avatar URL</label>
                    <input type="url" name="profileAvatar" defaultValue={valueText(settings.profileAvatar)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="https://..." />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={isPending}>
                    {isPending ? "Saving..." : "Save Profile"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {activeTab === "inspiredOils" && (
            <Panel title="Inspired Oils Costing Defaults">
              <form action={handleSaveDefaults} className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Target Volume (ml)" help="Default target volume for inspired oils.">
                    <input type="number" step="1" min="1" name="defaultTargetVolume" defaultValue={valueText(settings.defaultTargetVolume)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Concentrate (%)" help="Default fragrance concentrate percentage.">
                    <input type="number" step="0.1" min="0" max="100" name="defaultConcentratePercent" defaultValue={valueText(settings.defaultConcentratePercent)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Bottle Cost" help="Default cost for the empty bottle.">
                    <input type="number" step="0.01" name="defaultBottleCost" defaultValue={valueText(settings.defaultBottleCost)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Box Cost" help="Default cost for the packaging box.">
                    <input type="number" step="0.01" name="defaultBoxCost" defaultValue={valueText(settings.defaultBoxCost)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Labor Cost" help="Default labor cost for filling and packing.">
                    <input type="number" step="0.01" name="defaultLaborCost" defaultValue={valueText(settings.defaultLaborCost)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Overhead (%)" help="Default overhead percentage added to cost.">
                    <input type="number" step="0.1" name="defaultOverheadPercent" defaultValue={valueText(settings.defaultOverheadPercent)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Target Gross Margin (%)" help="Default profit as a percentage of sell price (0% to under 100%).">
                    <input type="number" step="0.1" name="defaultTargetMargin" defaultValue={valueText(settings.defaultTargetMargin)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                </div>
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={isPending}>
                    {isPending ? "Saving..." : "Save Defaults"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {activeTab === "bench" && (
            <Panel title="Bench Defaults">
              <form action={handleSaveDefaults} className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Ethanol price / g" help="Used for finished product costing.">
                    <input type="number" step="any" name="alcoholPricePerG" defaultValue={valueText(settings.alcoholPricePerG)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Maceration days" help="Default resting period for formulas.">
                    <input type="number" step="1" name="macerationDays" defaultValue={valueText(settings.macerationDays)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Lot Prefix" help="Prefix for auto-generated lot codes.">
                    <input type="text" name="lotPrefix" defaultValue={valueText(settings.lotPrefix)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" placeholder="LOT-" />
                  </Field>
                  <Field label="Lot Sequence Start" help="The next numerical value to assign.">
                    <input type="number" step="1" name="lotNextNumber" defaultValue={valueText(settings.lotNextNumber)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>
                  <Field label="Quick Add Fixatives" span={2} help="Pick from your materials library. These will appear as quick-add buttons in the Inspired Oils Costing Dashboard.">
                    <input type="hidden" name="customFixatives" value={fixatives.join(", ")} />
                    
                    <div className="mt-2 flex flex-wrap gap-2">
                      {fixatives.map((f: string) => (
                        <div key={f} className="flex items-center gap-1 bg-ink-800 border border-ink-700 rounded px-2 py-1 text-xs text-bright">
                          <span>{f}</span>
                          <button type="button" onClick={() => setFixatives(fixatives.filter((x: string) => x !== f))} className="text-mute hover:text-danger ml-1">&times;</button>
                        </div>
                      ))}
                    </div>

                    <div className="relative mt-2">
                      <SearchInput
                        value={fixativeSearch}
                        onChange={e => setFixativeSearch(e.target.value)}
                        onClear={() => setFixativeSearch("")}
                        placeholder="Search your library to add a fixative…"
                      />
                      {fixativeSearch && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
                          {ingredients.filter((i) => i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) && !fixatives.includes(i.name)).slice(0, 10).map((i) => (
                            <div 
                              key={i.id} 
                              onClick={() => { setFixatives([...fixatives, i.name]); setFixativeSearch(""); }}
                              className="p-2 hover:bg-ink-800 cursor-pointer text-xs text-bright"
                            >
                              {i.name}
                            </div>
                          ))}
                          {ingredients.filter((i) => i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) && !fixatives.includes(i.name)).length === 0 && (
                            <div className="p-2 text-xs text-dim">No matching materials found.</div>
                          )}
                        </div>
                      )}
                    </div>
                  </Field>

                  <Field label="Table Rows per Page" help="Number of items to show on the Materials, Formulas, and Accords lists.">
                    <input type="number" step="1" min="5" max="1000" name="tableRowsPerPage" defaultValue={valueText(settings.tableRowsPerPage)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>

                  <Field label="Bench Dashboard Rows per Page" help="Number of items to show in the small tables on the main dashboard.">
                    <input type="number" step="1" min="5" max="1000" name="benchRowsPerPage" defaultValue={valueText(settings.benchRowsPerPage)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" />
                  </Field>


                </div>
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={isPending}>
                    {isPending ? "Saving..." : "Save Defaults"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {activeTab === "currency" && (
            <>
              <Panel title="Display Currency">
                <div className="p-4">
                  <div className="rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[12px] text-dim w-64">
                    AED — United Arab Emirates dirham
                  </div>
                  <p className="mt-2 text-[11px] text-mute">
                    Every figure across your dashboard is mathematically converted and stored centrally in AED.
                  </p>
                </div>
              </Panel>
              
              <Panel title="Exchange Rates (AED)">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Currency</Th>
                      <Th align="right">Rate (AED per 1)</Th>
                      <Th align="right">Override</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <Tr key={e.code}>
                        <Td>
                          <span className="font-semibold">{e.code}</span>{" "}
                          <span className="text-mute">{e.label}</span>
                        </Td>
                        <Td align="right" mono>
                          {e.rate.toFixed(4)}
                        </Td>
                        <Td align="right">
                          <form action={handlePinRate} className="flex justify-end items-center">
                            <input type="hidden" name="currency" value={e.code} />
                            <input
                              type="number"
                              step="0.0001"
                              name="rate"
                              defaultValue={e.manual ? e.rate.toFixed(4) : ""}
                              placeholder="Auto"
                              className="num w-24 rounded border border-ink-700 bg-ink-950 px-2 py-1 text-right text-[12px]"
                            />
                            <Button type="submit" variant="default" className="ml-2 !py-1">
                              Pin
                            </Button>
                          </form>
                        </Td>
                        <Td align="right">
                          {e.manual && (
                            <form action={handleClearRate}>
                              <input type="hidden" name="currency" value={e.code} />
                              <Button type="submit" variant="danger" className="!py-1">
                                Clear
                              </Button>
                            </form>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
              </Panel>
            </>
          )}
          {activeTab === "ai" && (
            <Panel title="AI & Integrations">
              <form action={handleSaveDefaults} className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="AI Material Identification Model" help="The AI model used for auto-identifying raw materials and CAS numbers." span={2}>
                    <select name="aiModel" defaultValue={valueText(settings.aiModel)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]">
                      <option value="gemini-3.8-flash">Gemini 3.8 Flash (Default - Fast)</option>
                      <option value="gemini-3.8-pro">Gemini 3.8 Pro (Advanced reasoning)</option>
                      <option value="claude-3.5-sonnet">Claude 3.5 Sonnet</option>
                      <option value="claude-3.5-haiku">Claude 3.5 Haiku</option>
                      <option value="gpt-4o">GPT-4o</option>
                      <option value="gpt-4o-mini">GPT-4o Mini</option>
                    </select>
                  </Field>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Google AI API Key (Gemini)" help="Required if you select a Gemini model.">
                    <input type="password" name="googleApiKey" defaultValue={valueText(settings.googleApiKey)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" placeholder="AIzaSy..." />
                  </Field>

                  <Field label="OpenAI API Key (ChatGPT)" help="Required if you select a GPT model.">
                    <input type="password" name="openaiApiKey" defaultValue={valueText(settings.openaiApiKey)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" placeholder="sk-..." />
                  </Field>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={isPending}>
                    {isPending ? "Saving..." : "Save AI Settings"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {activeTab === "security" && (
            <>
              <Panel title="Security & Privacy">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <span className="text-[13px] font-semibold text-bright block mb-1">Privacy Mode</span>
                    <p className="text-[11px] text-mute max-w-sm">
                      Obfuscate all financial costs, AED values, and prices across the dashboard to protect trade secrets during presentations or screen sharing.
                    </p>
                  </div>
                  <button
                    onClick={togglePrivacy}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-jade/50 ${
                      privacy ? "bg-jade" : "bg-ink-700"
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-ink-950 transition-transform ${
                      privacy ? "translate-x-6" : "translate-x-1"
                    }`} />
                  </button>
                </div>
              </Panel>

              <Panel title="System Status">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <span className="text-[13px] font-semibold text-bright block mb-1">AI Provider</span>
                    <p className="text-[11px] text-mute max-w-sm">
                      Uses OmniRoute when configured; otherwise uses the saved direct provider key.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      {aiGatewayConnected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>}
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${aiGatewayConnected ? 'bg-green-500' : 'bg-red-500'}`}></span>
                    </span>
                    <span className="text-[11px] font-medium text-mute">
                      {aiGatewayConnected ? "Connected" : "Disconnected"}
                    </span>
                  </div>
                </div>
              </Panel>

              <Panel title="About this install">
                <div className="space-y-3 p-4 text-[11px] text-mute">
                  <p>
                    <strong className="text-dim">Storage.</strong> Everything lives in a Neon Postgres database.
                  </p>
                  <p>
                    <strong className="text-dim">AI provider.</strong> Requests use OmniRoute when configured, with direct Google or OpenAI access as fallback.
                  </p>
                  <p>
                    <strong className="text-dim">Version.</strong> v0.1.0 (Developer Mode)
                  </p>
                </div>
              </Panel>
            </>
          )}

        </div>
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded bg-jade px-4 py-2 text-[12px] font-semibold text-ink-950 shadow-lg animate-in fade-in slide-in-from-bottom-4">
          {toast}
        </div>
      )}
    </div>
  );
}