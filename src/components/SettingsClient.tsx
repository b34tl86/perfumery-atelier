"use client";

import { asToast, pulsed, sliding, stretch, wiping } from "@/lib/motion";
import { AI_MODELS, currentModel } from "@/lib/aiModels";
import { useState, useSyncExternalStore, useTransition } from "react";
import {
  Button,
  DeleteConfirmModal,
  Panel,
  SearchInput,
  TableWrap,
  Td,
  Th,
  Tr,
  PageHeader, MoneyField } from "@/components/ui";
import { Tooltip } from "@/components/Tooltip";
import { SupplierPanel } from "@/components/SupplierPanel";
import { LookupOrderPanel } from "@/components/LookupOrderPanel";
import type { LookupSettings } from "@/lib/lookupSettings";
import { MaterialListsPanel } from "@/components/MaterialListsPanel";
import type { ListKey, ListRow } from "@/lib/materialLists";
import type { SupplierRow } from "@/lib/suppliers";
import { BASE, PLAIN_LOOK, lookText, shownCode, type MoneyLook } from "@/lib/currency";
import { ValuationPanel, type MoneyExample } from "./ValuationPanel";
import { batchCode, CODE_FORMATS, codeFormat, freeCode, type CodeKind } from "@/lib/batchCode";
import { localToday } from "./OrderFields";
import { useCan } from "@/components/bench-prefs";
import { setCount, START_ROWS, GIVEN_PAGES, TABLE_PAGES, useShowCount, useTableRows, type CountedList, type TablePage } from "@/components/show-count";
import { getPrivacyServerSnapshot, getPrivacySnapshot, setPrivacy, subscribePrivacy } from "@/components/privacy-store";
import { BackupPanel } from "@/components/BackupPanel";
import { TwoStepPanel } from "@/components/TwoStepPanel";
import { UsersPanel, type Invitation } from "@/components/UsersPanel";
import type { UserRow } from "@/lib/users";
import { marginFromProfit, profitFromMargin } from "@/lib/inspired-oil-costing";
import { MATERIAL_VIEWS } from "@/lib/format";
import { LABEL_FORMATS, labelFormat } from "@/lib/labels";
import { ACCENT_COOKIE, ACCENTS, SCHEMES, THEME_COOKIE, type Accent, type Scheme } from "@/lib/theme";
import { clearRateOverride, saveSettings, saveManualRate } from "@/app/actions";
import { changePassword, signOut } from "@/app/login/actions";
import { deleteBrandAsset, uploadBrandAsset } from "@/app/actions/labels";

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
            <span className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-ink-800 text-[11px] font-bold text-mute transition-colors hover:bg-ink-700 hover:text-bright">
              ?
            </span>
          </Tooltip>
        )}
      </div>
      {children}
    </div>
  );
}

/** Settings that can be read by everybody who opens them, and changed with Edit. */
function SettingsForm({ action, className, children }: { action: (data: FormData) => void; className: string; children: React.ReactNode }) {
  const canEdit = useCan()("settings", "edit");
  return (
    <form action={action} className={className}>
      <fieldset disabled={!canEdit} className="contents">{children}</fieldset>
    </form>
  );
}

/** Tells handleSave which button was pressed. It is taken out before the settings are sent. */
const PRESSED = "_pressed";

function SaveRow({ pending, saved, className = "", children }: { pending: boolean; /** The words on the button that saved last, while its message shows. */ saved: string | null; className?: string; children: string }) {
  if (!useCan()("settings", "edit")) return null;
  return (
    <div className={`${className} border-t border-ink-800 pt-4 flex justify-end`}>
      <Button type="submit" name={PRESSED} value={children} disabled={pending}>{pending ? "Saving..." : saved === children ? "Saved" : children}</Button>
    </div>
  );
}

type SettingsRecord = Record<string, string | number | boolean | null | undefined>;
export type RateEntry = { code: string; label: string; rate: number; manual?: boolean; source?: string; updatedAt?: Date | null };

