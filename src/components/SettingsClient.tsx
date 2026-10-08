"use client";

import { useState, useTransition } from "react";
import { Button, Panel, SearchInput, TableWrap, Td, Th, Tr } from "@/components/ui";
import { Tooltip } from "@/components/Tooltip";
import { MATERIAL_VIEWS } from "@/lib/format";
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";
import { changePassword, signOut } from "@/app/login/actions";

function Field({
  label,
  help,
  children,
  span = 1,
}: {
  label: string;
  help?: string;
  children: React.ReactNode;
  span?: 1 | 2;
}) {
  const cls = span === 2 ? "col-span-1 md:col-span-2" : "col-span-1";
  return (
    <div className={`flex flex-col gap-1.5 ${cls}`}>
      <div className="flex items-center gap-1.5 mb-0.5">
        <label className="text-[11px] font-medium text-mute tracking-wide">{label}</label>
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

const BENCH_ROW_CHOICES = [5, 10, 15, 20, 25, 50, 100];

type SettingsRecord = Record<string, string | number | boolean | null | undefined>;
type RateEntry = { code: string; label: string; rate: number; manual?: boolean };

export function SettingsClient({
  settings,
  entries,
  aiGatewayConnected,
  hasGoogleKey = false,
  hasOpenaiKey = false,
  account,
  ingredients = [],
}: {
  /** The signed-in account, for the Account panel. */
  account?: { email: string; name: string };
  settings: SettingsRecord;
  entries: RateEntry[];
  aiGatewayConnected: boolean;
  /** Whether a key is saved. The key itself is never sent to the browser. */
  hasGoogleKey?: boolean;
  hasOpenaiKey?: boolean;
  ingredients?: Array<{ id: string; name: string }>;
}) {
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("bench");
  const [privacy, setPrivacy] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("privacy_mode") === "true";
  });
  const [fixatives, setFixatives] = useState<string[]>(() => {
    const raw =
      typeof settings.customFixatives === "string"
        ? settings.customFixatives
        : "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505";
    return raw.split(",").map((s: string) => s.trim()).filter(Boolean);
  });
  const [fixativeSearch, setFixativeSearch] = useState("");

  const valueText = (value: SettingsRecord[string], fallback = "") =>
    value == null ? fallback : String(value);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = (formData: FormData) => {
    startTransition(async () => {
      await saveSettings(formData);
      showToast("Settings saved successfully");
    });
  };

  const handleChangePassword = (formData: FormData) => {
    startTransition(async () => {
      const result = await changePassword(formData);
      showToast(result.message);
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
    { id: "bench", label: "Atelier & Bench", badge: "Core" },
    { id: "safety", label: "Safety & IFRA", badge: "Standards" },
    { id: "materials", label: "Materials & Inventory" },
    { id: "costing", label: "Costing & Currencies" },
    { id: "intelligence", label: "AI & System" },
    { id: "profile", label: "Profile & Identity" },
  ];

  return (
    <div className="max-w-5xl mx-auto pb-16">
      {/* Editorial Atelier Header */}
      <header className="mb-8 border-b border-ink-800 pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h1 className="text-xl font-medium tracking-tight text-bright">
              Atelier Configuration
            </h1>
            <p className="mt-1 text-xs text-mute max-w-xl leading-relaxed">
              Precision compounding standards, safety thresholds, inventory intelligence, and atelier identity.
            </p>
          </div>
          {settings.houseName && (
            <div className="rounded border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-right">
              <span className="block text-[10px] text-mute uppercase tracking-widest font-mono">House</span>
              <span className="text-xs font-medium text-dim">{String(settings.houseName)}</span>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-col md:flex-row gap-8 items-start">
        {/* Navigation Sidebar */}
        <nav className="w-full md:w-52 shrink-0 flex flex-row md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-between text-left px-3.5 py-2.5 rounded text-[12px] transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-ink-800 text-bright font-medium border-l-2 border-jade shadow-sm"
                    : "text-dim hover:text-bright hover:bg-ink-900/80"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`ml-2 text-[10px] px-1.5 py-0.5 rounded font-mono ${
                      isActive ? "bg-ink-700 text-bright" : "bg-ink-900 text-mute"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Workspace Panes */}
        <div className="flex-1 min-w-0 flex flex-col gap-6 w-full">
          
          {/* TAB 1: ATELIER & BENCH */}
          {activeTab === "bench" && (
            <div className="flex flex-col gap-6">
              <Panel title="Compounding & Laboratory Precision">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Maison / House Name" help="Identifies your atelier on formula sheets, certificates, and batch records.">
                      <input
                        type="text"
                        name="houseName"
                        defaultValue={valueText(settings.houseName, "Maison Rivera Perfumery")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                        placeholder="Maison Rivera Perfumery"
                      />
                    </Field>

                    <Field label="Balance Precision" help="Number of decimal places shown on the formula compounding scale screen.">
                      <select
                        name="balancePrecision"
                        defaultValue={valueText(settings.balancePrecision, "0.001")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="0.001">0.001 g — Analytical Balance (3 decimal places)</option>
                        <option value="0.01">0.01 g — Precision Bench Scale (2 decimal places)</option>
                        <option value="0.1">0.1 g — Bulk Production Scale (1 decimal place)</option>
                      </select>
                    </Field>

                    <Field label="Default Trial Batch Size (g)" help="Default target concentrate weight for new formulas and accords in trial phase.">
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        name="defaultTrialBatchSize"
                        defaultValue={valueText(settings.defaultTrialBatchSize, "20")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Primary Carrier Solvent" help="Default dilution medium used when calculating alcohol bases and raw material predilutions.">
                      <select
                        name="defaultCarrierSolvent"
                        defaultValue={valueText(settings.defaultCarrierSolvent, "Ethanol 96° (SDA 40-B)")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="Ethanol 96° (SDA 40-B)">Ethanol 96° (SDA 40-B / Denatured)</option>
                        <option value="DPG (Dipropylene Glycol)">DPG (Dipropylene Glycol)</option>
                        <option value="IPM (Isopropyl Myristate)">IPM (Isopropyl Myristate)</option>
                        <option value="Triethyl Citrate (TEC)">Triethyl Citrate (TEC)</option>
                        <option value="Fractionated Coconut Oil (MCT)">Fractionated Coconut Oil (MCT)</option>
                      </select>
                    </Field>

                    <Field label="Ethanol Price / gram (AED)" help="Cost per gram of carrier alcohol for finished bottle compounding.">
                      <input
                        type="number"
                        step="0.0001"
                        min="0"
                        name="alcoholPricePerG"
                        defaultValue={valueText(settings.alcoholPricePerG, "0.012")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Compounding Defaults"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Maturation & Aging Timelines">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Concentrate Maturation (Days)" help="Resting period for pure raw essential oils and aromachemicals before alcohol addition.">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        name="maturationDays"
                        defaultValue={valueText(settings.maturationDays, "14")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Alcohol Maceration (Days)" help="Post-dilution resting period before chill filtration and final bottling.">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        name="macerationDays"
                        defaultValue={valueText(settings.macerationDays, "28")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Maturation Schedules"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Lot & Batch Identification">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Lot Prefix" help="Prefix prepended to automatically generated compounding batch records.">
                      <input
                        type="text"
                        name="lotPrefix"
                        defaultValue={valueText(settings.lotPrefix, "LOT-")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none font-mono"
                        placeholder="LOT-"
                      />
                    </Field>

                    <Field label="Next Lot Sequence Number" help="The sequential integer incremented with every compounded batch.">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="lotNextNumber"
                        defaultValue={valueText(settings.lotNextNumber, "1000")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num font-mono"
                      />
                    </Field>
                  </div>

                  <div className="rounded border border-ink-800 bg-ink-950/60 p-3 flex items-center justify-between text-xs">
                    <span className="text-mute">Next batch code preview:</span>
                    <span className="font-mono text-bright font-semibold">
                      {valueText(settings.lotPrefix, "LOT-")}
                      {valueText(settings.lotNextNumber, "1000")}
                    </span>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Lot Configuration"}
                    </Button>
                  </div>
                </form>
              </Panel>
            </div>
          )}

          {/* TAB 2: SAFETY & IFRA */}
          {activeTab === "safety" && (
            <div className="flex flex-col gap-6">
              <Panel title="IFRA Standards & Regulatory Limits">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Active IFRA Amendment" help="The International Fragrance Association guideline version used to calculate safety ceilings.">
                      <select
                        name="ifraAmendment"
                        defaultValue={valueText(settings.ifraAmendment, "51")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="51">51st Amendment (Current Standard)</option>
                        <option value="50">50th Amendment (Legacy Reference)</option>
                        <option value="49">49th Amendment</option>
                      </select>
                    </Field>

                    <Field label="Default IFRA Application Category" help="Target cosmetic application class evaluated by default in formulas.">
                      <select
                        name="ifraDefaultCategory"
                        defaultValue={valueText(settings.ifraDefaultCategory, "Category 4 (Fine Fragrance Hydroalcoholic)")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="Category 4 (Fine Fragrance Hydroalcoholic)">Category 4: Hydroalcoholic Fine Fragrances (Skin)</option>
                        <option value="Category 2 (Deodorant / Antiperspirant)">Category 2: Deodorants & Body Sprays</option>
                        <option value="Category 5A (Body Lotion / Cream)">Category 5A: Body Lotions & Creams</option>
                        <option value="Category 9 (Soaps / Rinse-off)">Category 9: Soaps & Rinse-off Wash</option>
                        <option value="Category 10A (Household / Laundry)">Category 10A: Household Care & Laundry</option>
                        <option value="Category 12 (Air Care / Diffusers)">Category 12: Candles & Reed Diffusers</option>
                      </select>
                    </Field>

                    <Field label="Allergen Disclosure Threshold (%)" help="Concentration above which EU/IFRA allergens must be flagged on the formula report.">
                      <input
                        type="number"
                        step="0.0001"
                        min="0"
                        name="allergenThreshold"
                        defaultValue={valueText(settings.allergenThreshold, "0.001")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Safety Standards"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Fixatives & Modifiers Quick-Add Library">
                <form action={handleSave} className="flex flex-col gap-4 p-4">
                  <Field
                    label="Active Quick-Add Materials"
                    help="Frequently used heavy molecules (e.g. Ambroxan, Iso E Super) available as 1-click additions on formula and inspired oils screens."
                  >
                    <input type="hidden" name="customFixatives" value={fixatives.join(", ")} />

                    <div className="flex flex-wrap gap-2 mb-2">
                      {fixatives.map((f: string) => (
                        <div
                          key={f}
                          className="flex items-center gap-1.5 bg-ink-850 border border-ink-700 rounded px-2.5 py-1 text-xs text-bright transition-colors hover:border-ink-600"
                        >
                          <span>{f}</span>
                          <button
                            type="button"
                            onClick={() => setFixatives(fixatives.filter((x: string) => x !== f))}
                            className="text-mute hover:text-danger ml-1 transition-colors leading-none"
                            aria-label={`Remove ${f}`}
                          >
                            &times;
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="relative">
                      <SearchInput
                        value={fixativeSearch}
                        onChange={(e) => setFixativeSearch(e.target.value)}
                        onClear={() => setFixativeSearch("")}
                        placeholder="Search your raw materials inventory to add..."
                      />
                      {fixativeSearch && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
                          {ingredients
                            .filter(
                              (i) =>
                                i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) &&
                                !fixatives.includes(i.name)
                            )
                            .slice(0, 8)
                            .map((i) => (
                              <div
                                key={i.id}
                                onClick={() => {
                                  setFixatives([...fixatives, i.name]);
                                  setFixativeSearch("");
                                }}
                                className="p-2 hover:bg-ink-800 cursor-pointer text-xs text-bright transition-colors"
                              >
                                {i.name}
                              </div>
                            ))}
                          {ingredients.filter(
                            (i) =>
                              i.name.toLowerCase().includes(fixativeSearch.toLowerCase()) &&
                              !fixatives.includes(i.name)
                          ).length === 0 && (
                            <div className="p-2.5 text-xs text-dim">No matching materials found.</div>
                          )}
                        </div>
                      )}
                    </div>
                  </Field>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Fixatives List"}
                    </Button>
                  </div>
                </form>
              </Panel>
            </div>
          )}

          {/* TAB 3: MATERIALS & INVENTORY */}
          {activeTab === "materials" && (
            <div className="flex flex-col gap-6">
              <Panel title="Raw Material Stability & Re-Evaluation Alerts">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field
                      label="Oxidation / Re-Test Alert (Days)"
                      help="Flag delicate raw materials (cold-pressed citrus oils, aldehydes, pinene terpenes) for olfactory blotter check before use."
                    >
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="retestAlertIntervalDays"
                        defaultValue={valueText(settings.retestAlertIntervalDays, "180")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field
                      label="Low Stock Warning Threshold (g)"
                      help="Highlight raw materials whose bench inventory balance falls below this weight."
                    >
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="lowStockThresholdGrams"
                        defaultValue={valueText(settings.lowStockThresholdGrams, "15")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Inventory Thresholds"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Catalog Density & Bench Display">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Table Rows per Page" help="Number of items displayed per page in Materials, Formulas, Accords, and Shopping registries.">
                      <select
                        name="tableRowsPerPage"
                        defaultValue={String(settings.tableRowsPerPage ?? 25)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="10">10 rows per page (Compact)</option>
                        <option value="15">15 rows per page</option>
                        <option value="20">20 rows per page</option>
                        <option value="25">25 rows per page (Standard Default)</option>
                        <option value="50">50 rows per page (Comfortable)</option>
                        <option value="100">100 rows per page (Extended)</option>
                        <option value="250">250 rows per page (Broad)</option>
                        <option value="500">500 rows per page (Maximum / Unpaged)</option>
                        {![10, 15, 20, 25, 50, 100, 250, 500].includes(Number(settings.tableRowsPerPage)) && (
                          <option value={String(settings.tableRowsPerPage)}>
                            {settings.tableRowsPerPage} rows per page (Custom)
                          </option>
                        )}
                      </select>
                    </Field>

                    <Field label="Bench Materials Rows" help="How many materials the dashboard Materials table lists before the show-all link.">
                      <select
                        name="benchMaterialRows"
                        defaultValue={String(settings.benchMaterialRows ?? 25)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        {BENCH_ROW_CHOICES.map((n) => (
                          <option key={n} value={n}>
                            {n} rows{n === 25 ? " (default)" : ""}
                          </option>
                        ))}
                        {!BENCH_ROW_CHOICES.includes(Number(settings.benchMaterialRows ?? 25)) && (
                          <option value={String(settings.benchMaterialRows)}>{settings.benchMaterialRows} rows (custom)</option>
                        )}
                      </select>
                    </Field>

                    <Field label="Bench Compositions Rows" help="How many formulas and accords the dashboard Compositions table lists before the show-all link.">
                      <select
                        name="benchCompositionRows"
                        defaultValue={String(settings.benchCompositionRows ?? 25)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        {BENCH_ROW_CHOICES.map((n) => (
                          <option key={n} value={n}>
                            {n} rows{n === 25 ? " (default)" : ""}
                          </option>
                        ))}
                        {!BENCH_ROW_CHOICES.includes(Number(settings.benchCompositionRows ?? 25)) && (
                          <option value={String(settings.benchCompositionRows)}>{settings.benchCompositionRows} rows (custom)</option>
                        )}
                      </select>
                    </Field>

                    <Field label="Material Lists Open On" help="The stock view the dashboard Materials table and the Materials page start with. You can still switch view on either list.">
                      <select
                        name="materialsDefaultView"
                        defaultValue={valueText(settings.materialsDefaultView, "all")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        {MATERIAL_VIEWS.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Scale & Bench Display Mode" help="Standard density vs enlarged numeric display optimized for reading near a balance.">
                      <select
                        name="benchDisplayMode"
                        defaultValue={valueText(settings.benchDisplayMode, "standard")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="standard">Standard Atelier (Compact & Structured)</option>
                        <option value="high-contrast">High-Contrast Balance (Enlarged Target Weights)</option>
                      </select>
                    </Field>

                    <Field label="Odor Family Palette" help="Color scheme used across fragrance pyramid charts and olfactory radar graphs.">
                      <select
                        name="odorPaletteScheme"
                        defaultValue={valueText(settings.odorPaletteScheme, "classic")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="classic">Grasse Classical (Warm Citrus, Floral Rose, Deep Amber)</option>
                        <option value="botanical">Modern Botanical (Earthy Greens, Woods, White Musks)</option>
                        <option value="slate">Monochrome Slate (Technical Laboratory)</option>
                      </select>
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Display Preferences"}
                    </Button>
                  </div>
                </form>
              </Panel>
            </div>
          )}

          {/* TAB 4: COSTING & CURRENCIES */}
          {activeTab === "costing" && (
            <div className="flex flex-col gap-6">
              <Panel title="Compounding & Packaging Costing Defaults">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Default Target Volume (ml)" help="Standard finished bottle size for dilution and cost estimation.">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="defaultTargetVolume"
                        defaultValue={valueText(settings.defaultTargetVolume, "100")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Default Concentrate (%)" help="Fragrance concentrate percentage (e.g. 20% for Extrait/EdP).">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        name="defaultConcentratePercent"
                        defaultValue={valueText(settings.defaultConcentratePercent, "20")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Empty Bottle Cost (AED)" help="Default flacon cost including pump and collar.">
                      <input
                        type="number"
                        step="0.01"
                        name="defaultBottleCost"
                        defaultValue={valueText(settings.defaultBottleCost, "5")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Box & Packaging Cost (AED)" help="Default secondary packaging box, insert, and cellophane.">
                      <input
                        type="number"
                        step="0.01"
                        name="defaultBoxCost"
                        defaultValue={valueText(settings.defaultBoxCost, "2")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Labor & Assembly Cost (AED)" help="Labor cost per unit for compounding, crimping, and packaging.">
                      <input
                        type="number"
                        step="0.01"
                        name="defaultLaborCost"
                        defaultValue={valueText(settings.defaultLaborCost, "1")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Overhead Percentage (%)" help="Overhead allocation (utilities, lab depreciation, facility).">
                      <input
                        type="number"
                        step="0.1"
                        name="defaultOverheadPercent"
                        defaultValue={valueText(settings.defaultOverheadPercent, "5")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Target Gross Margin (%)" help="Target profit margin as a percentage of retail sell price.">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="99"
                        name="defaultTargetMargin"
                        defaultValue={valueText(settings.defaultTargetMargin, "50")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save Costing Defaults"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Valuation Currency">
                <div className="p-4 flex flex-col gap-2">
                  <div className="rounded border border-ink-700 bg-ink-950 px-3.5 py-2.5 text-xs text-bright w-full max-w-sm font-medium">
                    AED — United Arab Emirates Dirham
                  </div>
                  <p className="text-[11px] text-mute leading-relaxed">
                    All ingredient inventory prices, compounding batches, and bottle costs are converted and stored in AED.
                  </p>
                </div>
              </Panel>

              <Panel title="Currency Exchange Rates (AED per 1 Unit)">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Currency</Th>
                      <Th align="right">Rate (AED)</Th>
                      <Th align="right">Manual Override</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <Tr key={e.code}>
                        <Td>
                          <span className="font-semibold text-bright">{e.code}</span>{" "}
                          <span className="text-mute">{e.label}</span>
                        </Td>
                        <Td align="right" mono>
                          {e.rate.toFixed(4)}
                        </Td>
                        <Td align="right">
                          <form action={handlePinRate} className="flex justify-end items-center gap-2">
                            <input type="hidden" name="currency" value={e.code} />
                            <input
                              type="number"
                              step="0.0001"
                              name="rate"
                              defaultValue={e.manual ? e.rate.toFixed(4) : ""}
                              placeholder="Auto"
                              className="num w-24 rounded border border-ink-700 bg-ink-950 px-2 py-1 text-right text-[12px] text-bright focus:border-jade outline-none"
                            />
                            <Button type="submit" variant="default" className="!py-1">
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
            </div>
          )}

          {/* TAB 5: AI & SYSTEM */}
          {activeTab === "intelligence" && (
            <div className="flex flex-col gap-6">
              <Panel title="Olfactory AI Intelligence">
                <form action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field
                      label="Aromachemical Identification Model"
                      help="Model used for auto-identifying raw materials, CAS numbers, odor profiles, and IFRA categories."
                      span={2}
                    >
                      <select
                        name="aiModel"
                        defaultValue={valueText(settings.aiModel, "gemini-3.8-flash")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      >
                        <option value="gemini-3.8-flash">Gemini 3.8 Flash (Default — High Speed & High Accuracy)</option>
                        <option value="gemini-3.8-pro">Gemini 3.8 Pro (Advanced Chemistry & Multimodal Reasoning)</option>
                        <option value="claude-3.5-sonnet">Claude 3.5 Sonnet</option>
                        <option value="claude-3.5-haiku">Claude 3.5 Haiku</option>
                        <option value="gpt-4o">GPT-4o</option>
                        <option value="gpt-4o-mini">GPT-4o Mini</option>
                      </select>
                    </Field>

                    <Field label="Google AI API Key (Gemini)" help="Required for Gemini models if OmniRoute is not configured.">
                      <input
                        type="password"
                        name="googleApiKey"
                        defaultValue=""
                        autoComplete="off"
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none font-mono"
                        placeholder={hasGoogleKey ? "Saved — leave blank to keep" : "AIzaSy..."}
                      />
                      {hasGoogleKey && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-mute">
                          <input type="checkbox" name="clearGoogleApiKey" value="1" />
                          Remove the saved key
                        </label>
                      )}
                    </Field>

                    <Field label="OpenAI API Key (ChatGPT)" help="Required for GPT models if OmniRoute is not configured.">
                      <input
                        type="password"
                        name="openaiApiKey"
                        defaultValue=""
                        autoComplete="off"
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none font-mono"
                        placeholder={hasOpenaiKey ? "Saved — leave blank to keep" : "sk-..."}
                      />
                      {hasOpenaiKey && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-mute">
                          <input type="checkbox" name="clearOpenaiApiKey" value="1" />
                          Remove the saved key
                        </label>
                      )}
                    </Field>
                  </div>

                  <div className="border-t border-ink-800 pt-4 flex justify-end">
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Save AI Configuration"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="Security & Confidentiality">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <span className="text-[13px] font-semibold text-bright block mb-1">Privacy Mode</span>
                    <p className="text-[11px] text-mute max-w-md leading-relaxed">
                      Mask all confidential ingredient pricing, formula costs, and financial margins across the dashboard during client consultations or screen shares.
                    </p>
                  </div>
                  <button
                    onClick={togglePrivacy}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-jade/50 ${
                      privacy ? "bg-jade" : "bg-ink-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-ink-950 transition-transform ${
                        privacy ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </Panel>

              <Panel title="Account">
                <div className="flex items-center justify-between gap-4 border-b border-ink-800 p-4">
                  <div>
                    <span className="text-[13px] font-semibold text-bright block mb-1">
                      {account?.name || account?.email || "Signed in"}
                    </span>
                    <p className="text-[11px] text-mute max-w-md leading-relaxed">
                      {account?.name ? `${account.email}. ` : ""}Signing out affects this device only.
                    </p>
                  </div>
                  <form action={signOut}>
                    <Button type="submit">Sign out</Button>
                  </form>
                </div>
                <form action={handleChangePassword} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="Current password">
                      <input type="password" name="currentPassword" required autoComplete="current-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none" />
                    </Field>
                    <Field label="New password" help="At least 12 characters.">
                      <input type="password" name="newPassword" required minLength={12} maxLength={128} autoComplete="new-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none" />
                    </Field>
                    <Field label="Repeat new password">
                      <input type="password" name="confirmPassword" required autoComplete="new-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none" />
                    </Field>
                  </div>
                  <div className="border-t border-ink-800 pt-4 flex items-center justify-between gap-4">
                    <p className="text-[11px] text-mute leading-relaxed">
                      Changing the password signs every other device out.
                    </p>
                    <Button type="submit" variant="primary" disabled={isPending}>
                      {isPending ? "Saving..." : "Change password"}
                    </Button>
                  </div>
                </form>
              </Panel>

              <Panel title="System Status & Infrastructure">
                <div className="space-y-3 p-4 text-[12px]">
                  <div className="flex items-center justify-between pb-3 border-b border-ink-800">
                    <span className="text-dim">AI Gateway Connectivity</span>
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        {aiGatewayConnected && (
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        )}
                        <span
                          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                            aiGatewayConnected ? "bg-green-500" : "bg-red-500"
                          }`}
                        ></span>
                      </span>
                      <span className="text-[11px] font-medium text-mute">
                        {aiGatewayConnected ? "Online" : "Disconnected"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-3 border-b border-ink-800">
                    <span className="text-dim">Database Engine</span>
                    <span className="text-mute font-mono text-[11px]">Neon Serverless PostgreSQL</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-dim">Atelier Release</span>
                    <span className="text-mute font-mono text-[11px]">v0.2.0 (Atelier Edition)</span>
                  </div>
                </div>
              </Panel>
            </div>
          )}

          {/* TAB 6: PROFILE & IDENTITY */}
          {activeTab === "profile" && (
            <Panel title="Perfumer Profile & Identity">
              <form action={handleSave} className="flex flex-col gap-5 p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Full Name">
                    <input
                      type="text"
                      name="profileName"
                      defaultValue={valueText(settings.profileName)}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      placeholder="Master Perfumer"
                    />
                  </Field>

                  <Field label="Email Address">
                    <input
                      type="email"
                      name="profileEmail"
                      defaultValue={valueText(settings.profileEmail)}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      placeholder="atelier@example.com"
                    />
                  </Field>

                  <Field label="Telephone / Contact">
                    <input
                      type="tel"
                      name="profilePhone"
                      defaultValue={valueText(settings.profilePhone)}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      placeholder="+971 50 000 0000"
                    />
                  </Field>

                  <Field label="Language">
                    <select
                      name="profileLanguage"
                      defaultValue={valueText(settings.profileLanguage, "en")}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                    >
                      <option value="en">English (US/UK)</option>
                      <option value="fr">Français (Grasse / Paris)</option>
                      <option value="ar">العربية (Gulf / Levant)</option>
                    </select>
                  </Field>

                  <Field label="Timezone">
                    <input
                      type="text"
                      name="profileTimezone"
                      defaultValue={valueText(settings.profileTimezone, "Asia/Dubai")}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none font-mono"
                      placeholder="Asia/Dubai"
                    />
                  </Field>

                  <Field label="Avatar URL">
                    <input
                      type="url"
                      name="profileAvatar"
                      defaultValue={valueText(settings.profileAvatar)}
                      className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[12px] text-bright focus:border-jade outline-none"
                      placeholder="https://..."
                    />
                  </Field>
                </div>

                <div className="border-t border-ink-800 pt-4 flex justify-end">
                  <Button type="submit" variant="primary" disabled={isPending}>
                    {isPending ? "Saving..." : "Save Profile"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

        </div>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded bg-jade px-4 py-2.5 text-[12px] font-semibold text-ink-950 shadow-xl animate-in fade-in slide-in-from-bottom-3">
          {toast}
        </div>
      )}
    </div>
  );
}