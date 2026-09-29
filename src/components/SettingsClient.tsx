"use client";
import { useState, useTransition, useEffect } from "react";
import { Button, Panel, TableWrap, Td, Th, Tr } from "@/components/ui";
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";

export function SettingsClient({
  settings,
  entries,
  aiGatewayConnected,
  ingredients = []
}: {
  settings: any;
  entries: any[];
  aiGatewayConnected: boolean;
  ingredients?: any[];
}) {
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [privacy, setPrivacy] = useState(false);
  const [fixatives, setFixatives] = useState<string[]>((settings.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((s: string) => s.trim()).filter(Boolean));
  const [fixativeSearch, setFixativeSearch] = useState("");

  useEffect(() => {
    setPrivacy(localStorage.getItem("privacy_mode") === "true");
  }, []);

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
                    <input type="text" name="profileName" defaultValue={settings.profileName} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="Master Perfumer" />
                  </div>
                  <div>
                    <label>Email</label>
                    <input type="email" name="profileEmail" defaultValue={settings.profileEmail} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="hello@example.com" />
                  </div>
                  <div>
                    <label>Phone</label>
                    <input type="tel" name="profilePhone" defaultValue={settings.profilePhone} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="+1234567890" />
                  </div>
                  <div>
                    <label>Language</label>
                    <select name="profileLanguage" defaultValue={settings.profileLanguage} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1">
                      <option value="en">English</option>
                      <option value="ar">Arabic</option>
                      <option value="fr">French</option>
                    </select>
                  </div>
                  <div>
                    <label>Timezone</label>
                    <input type="text" name="profileTimezone" defaultValue={settings.profileTimezone} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="Asia/Dubai" />
                  </div>
                  <div>
                    <label>Avatar URL</label>
                    <input type="url" name="profileAvatar" defaultValue={settings.profileAvatar} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="https://..." />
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

          {activeTab === "bench" && (
            <Panel title="Bench Defaults">
              <form action={handleSaveDefaults} className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label>Ethanol price / g</label>
                    <input type="number" step="0.01" name="alcoholPricePerG" defaultValue={settings.alcoholPricePerG} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" />
                    <p className="mt-1.5 text-[10px] text-mute">Used for finished product costing.</p>
                  </div>
                  <div>
                    <label>Maceration days</label>
                    <input type="number" step="1" name="macerationDays" defaultValue={settings.macerationDays} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" />
                    <p className="mt-1.5 text-[10px] text-mute">Default resting period for formulas.</p>
                  </div>
                  <div>
                    <label>Lot Prefix</label>
                    <input type="text" name="lotPrefix" defaultValue={settings.lotPrefix} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="LOT-" />
                    <p className="mt-1.5 text-[10px] text-mute">Prefix for auto-generated lot codes.</p>
                  </div>
                  <div>
                    <label>Lot Sequence Start</label>
                    <input type="number" step="1" name="lotNextNumber" defaultValue={settings.lotNextNumber} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" />
                    <p className="mt-1.5 text-[10px] text-mute">The next numerical value to assign.</p>
                  </div>
                  <div>
                    <label>Quick Add Fixatives</label>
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
                      <input 
                        type="text" 
                        value={fixativeSearch}
                        onChange={e => setFixativeSearch(e.target.value)}
                        placeholder="Search your library to add a fixative..." 
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px]" 
                      />
                      {fixativeSearch && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
                          {ingredients.filter((i: any) => i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) && !fixatives.includes(i.name)).slice(0, 10).map((i: any) => (
                            <div 
                              key={i.id} 
                              onClick={() => { setFixatives([...fixatives, i.name]); setFixativeSearch(""); }}
                              className="p-2 hover:bg-ink-800 cursor-pointer text-xs text-bright"
                            >
                              {i.name}
                            </div>
                          ))}
                          {ingredients.filter((i: any) => i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) && !fixatives.includes(i.name)).length === 0 && (
                            <div className="p-2 text-xs text-dim">No matching materials found.</div>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="mt-1.5 text-[10px] text-mute">Pick from your materials library. These will appear as quick-add buttons in the Inspired Oils Costing Dashboard.</p>
                  </div>

                  <div>
                    <label>Table Rows per Page</label>
                    <input type="number" step="1" min="5" max="1000" name="tableRowsPerPage" defaultValue={settings.tableRowsPerPage} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" />
                    <p className="mt-1.5 text-[10px] text-mute">Number of items to show on the Materials, Formulas, and Accords lists.</p>
                  </div>

                  <div>
                    <label>Bench Dashboard Rows per Page</label>
                    <input type="number" step="1" min="5" max="1000" name="benchRowsPerPage" defaultValue={settings.benchRowsPerPage} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" />
                    <p className="mt-1.5 text-[10px] text-mute">Number of items to show in the small tables on the main dashboard.</p>
                  </div>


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
                    {entries.map((e: any) => (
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
                  <div className="col-span-2 md:col-span-1">
                    <label>AI Material Identification Model</label>
                    <select name="aiModel" defaultValue={settings.aiModel} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1">
                      <option value="gemini-3.8-flash">Gemini 3.8 Flash (Default - Fast)</option>
                      <option value="gemini-3.8-pro">Gemini 3.8 Pro (Advanced reasoning)</option>
                      <option value="claude-3.5-sonnet">Claude 3.5 Sonnet</option>
                      <option value="claude-3.5-haiku">Claude 3.5 Haiku</option>
                      <option value="gpt-4o">GPT-4o</option>
                      <option value="gpt-4o-mini">GPT-4o Mini</option>
                    </select>
                    <p className="mt-1.5 text-[10px] text-mute">The AI model used for auto-identifying raw materials and CAS numbers.</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label>Google AI API Key (Gemini)</label>
                    <input type="password" name="googleApiKey" defaultValue={settings.googleApiKey} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="AIzaSy..." />
                    <p className="mt-1.5 text-[10px] text-mute">Required if you select a Gemini model.</p>
                  </div>

                  <div>
                    <label>OpenAI API Key (ChatGPT)</label>
                    <input type="password" name="openaiApiKey" defaultValue={settings.openaiApiKey} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] mt-1" placeholder="sk-..." />
                    <p className="mt-1.5 text-[10px] text-mute">Required if you select a GPT model.</p>
                  </div>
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
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-gold/50 ${
                      privacy ? "bg-gold" : "bg-ink-700"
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
                    <span className="text-[13px] font-semibold text-bright block mb-1">AI Gateway Integration</span>
                    <p className="text-[11px] text-mute max-w-sm">
                      Required for multimodal extraction algorithms and automated note matching.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      {aiGatewayConnected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>}
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${aiGatewayConnected ? 'bg-green-500' : 'bg-red-500'}`}></span>
                    </span>
                    <span className="text-[11px] font-semibold tracking-wide uppercase">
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
                    <strong className="text-dim">AI Gateway.</strong> DeepMind models are accessed via direct SDK connection to Google Gemini.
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
        <div className="fixed bottom-4 right-4 z-50 rounded bg-gold px-4 py-2 text-[12px] font-semibold text-ink-950 shadow-lg animate-in fade-in slide-in-from-bottom-4">
          {toast}
        </div>
      )}
    </div>
  );
}