export function SettingsClient({
  settings,
  entries,
  aiGatewayConnected = false,
  hasGoogleKey = false,
  hasOpenaiKey = false,
  hasAnthropicKey = false,
  account,
  isOwner = false,
  users = [],
  invites = [],
  ingredients = [],
  suppliers = [],
  lists,
  lookup,
  currency = BASE,
  look = PLAIN_LOOK,
  examples = [],
  scheme = "dark",
  accent = "periwinkle",
  brandAssets = [],
}: {
  /** The currency amounts are shown in, from its cookie. */
  currency?: string;
  /** How an amount is written, from its cookie. */
  look?: MoneyLook;
  /** Real figures to try a currency on. */
  examples?: MoneyExample[];
  /** The colour scheme in use, read from its cookie on the server. */
  scheme?: Scheme;
  /** The signal accent in use, from its own cookie. */
  accent?: Accent;
  /** The signed-in account, for the Account panel. */
  account?: { email: string; name: string; twoStep: boolean; twoStepRequired: boolean };
  /** The superadmin, who alone sees the AI keys and the backups. */
  isOwner?: boolean;
  /** Every account and open invitation, sent to the superadmin only. */
  users?: UserRow[];
  invites?: Invitation[];
  settings: SettingsRecord;
  entries: RateEntry[];
  aiGatewayConnected?: boolean;
  /** Whether a key is saved. The key itself is never sent to the browser. */
  hasGoogleKey?: boolean;
  hasOpenaiKey?: boolean;
  hasAnthropicKey?: boolean;
  /** Every supplier, with how many materials use it. */
  suppliers?: SupplierRow[];
  /** Makers, origins, types and families, with how many materials use each. */
  lists: Record<ListKey, ListRow[]>;
  /** Which sources a material lookup uses, and in what order. */
  lookup: LookupSettings;
  ingredients?: Array<{ id: string; name: string }>;
  /** Uploaded fonts and images, without their contents. */
  brandAssets?: Array<{ id: string; kind: string; name: string; size: number }>;
}) {
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const can = useCan();
  const canView = can("settings", "view");
  const canEdit = can("settings", "edit");
  const canUpload = canEdit || can("labels", "edit");
  const canDeleteAsset = can("settings", "full") || can("labels", "full");
  const [activeTab, setActiveTab] = useState(canView ? "bench" : "account");
  const privacy = useSyncExternalStore(subscribePrivacy, getPrivacySnapshot, getPrivacyServerSnapshot);
  const [fixatives, setFixatives] = useState<string[]>(() => {
    const raw =
      typeof settings.customFixatives === "string"
        ? settings.customFixatives
        : "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505";
    return raw.split(",").map((s: string) => s.trim()).filter(Boolean);
  });
  // Typed as profit on cost, stored as the margin: an untouched field sends back exactly what was saved.
  const [defaultMargin, setDefaultMargin] = useState(Number(settings.defaultTargetMargin ?? 50));
  const [fixativeSearch, setFixativeSearch] = useState("");

  const valueText = (value: SettingsRecord[string], fallback = "") =>
    value == null ? fallback : String(value);

  const showToast = (msg: string) => {
    setPressed(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = (formData: FormData) => {
    const by = String(formData.get(PRESSED) ?? "");
    formData.delete(PRESSED);
    startTransition(async () => {
      await saveSettings(formData);
      showToast("Settings saved successfully");
      setPressed(by);
    });
  };

  const handleUpload = (formData: FormData) => {
    startTransition(async () => {
      const res = await uploadBrandAsset(formData);
      showToast(res.ok ? "Uploaded" : (res.error ?? "Upload failed"));
    });
  };

  const [assetToDelete, setAssetToDelete] = useState<{ id: string; name: string } | null>(null);
  const handleDeleteAsset = (id: string) => {
    setAssetToDelete(null);
    startTransition(async () => {
      const res = await deleteBrandAsset(id);
      showToast(res.ok ? "Deleted" : (res.error ?? "Delete failed"));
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
      showToast((await saveManualRate(formData)) ? "Currency rate pinned" : "Type a rate above 0 first");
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
    showToast(next ? "Privacy mode enabled" : "Privacy mode disabled");
  };

  const tabs = [
    ...(canView
      ? [
          { id: "bench", label: "Atelier & Bench" },
          { id: "safety", label: "Quick-Add Materials" },
          { id: "materials", label: "Materials & Inventory" },
          { id: "costing", label: "Costing & Currencies" },
        ]
      : []),
    ...(isOwner ? [{ id: "intelligence", label: "AI & System" }] : []),
    { id: "account", label: "My account" },
    ...(isOwner ? [{ id: "users", label: "Users" }] : []),
  ];

  return (
    <div className="space-y-[18px] pb-16">
      <PageHeader
        title="Settings"
        meta={canEdit ? "Appearance, accent signal & laboratory bench defaults" : canView ? "You can read these settings, not change them" : "Your account and privacy"}
        actions={
          <nav ref={sliding} aria-label="Settings sections" className="m-seg max-w-full overflow-x-auto">
            {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap ${isActive ? "m-bevel-raised font-medium !text-bright" : ""}`}
              >
                {tab.label}
              </button>
            );
            })}
          </nav>
        }
      />

      <div>
        {/* Workspace Panes */}
        <div ref={wiping} className="min-w-0">
          
          {/* TAB 1: ATELIER & BENCH */}
          {activeTab === "bench" && (
            <div className="m-settings">
              <div>
              <ThemePicker scheme={scheme} accent={accent} />
              <BenchLists onSaved={() => showToast("Settings saved successfully")} />
              <TableRows start={Number(settings.tableRowsPerPage) || START_ROWS} onSaved={() => showToast("Settings saved successfully")} />
              <Panel title="Compounding & Laboratory Precision">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Maison / House Name" help="Shown under the app name in the sidebar.">
                      <input
                        type="text"
                        name="houseName"
                        defaultValue={valueText(settings.houseName, "Maison Rivera Perfumery")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                        placeholder="Maison Rivera Perfumery"
                      />
                    </Field>

                    <Field label="Balance Precision" help="Decimal places shown on the weighing screen. Stock is always kept to the milligram.">
                      <select
                        name="balancePrecision"
                        defaultValue={valueText(settings.balancePrecision, "0.001")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                      >
                        <option value="0.001">0.001 g — Analytical Balance (3 decimal places)</option>
                        <option value="0.01">0.01 g — Precision Bench Scale (2 decimal places)</option>
                        <option value="0.1">0.1 g — Bulk Production Scale (1 decimal place)</option>
                      </select>
                    </Field>

                    <Field label="Default Trial Batch Size (g)" help="The batch size a formula or accord page opens at.">
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        name="defaultTrialBatchSize"
                        defaultValue={valueText(settings.defaultTrialBatchSize, "20")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Primary Carrier Solvent" help="Offered first when you name the solvent of a dilution in the material editor. It is never filled in for you.">
                      <select
                        name="defaultCarrierSolvent"
                        defaultValue={valueText(settings.defaultCarrierSolvent, "Ethanol 96° (SDA 40-B)")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                      >
                        <option value="Ethanol 96° (SDA 40-B)">Ethanol 96° (SDA 40-B / Denatured)</option>
                        <option value="DPG (Dipropylene Glycol)">DPG (Dipropylene Glycol)</option>
                        <option value="IPM (Isopropyl Myristate)">IPM (Isopropyl Myristate)</option>
                        <option value="Triethyl Citrate (TEC)">Triethyl Citrate (TEC)</option>
                        <option value="Fractionated Coconut Oil (MCT)">Fractionated Coconut Oil (MCT)</option>
                      </select>
                    </Field>

                    <Field label={`Ethanol Price / gram (${shownCode()})`} help="Cost per gram of carrier alcohol for finished bottle compounding.">
                      <MoneyField
                        min="0"
                        name="alcoholPricePerG"
                        aria-label={`Ethanol Price / gram in ${shownCode()}`}
                        defaultValue={Number(settings.alcoholPricePerG ?? 0.012)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save Compounding Defaults</SaveRow>
                </SettingsForm>
              </Panel>

              <Panel title="Maturation & Aging Timelines">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Concentrate Maturation (Days)" help="Days the concentrate rests before dilution. Added, with maceration, to a batch date to give its Ready date on Production.">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        name="maturationDays"
                        defaultValue={valueText(settings.maturationDays, "14")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Alcohol Maceration (Days)" help="Post-dilution resting period before chill filtration and final bottling.">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        name="macerationDays"
                        defaultValue={valueText(settings.macerationDays, "28")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save Maturation Schedules</SaveRow>
                </SettingsForm>
              </Panel>

              </div>
              <div>
              <Panel title="Batch Codes">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CodeFormatField kind="production" label="Production" name="productionCode" saved={valueText(settings.productionCode)} />
                    <CodeFormatField kind="oil" label="Inspired oil" name="oilCode" saved={valueText(settings.oilCode)} />
                  </div>
                  <p className="text-[12px] text-dim">DD is the day, MM the month, YY or YYYY the year. #### is the number of that day: 0001, 0002 and so on. Codes you type yourself stay as typed.</p>
                  <SaveRow pending={isPending} saved={toast && pressed}>Save Batch Codes</SaveRow>
                </SettingsForm>
              </Panel>

              <Panel title="Material Lots & Labels">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Lot Prefix" help="Goes before the number a new material gets when you leave its lot number empty.">
                      <input
                        type="text"
                        name="lotPrefix"
                        defaultValue={valueText(settings.lotPrefix, "LOT-")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none font-mono"
                        placeholder="LOT-"
                      />
                    </Field>

                    <Field label="Next Lot Sequence Number" help="The number the next new material gets.">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="lotNextNumber"
                        defaultValue={valueText(settings.lotNextNumber, "1000")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num font-mono"
                      />
                    </Field>

                    <Field label="Label format" help="What batch labels are printed on. A4 sheets suit an office printer; a roll suits a thermal label printer.">
                      <select
                        name="labelFormat"
                        defaultValue={labelFormat(settings.labelFormat)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                      >
                        {LABEL_FORMATS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <div className="rounded border border-ink-800 bg-ink-950/60 p-3 flex items-center justify-between text-xs">
                    <span className="text-mute">Next material lot:</span>
                    <span className="font-mono text-bright font-semibold">
                      {valueText(settings.lotPrefix, "LOT-")}
                      {valueText(settings.lotNextNumber, "1000")}
                    </span>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save Lot Configuration</SaveRow>
                </SettingsForm>
              </Panel>

              <Panel title="Brand">
                <div className="flex flex-col gap-5 p-4">
                  {canUpload && (
                    <form action={handleUpload} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                      <Field label="Font or image" help="TTF, OTF, WOFF, WOFF2 up to 2 MB; PNG, JPG, SVG up to 1 MB.">
                        <input type="file" name="file" required accept=".ttf,.otf,.woff,.woff2,.png,.jpg,.jpeg,.svg" className="w-full text-[11px] text-dim" />
                      </Field>
                      <Field label="Name">
                        <input type="text" name="name" placeholder="Defaults to the file name" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none" />
                      </Field>
                      <Button type="submit" disabled={isPending}>{isPending ? "Uploading..." : "Upload"}</Button>
                    </form>
                  )}

                  {brandAssets.length > 0 && (
                    <ul className="divide-y divide-ink-800 rounded border border-ink-800 text-[11px]">
                      {brandAssets.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
                          <span className="text-bright">{a.name}</span>
                          <span className="text-mute">{a.kind} · {Math.max(1, Math.round(a.size / 1024))} KB</span>
                          {canDeleteAsset && <Button type="button" disabled={isPending} onClick={() => setAssetToDelete({ id: a.id, name: a.name })}>Delete</Button>}
                        </li>
                      ))}
                    </ul>
                  )}

                  <DeleteConfirmModal
                    open={Boolean(assetToDelete)}
                    title={assetToDelete ? `Delete ${assetToDelete.name}?` : undefined}
                    subtitle="It is refused while a template or a print setting still uses it."
                    count={1}
                    itemName="file"
                    loading={isPending}
                    onCancel={() => setAssetToDelete(null)}
                    onConfirm={() => assetToDelete && handleDeleteAsset(assetToDelete.id)}
                  />

                  <SettingsForm action={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Print font" help="Used on table PDFs, built-in labels and formula and accord print sheets.">
                      <select name="printFontId" defaultValue={valueText(settings.printFontId)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none">
                        <option value="">System font</option>
                        {brandAssets.filter((a) => a.kind === "font").map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Print logo" help="Shown at the top of table PDFs and formula and accord print sheets.">
                      <select name="printLogoId" defaultValue={valueText(settings.printLogoId)} className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none">
                        <option value="">No logo</option>
                        {brandAssets.filter((a) => a.kind === "image").map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </Field>
                    <SaveRow pending={isPending} saved={toast && pressed} className="md:col-span-2">Save Brand</SaveRow>
                  </SettingsForm>
                </div>
              </Panel>
              </div>
            </div>
          )}

          {/* TAB 2: SAFETY & IFRA */}
          {activeTab === "safety" && (
            <div className="m-settings">
              <div>
              <Panel title="Fixatives & Modifiers Quick-Add Library">
                <SettingsForm action={handleSave} className="flex flex-col gap-4 p-4">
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
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setFixatives(fixatives.filter((x: string) => x !== f))}
                              className="text-mute hover:text-danger ml-1 transition-colors leading-none"
                              aria-label={`Remove ${f}`}
                            >
                              &times;
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {canEdit && (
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
                    )}
                  </Field>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save Fixatives List</SaveRow>
                </SettingsForm>
              </Panel>
              </div>
            </div>
          )}

          {/* TAB 3: MATERIALS & INVENTORY */}
          {activeTab === "materials" && (
            <div className="m-settings is-stack">
              <div>
              <SupplierPanel rows={suppliers} />
              <MaterialListsPanel lists={lists} />
              </div>
              <div>
              <LookupOrderPanel saved={lookup} />
              <div className="flex min-w-0 flex-col gap-4">
              <Panel title="Stock and retest alerts">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field
                      label="Retest alert (days)"
                      help="Materials whose retest date falls within this many days are listed under Requires retest on the Materials page."
                    >
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="retestAlertIntervalDays"
                        defaultValue={valueText(settings.retestAlertIntervalDays, "180")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field
                      label="Low stock level (g)"
                      help="The reorder level for any material that has none of its own: below this weight it counts as low and appears on Shopping. Set 0 to switch off."
                    >
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="lowStockThresholdGrams"
                        defaultValue={valueText(settings.lowStockThresholdGrams, "15")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save alerts</SaveRow>
                </SettingsForm>
              </Panel>

              <Panel title="Tables">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Materials page opens on" help="The stock view the Materials page starts with. You can still switch view there.">
                      <select
                        name="materialsDefaultView"
                        defaultValue={valueText(settings.materialsDefaultView, "all")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                      >
                        {MATERIAL_VIEWS.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save table settings</SaveRow>
                </SettingsForm>
              </Panel>
              </div>
              </div>
            </div>
          )}

          {/* TAB 4: COSTING & CURRENCIES */}
          {activeTab === "costing" && (
            <div className="m-settings">
              <div>
              <Panel title="Compounding & Packaging Costing Defaults">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Default Target Volume (ml)" help="Standard finished bottle size for dilution and cost estimation.">
                      <input
                        type="number"
                        step="1"
                        min="1"
                        name="defaultTargetVolume"
                        defaultValue={valueText(settings.defaultTargetVolume, "100")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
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
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label={`Empty Bottle Cost (${shownCode()})`} help="Default flacon cost including pump and collar.">
                      <MoneyField
                        min="0"
                        name="defaultBottleCost"
                        aria-label={`Empty Bottle Cost in ${shownCode()}`}
                        defaultValue={Number(settings.defaultBottleCost ?? 5)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label={`Box & Packaging Cost (${shownCode()})`} help="Default secondary packaging box, insert, and cellophane.">
                      <MoneyField
                        min="0"
                        name="defaultBoxCost"
                        aria-label={`Box & Packaging Cost in ${shownCode()}`}
                        defaultValue={Number(settings.defaultBoxCost ?? 2)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label={`Labor & Assembly Cost (${shownCode()})`} help="Labor cost per unit for compounding, crimping, and packaging.">
                      <MoneyField
                        min="0"
                        name="defaultLaborCost"
                        aria-label={`Labor & Assembly Cost in ${shownCode()}`}
                        defaultValue={Number(settings.defaultLaborCost ?? 1)}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Overhead Percentage (%)" help="Overhead allocation (utilities, lab depreciation, facility).">
                      <input
                        type="number"
                        step="0.1"
                        name="defaultOverheadPercent"
                        defaultValue={valueText(settings.defaultOverheadPercent, "5")}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>

                    <Field label="Profit on top of cost (%)" help="100% sells the bottle for twice what it costs.">
                      <input type="hidden" name="defaultTargetMargin" value={defaultMargin} />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        aria-label="Profit on top of cost (%)"
                        defaultValue={profitFromMargin(defaultMargin)}
                        onChange={(e) => setDefaultMargin(marginFromProfit(Number(e.target.value)))}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none num"
                      />
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save Costing Defaults</SaveRow>
                </SettingsForm>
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
                          {canEdit ? (
                            <form action={handlePinRate} className="flex justify-end items-center gap-2">
                              <input type="hidden" name="code" value={e.code} />
                              <input
                                key={e.manual ? e.rate : "auto"}
                                type="number"
                                step="any"
                                min="0"
                                required
                                name="aedPerUnit"
                                aria-label={`AED for 1 ${e.code}`}
                                defaultValue={e.manual ? e.rate.toFixed(4) : ""}
                                placeholder="Auto"
                                className="num w-24 rounded border border-ink-700 bg-ink-950 px-2 py-1 text-right text-[11px] text-bright focus:border-jade outline-none"
                              />
                              <Button type="submit" variant="default" className="!py-1">
                                Pin
                              </Button>
                            </form>
                          ) : (
                            <span className="text-mute">{e.manual ? "Set by hand" : "Auto"}</span>
                          )}
                        </Td>
                        <Td align="right">
                          {e.manual && canEdit && (
                            <form action={handleClearRate}>
                              <input type="hidden" name="code" value={e.code} />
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
              <div>
              <ValuationPanel key={`${currency}.${lookText(look)}`} currency={currency} look={look} entries={entries} examples={examples} />
              </div>
            </div>
          )}

          {/* TAB 5: AI & SYSTEM */}
          {isOwner && activeTab === "intelligence" && (
            <div className="m-settings">
              <div>
              <Panel title="Olfactory AI Intelligence">
                <SettingsForm action={handleSave} className="flex flex-col gap-5 p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field
                      label="Aromachemical Identification Model"
                      help="Model used for auto-identifying raw materials, CAS numbers, odor profiles, and IFRA categories."
                      span={2}
                    >
                      <select
                        name="aiModel"
                        defaultValue={currentModel(valueText(settings.aiModel, "gemini-3.8-flash"))}
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none"
                      >
                        {AI_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.note ? `${m.label} (${m.note})` : m.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Google AI API Key (Gemini)" help="Required for Gemini models if OmniRoute is not configured.">
                      <input
                        type="password"
                        name="googleApiKey"
                        defaultValue=""
                        autoComplete="off"
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none font-mono"
                        placeholder={hasGoogleKey ? "Saved — leave blank to keep" : "AIzaSy..."}
                      />
                      {hasGoogleKey && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-mute">
                          <input type="checkbox" name="clearGoogleApiKey" value="1" className="w-auto" />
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
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none font-mono"
                        placeholder={hasOpenaiKey ? "Saved — leave blank to keep" : "sk-..."}
                      />
                      {hasOpenaiKey && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-mute">
                          <input type="checkbox" name="clearOpenaiApiKey" value="1" className="w-auto" />
                          Remove the saved key
                        </label>
                      )}
                    </Field>

                    <Field label="Anthropic API Key (Claude)" help="Needed for Claude models. Create one at console.anthropic.com. It is billed separately from a Claude subscription, and web search must be allowed in its settings.">
                      <input
                        type="password"
                        name="anthropicApiKey"
                        defaultValue=""
                        autoComplete="off"
                        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none font-mono"
                        placeholder={hasAnthropicKey ? "Saved — leave blank to keep" : "sk-ant-..."}
                      />
                      {hasAnthropicKey && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-mute">
                          <input type="checkbox" name="clearAnthropicApiKey" value="1" className="w-auto" />
                          Remove the saved key
                        </label>
                      )}
                    </Field>
                  </div>

                  <SaveRow pending={isPending} saved={toast && pressed}>Save AI Configuration</SaveRow>
                </SettingsForm>
              </Panel>

              <BackupPanel />

              <Panel title="System Status & Infrastructure">
                <dl className="grid gap-x-6 gap-y-3 p-4 text-[11px] sm:grid-cols-3">
                  {[
                    [
                      "AI Gateway Connectivity",
                      <span key="ai" className="flex items-center gap-2 font-medium">
                        <span aria-hidden className={`h-2 w-2 rounded-full ${aiGatewayConnected ? "bg-ok" : "bg-danger"}`} />
                        {aiGatewayConnected ? "Online" : "Disconnected"}
                      </span>,
                    ],
                    ["Database Engine", "Neon Serverless PostgreSQL"],
                    ["Atelier Release", "v0.2.0 (Atelier Edition)"],
                  ].map(([name, value]) => (
                    <div key={String(name)} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:block">
                      <dt className="text-mute sm:mb-1">{name}</dt>
                      <dd className="text-[12px] text-bright">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
              </div>
            </div>
          )}

          {/* TAB 6: MY ACCOUNT, open to everybody. The rest of Settings needs its permission. */}
          {activeTab === "account" && (
            <div className="m-settings">
              <div>
              <Panel title="Security & Confidentiality">
                <div className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <span className="text-[12px] font-semibold text-bright block mb-1">Privacy Mode</span>
                    <p className="text-[11px] text-mute max-w-md leading-relaxed">
                      Mask all confidential ingredient pricing, formula costs, and financial margins across the dashboard during client consultations or screen shares.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={privacy}
                    aria-label="Privacy Mode"
                    onClick={(e) => { togglePrivacy(); stretch(e.currentTarget.firstElementChild); }}
                    className={`tap relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-(--m-dur) ${
                      privacy ? "bg-jade" : "bg-ink-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-ink-950 transition-transform duration-(--m-dur) ease-(--m-ease-move) ${
                        privacy ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </Panel>

              <Panel title="Account">
                <div className="flex items-center justify-between gap-4 border-b border-ink-800 p-4">
                  <div>
                    <span className="text-[12px] font-semibold text-bright block mb-1">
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
                      <input type="password" name="currentPassword" required autoComplete="current-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none" />
                    </Field>
                    <Field label="New password" help="At least 12 characters.">
                      <input type="password" name="newPassword" required minLength={12} maxLength={128} autoComplete="new-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none" />
                    </Field>
                    <Field label="Repeat new password">
                      <input type="password" name="confirmPassword" required autoComplete="new-password" className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none" />
                    </Field>
                  </div>
                  <div className="border-t border-ink-800 pt-4 flex items-center justify-between gap-4">
                    <p className="text-[11px] text-mute leading-relaxed">
                      Changing the password signs every other device out.
                    </p>
                    <Button type="submit" disabled={isPending}>
                      {isPending ? "Saving..." : "Change password"}
                    </Button>
                  </div>
                </form>
              </Panel>

              {/* Local development signs in without an account: required, yet not on. */}
              {account && (account.twoStep || !account.twoStepRequired) && <TwoStepPanel on={account.twoStep} required={account.twoStepRequired} />}
              </div>
            </div>
          )}

          {/* TAB 7: USERS */}
          {isOwner && activeTab === "users" && <UsersPanel users={users} invites={invites} />}
        </div>
      </div>

      {toast && (
        <div ref={asToast} className="fixed bottom-5 right-5 z-50 rounded bg-jade px-4 py-2.5 text-[11px] font-semibold text-ink-950 shadow-xl">
          <span ref={/^(Settings saved|Uploaded|Currency rate pinned)/.test(toast) ? pulsed : undefined} className="inline-block">{toast}</span>
        </div>
      )}
    </div>
  );
}
export const keep = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

/** Boxes for how many items lists show, any number. Kept on this device, so it needs no Edit. */
function CountsForm({ title, help, save, lists, onSaved }: { title: string; help: string; save: string; lists: [CountedList, string, number][]; onSaved: () => void }) {
  return (
    <Panel title={title}>
      <form
        className="flex flex-col gap-5 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          for (const [list] of lists) setCount(list, Number(data.get(list)));
          onSaved();
        }}
      >
        <p className="text-[12px] text-dim">{help} Saved on this device only.</p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {lists.map(([list, label, count]) => (
            <Field key={list} label={label}>
              {/* The key redraws the box when the saved number changes. */}
              <input key={count} type="number" name={list} min="1" step="1" required defaultValue={count} aria-label={`${title}: ${label}`} className="num w-full" />
            </Field>
          ))}
        </div>
        <div className="flex justify-end border-t border-ink-800 pt-4"><Button type="submit">{save}</Button></div>
      </form>
    </Panel>
  );
}

function BenchLists({ onSaved }: { onSaved: () => void }) {
  return (
    <CountsForm
      title="Bench lists"
      help="How many items each box on the Bench shows. Type any number. On the Olfactory Shelf, the families past your number are grouped as Others."
      save="Save Bench lists"
      onSaved={onSaved}
      lists={[
        ["formulas", "Formulas", useShowCount("formulas")],
        ["materials", "Materials", useShowCount("materials")],
        ["needs", "Needs you, per page", useShowCount("needs")],
        ["recent", "Jump back in", useShowCount("recent")],
        ["families", "Olfactory Shelf, families", useShowCount("families")],
      ]}
    />
  );
}

/** `start` is the number saved for everybody, used by the five oldest tables until this device chooses. */
function TableRows({ start, onSaved }: { start: number; onSaved: () => void }) {
  const shared = {
    materials: useTableRows("materials", start), shopping: useTableRows("shopping", start), oils: useTableRows("oils", start),
    formulas: useTableRows("formulas", start), accords: useTableRows("accords", start),
  };
  const rows: Record<TablePage, number> = {
    ...shared,
    evaluations: useTableRows("evaluations", START_ROWS), production: useTableRows("production", START_ROWS), orders: useTableRows("orders", START_ROWS), expenses: useTableRows("expenses", START_ROWS),
    feeds: useTableRows("feeds", START_ROWS), deleted: useTableRows("deleted", START_ROWS),
  };
  const can = useCan();
  return (
    <CountsForm
      title="Rows per page"
      help="How many items each menu shows on one page. Type any number. Cards may show a few more, to fill the last row."
      save="Save rows per page"
      onSaved={onSaved}
      lists={(Object.keys(TABLE_PAGES) as TablePage[]).filter((page) => can(GIVEN_PAGES[page] ?? "settings", "view") || !GIVEN_PAGES[page]).map((page) => [`${page}-rows`, TABLE_PAGES[page], rows[page]])}
    />
  );
}

/** Colour scheme and signal accent. A choice applies at once and is kept in a cookie for a year. */
function ThemePicker({ scheme: savedScheme, accent: savedAccent }: { scheme: Scheme; accent: Accent }) {
  const [scheme, setScheme] = useState(savedScheme);
  const [accent, setAccent] = useState(savedAccent);
  const chooseScheme = (id: Scheme) => {
    setScheme(id);
    document.documentElement.dataset.scheme = id;
    keep(THEME_COOKIE, id);
  };
  const chooseAccent = (id: Accent) => {
    setAccent(id);
    document.documentElement.dataset.accent = id;
    keep(ACCENT_COOKIE, id);
  };
  return (
    <Panel title="Theme & accent">
      <div className="flex flex-col gap-[18px] pb-[22px] pt-2">
        <div role="group" aria-labelledby="scheme-label">
          <div id="scheme-label" className="m-cap mb-2 text-[11px]">Surface theme</div>
          <div ref={sliding} className="m-seg is-wide max-w-full overflow-x-auto">
            {SCHEMES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={scheme === s.id}
                onClick={() => chooseScheme(s.id)}
                className={`whitespace-nowrap ${scheme === s.id ? "m-bevel-raised font-medium !text-bright" : ""}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-labelledby="accent-label">
          <div id="accent-label" className="m-cap mb-2 text-[11px]">Signal accent</div>
          <div className="flex flex-wrap gap-2.5">
            {ACCENTS.map((a) => (
              <button key={a.id} type="button" aria-pressed={accent === a.id} onClick={() => chooseAccent(a.id)} className="m-accent-pick">
                <i aria-hidden style={{ background: a.hex, boxShadow: `0 0 10px -1px ${a.hex}` }} />
                {a.label}
                <span className="num text-[11px] font-normal text-mute">{a.hex}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** The form of an automatic code, with the code it gives today. */
function CodeFormatField({ kind, label, name, saved }: { kind: CodeKind; label: string; name: string; saved: string }) {
  const [format, setFormat] = useState(() => codeFormat(kind, saved));
  return (
    <Field label={label}>
      <input
        type="text"
        name={name}
        aria-label={`${label} batch code`}
        maxLength={40}
        value={format}
        onChange={(e) => setFormat(e.target.value)}
        placeholder={CODE_FORMATS[kind]}
        className="w-full bg-ink-950 border border-ink-700 rounded px-3 py-2 text-[11px] text-bright focus:border-jade outline-none font-mono"
      />
      <span className="mt-1.5 block text-[12px] text-dim" suppressHydrationWarning>First one today: <span className="num text-bright" suppressHydrationWarning>{freeCode(batchCode(codeFormat(kind, format), localToday()), [])}</span></span>
    </Field>
  );
}
