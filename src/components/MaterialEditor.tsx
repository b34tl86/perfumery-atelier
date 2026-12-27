"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Ingredient, SupplierOffer } from "@/db/schema";
import type { WhereUsed } from "@/db/queries";
import { enrichMaterial, lookupMaterialInfo, lookupMaterialOnline, type EnrichResult } from "@/app/actions/enrich";
import { CURRENCIES, auditNote, convertToAed, shownCode, toShown } from "@/lib/currency";
import { NOTES, grams, labelize } from "@/lib/format";
import { familyNames, listNames, subFamilyNames, typeNames } from "@/lib/materialLists";
import {
  type DraftField,
  FIELD_SECTION,
  type Issue,
  type MaterialDraft,
  SECTIONS,
  type SectionKey,
  dirtyFields,
  parseNum,
  toDraft,
  trim,
  validate,
} from "@/lib/materialDraft";
import {
  IFRA_STATUSES,
  IFRA_STATUS_HELP,
  type IfraStatus,
  PHYSICAL_FORMS,
  type PhysicalForm,
  allergenForCas,
} from "@/lib/materialSpec";
import { allergenNames, withAllergens } from "@/lib/materialFill";
import type { SuggestedMaterial } from "@/lib/materialLookup";
import { isValidCas } from "@/lib/onlineLookup";
import { infoPage } from "@/lib/shopPrice";
import { addedSuppliers } from "@/lib/suppliers";
import { FindAtShops } from "./FindAtShops";
import { LookupSources } from "./LookupSources";
import { AllergenChecklist, Field, IssueText, NumberInput, ScaleInput, TagInput } from "./MaterialFields";
import { type MaterialPhotoState, PhotoEdit } from "./MaterialPhoto";
import { PyramidPicker } from "./PyramidPicker";
import { ShopPrice } from "./ShopPrice";
import { Tooltip } from "./Tooltip";
import { Icon, type IconName } from "./icons";
import { UsedIn } from "./UsedIn";
import { Button, NumberInput as NumberBox } from "./ui";
import { useAIChoices, useBenchPrefs } from "./bench-prefs";

/* ------------------------------------------------------------------ state */

export type EnrichSource = "find" | "ai" | "online";

/**
 * Everything the editor knows: the draft, what it started as, what is wrong
 * with it and which fields have changed. The modal owns one of these so its
 * footer can report unsaved changes and refuse to close over them.
 */
export function useMaterialEditor(material: Ingredient | null, startSection: SectionKey = "identity") {
  const [initial, setInitial] = useState(() => toDraft(material));
  const [draft, setDraft] = useState(initial);
  const [section, setSection] = useState<SectionKey>(startSection);
  /** Set by a refused save: from then on every problem is shown, touched or not. */
  const [attempted, setAttempted] = useState(false);

  const [suggestion, setSuggestion] = useState<SuggestedMaterial | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [enrichSource, setEnrichSource] = useState<string | null>(null);
  const [enrichFrom, setEnrichFrom] = useState<Pick<EnrichResult, "sources" | "fromMemory">>({});
  /** The boxes the last "Find and fill in" put a value in. Null when it was not used. */
  const [filled, setFilled] = useState<string[] | null>(null);
  /** Counts lookups, so an answer that comes back after the editor moved on is dropped. */
  const lookup = useRef(0);
  /** The draft as it is now, since boxes can be typed in while a lookup runs. */
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);
  /** The AI picked for the next lookup. Blank tries each in turn. */
  const [ai, setAi] = useState("");
  const [sourceUrl, setSourceUrl] = useState(
    () => material?.suppliers?.find((offer) => offer.preferred && offer.url)?.url ?? material?.suppliers?.find((offer) => offer.url)?.url ?? "",
  );

  const set = useCallback(
    <K extends DraftField>(field: K, value: MaterialDraft[K]) => setDraft((d) => ({ ...d, [field]: value })),
    [],
  );
  const patch = useCallback((next: Partial<MaterialDraft>) => setDraft((d) => ({ ...d, ...next })), []);

  const dirty = useMemo(() => new Set(dirtyFields(initial, draft)), [initial, draft]);
  const allIssues = useMemo(() => validate(draft), [draft]);

  /**
   * A new, untouched form should not open covered in complaints. Until a save
   * is attempted, a new material only reports on sections that have been
   * worked in; a saved one reports everything, since it is already on record.
   */
  const issues = useMemo(() => {
    if (material || attempted) return allIssues;
    const touched = new Set([...dirty].map((f) => FIELD_SECTION[f]));
    return allIssues.filter((x) => touched.has(FIELD_SECTION[x.field]));
  }, [allIssues, attempted, dirty, material]);

  const issueFor = useCallback(
    (field: DraftField): Issue | undefined =>
      issues.find((x) => x.field === field && x.level === "error") ?? issues.find((x) => x.field === field),
    [issues],
  );

  /** Start again from the record as it is now, discarding the draft. */
  const reset = useCallback((from: Ingredient | null, at?: SectionKey) => {
    const fresh = toDraft(from);
    setInitial(fresh);
    setDraft(fresh);
    setAttempted(false);
    setSuggestion(null);
    setEnrichError(null);
    setEnrichFrom({});
    setFilled(null);
    setEnriching(false);
    lookup.current++;
    setSourceUrl(fresh.suppliers.find((offer) => offer.preferred && offer.url)?.url ?? fresh.suppliers.find((offer) => offer.url)?.url ?? "");
    if (at) setSection(at);
  }, []);

  /** Carry on from what was just saved. A box typed in while the save ran keeps what was typed. */
  const saved = useCallback((record: Ingredient, sent: MaterialDraft) => {
    const fresh = toDraft(record);
    setInitial(fresh);
    setDraft((now) => Object.fromEntries((Object.keys(fresh) as DraftField[]).map((k) => [k, same(now[k], sent[k]) ? fresh[k] : now[k]])) as unknown as MaterialDraft);
    setAttempted(false);
  }, []);

  /**
   * Checks the whole draft before a save. On failure it opens the first
   * section with an error so the reason is on screen, not behind a tab.
   */
  const checkForSave = useCallback((): boolean => {
    const errors = allIssues.filter((x) => x.level === "error");
    if (errors.length === 0) return true;
    setAttempted(true);
    setSection(FIELD_SECTION[errors[0].field]);
    return false;
  }, [allIssues]);

  const runEnrich = useCallback(
    async (source: EnrichSource, name = draft.name, hint = draft.synonym, productUrl = sourceUrl) => {
      const turn = ++lookup.current;
      setEnriching(true);
      setEnrichError(null);
      setSuggestion(null);
      setFilled(null);
      const supplierUrl = productUrl || draft.suppliers.find((offer) => offer.preferred && offer.url)?.url || draft.suppliers.find((offer) => offer.url)?.url;
      let res: EnrichResult;
      if (source === "find") {
        // AI is never asked from here, only from its own button: its daily limit is soon used up.
        const otherPage = productUrl.trim() && !infoPage(productUrl);
        res = await lookupMaterialInfo({ name, synonym: hint, cas: draft.cas, link: productUrl });
        if (!res.ok && turn === lookup.current) {
          const missed = res.error;
          res = await lookupMaterialOnline(name);
          if (res.suggestion) res.suggestion.notesForUser = [missed, res.suggestion.notesForUser].filter(Boolean).join(" ");
          else res.error = [missed, res.error, "“Ask AI” under Other ways may still find it."].filter(Boolean).join(" ");
        } else if (otherPage && res.suggestion) {
          res.suggestion.notesForUser = ["Your link was not read: use “Ask AI” under Other ways for that page.", res.suggestion.notesForUser].filter(Boolean).join(" ");
        }
      } else res = source === "online" ? await lookupMaterialOnline(name) : await enrichMaterial(name, hint || undefined, supplierUrl || undefined, ai || undefined);
      if (turn !== lookup.current) return;
      if (!res.ok) setEnrichError(res.error ?? "Lookup failed.");
      else {
        setSuggestion(res.suggestion ?? null);
        setEnrichSource(res.model ?? null);
        setEnrichFrom({ sources: res.sources, fromMemory: res.fromMemory });
        // A doubtful match or an AI's memory is shown, but left for the person to accept.
        if (source === "find" && res.suggestion && res.suggestion.confidence !== "low" && !res.fromMemory) {
          const blanks = blanksIn(res.suggestion, latest.current, initial, !material);
          setFilled(blanks.map((o) => o.label));
          patch(Object.assign({}, ...blanks.map((o) => o.change)) as Partial<MaterialDraft>);
        }
      }
      setEnriching(false);
    },
    [ai, draft.name, draft.synonym, draft.cas, draft.suppliers, sourceUrl, initial, material, patch],
  );

  return {
    draft,
    set,
    patch,
    dirty,
    issues,
    issueFor,
    errorCount: allIssues.filter((x) => x.level === "error").length,
    section,
    setSection,
    reset,
    saved,
    checkForSave,
    enrich: { suggestion, enriching, error: enrichError, source: enrichSource, from: enrichFrom, filled, ai, setAi, sourceUrl, setSourceUrl, run: runEnrich },
  };
}

export type MaterialEditorState = ReturnType<typeof useMaterialEditor>;

/* ------------------------------------------------------------ suggestions */

const shown = (key: string, value: unknown) =>
  key === "allergens" ? allergenNames(value as string[]) : key === "form" && value ? labelize(String(value)) : Array.isArray(value) ? value.join(", ") : String(value ?? "");

/** What accepting one suggested value changes in the draft. */
const SUGGESTABLE: {
  key: keyof SuggestedMaterial;
  label: string;
  patch: (s: SuggestedMaterial, d: MaterialDraft) => Partial<MaterialDraft> | null;
}[] = [
  { key: "synonym", label: "Synonym", patch: (s) => (s.synonym ? { synonym: s.synonym } : null) },
  { key: "cas", label: "CAS", patch: (s) => (s.cas ? { cas: s.cas } : null) },
  { key: "type", label: "Type", patch: (s) => (s.type ? { type: s.type } : null) },
  { key: "family", label: "Family", patch: (s) => (s.family ? { family: s.family } : null) },
  { key: "note", label: "Note", patch: (s) => (s.note ? { note: s.note, pyramidIcon: s.note } : null) },
  { key: "maker", label: "Maker", patch: (s) => (s.maker ? { maker: s.maker } : null) },
  { key: "origin", label: "Origin", patch: (s) => (s.origin ? { origin: s.origin } : null) },
  { key: "colour", label: "Appearance", patch: (s) => (s.colour ? { colour: s.colour } : null) },
  { key: "solubility", label: "Solubility", patch: (s) => (s.solubility ? { solubility: s.solubility } : null) },
  { key: "description", label: "Description", patch: (s) => (s.description ? { description: s.description } : null) },
  {
    key: "descriptors",
    label: "Descriptors",
    patch: (s) => (s.descriptors.length ? { descriptors: s.descriptors.map((d) => d.toLowerCase()) } : null),
  },
  { key: "usageNotes", label: "Usage notes", patch: (s) => (s.usageNotes ? { usageNotes: s.usageNotes } : null) },
  { key: "safetyNotes", label: "Safety notes", patch: (s) => (s.safetyNotes ? { safetyNotes: s.safetyNotes } : null) },
  {
    key: "ifraLimit",
    label: "IFRA limit",
    patch: (s) => (s.ifraLimit ? { ifraLimit: String(s.ifraLimit), ifraStatus: "restricted" } : null),
  },
  { key: "tenacity", label: "Tenacity", patch: (s) => (s.tenacity ? { tenacity: String(s.tenacity) } : null) },
  {
    key: "impact",
    label: "Impact",
    patch: (s) => (s.impact ? { impact: String(Math.min(10, Math.max(1, Math.round(s.impact)))) } : null),
  },
  { key: "subFamily", label: "Sub-family", patch: (s) => (s.subFamily ? { subFamily: s.subFamily } : null) },
  { key: "form", label: "Form", patch: (s) => (s.form ? { form: s.form } : null) },
  { key: "fema", label: "FEMA number", patch: (s) => (s.fema ? { fema: s.fema } : null) },
  { key: "sg", label: "Specific gravity", patch: (s) => (s.sg != null ? { sg: String(s.sg) } : null) },
  { key: "ri", label: "Refractive index", patch: (s) => (s.ri != null ? { ri: String(s.ri) } : null) },
  { key: "flashC", label: "Flash point, °C", patch: (s) => (s.flashC != null ? { flashC: String(s.flashC) } : null) },
  { key: "allergens", label: "Allergens", patch: (s, d) => (s.allergens.length ? { allergens: withAllergens(d.allergens, s.allergens) } : null) },
];

type Offer = (typeof SUGGESTABLE)[number] & { change: Partial<MaterialDraft>; value: unknown };

const offersIn = (s: SuggestedMaterial, d: MaterialDraft): Offer[] =>
  SUGGESTABLE.flatMap((o) => {
    const change = o.patch(s, d);
    return change ? [{ ...o, change, value: s[o.key] }] : [];
  });

/** What the material holds now, so a suggestion never replaces it unseen. A new material's defaults count as blank. */
function currentValue({ key, change }: Offer, d: MaterialDraft, dirty: Set<DraftField>, isNew: boolean): string {
  const k = (key in change ? key : Object.keys(change)[0]) as DraftField;
  return isNew && !dirty.has(k) ? "" : shown(k, d[k]);
}

/** The suggestions whose box is empty. An IFRA limit is never among them: it is always accepted by hand. */
const blanksIn = (s: SuggestedMaterial, d: MaterialDraft, initial: MaterialDraft, isNew: boolean) => {
  const dirty = new Set(dirtyFields(initial, d));
  return offersIn(s, d).filter((o) => o.key !== "ifraLimit" && !currentValue(o, d, dirty, isNew).trim());
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ----------------------------------------------------------------- layout */

const SECTION_ICON: Record<SectionKey, IconName> = {
  identity: "labels",
  inventory: "shopping",
  olfactory: "oils",
  safety: "safety",
  physical: "formulas",
};

const GRID = "grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-4";

const NOTE_COLOUR: Record<string, string> = {
  top: "var(--color-top)",
  heart: "var(--color-heart)",
  base: "var(--color-base)",
};

const SOLVENTS = ["DPG", "Ethanol", "IPM", "TEC", "Benzyl benzoate", "Fractionated coconut oil"];

/** Neat, and the two dilutions a bench keeps as standing solutions. */
const STRENGTH_PRESETS = ["100", "10", "1"];

function Group({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink-700 pt-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[11px] font-semibold text-bright">{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Hours on a blotter, said the way a perfumer would say it. */
function span(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} minutes`;
  if (hours < 48) return `${trim(hours)} hours`;
  if (hours < 24 * 14) return `about ${Math.round(hours / 24)} days`;
  return `about ${Math.round(hours / (24 * 7))} weeks`;
}

export function MaterialEditor({
  editor,
  material,
  library,
  used,
  usedLoading,
  rates,
  nameRef,
  photo,
  onFind,
  onFindPhoto,
}: {
  editor: MaterialEditorState;
  photo: MaterialPhotoState;
  /** "Find and fill in": the details, then a photo if there is none. */
  onFind: () => void;
  onFindPhoto: () => void;
  material: Ingredient | null;
  library: Ingredient[];
  used: WhereUsed | null;
  usedLoading: boolean;
  rates?: Record<string, number>;
  nameRef: React.Ref<HTMLInputElement>;
}) {
  /** The house's usual carrier, from Settings: offered first, never filled in unasked. */
  const { defaultSolvent } = useBenchPrefs();
  const aiChoices = useAIChoices();
  const { draft: d, set, patch, dirty, issues, issueFor, section, setSection, enrich } = editor;
  const [customStrength, setCustomStrength] = useState(false);
  const [newStrength, setNewStrength] = useState("");
  const [finding, setFinding] = useState(false);

  /** Props every Field takes for one draft field. */
  const f = (field: DraftField) => ({ issue: issueFor(field), dirty: dirty.has(field) });

  /** Descriptors already used in the library, so the vocabulary stays consistent. */
  const vocabulary = useMemo(
    () => [...new Set(library.flatMap((m) => m.descriptors.map((x) => x.toLowerCase())))].sort(),
    [library],
  );

  const knownSuppliers = useMemo(() => {
    const names = new Set(addedSuppliers().map((s) => s.name));
    for (const m of library) {
      for (const sup of m.suppliers) {
        if (sup.name && sup.name.trim()) names.add(sup.name.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [library]);

  const selfAllergen = allergenForCas(d.cas);
  const strength = parseNum(d.dilution);
  const strengthOk = strength !== null && Number.isFinite(strength) && strength > 0 && strength <= 100;
  const sg = parseNum(d.sg);
  const flash = parseNum(d.flashC);
  const tenacity = parseNum(d.tenacity);
  const impact = parseNum(d.impact);
  const stock = parseNum(d.stockG);
  const reorder = parseNum(d.reorderG);
  const finite = (v: number | null): v is number => v !== null && Number.isFinite(v);

  const suppliers = d.suppliers;
  const setSuppliers = (next: SupplierOffer[]) => set("suppliers", next);
  const patchSupplier = (idx: number, next: Partial<SupplierOffer>) =>
    setSuppliers(suppliers.map((o, k) => (k === idx ? { ...o, ...next } : o)));
  const preferred = suppliers.find((o) => o.preferred) ?? suppliers[0];
  const preferredPerG = preferred && (preferred.sourceAmount ?? preferred.pricePerG ?? 0) / (preferred.packSizeG || 1);

  const offered = enrich.suggestion ? offersIn(enrich.suggestion, d) : [];
  const blanks = offered.filter((o) => o.key !== "ifraLimit" && !currentValue(o, d, dirty, !material).trim());
  const isAccepted = (change: Partial<MaterialDraft>) =>
    (Object.keys(change) as DraftField[]).every((k) => same(d[k], change[k]));

  const sectionState = (key: SectionKey) => ({
    errors: issues.filter((x) => x.level === "error" && FIELD_SECTION[x.field] === key).length,
    warnings: issues.filter((x) => x.level === "warn" && FIELD_SECTION[x.field] === key).length,
    dirty: [...dirty].filter((x) => FIELD_SECTION[x] === key).length,
  });

  const moveTab = (delta: number) => {
    const at = SECTIONS.findIndex((s) => s.key === section);
    const next = SECTIONS[(at + delta + SECTIONS.length) % SECTIONS.length];
    setSection(next.key);
    document.getElementById(`material-tab-${next.key}`)?.focus();
  };

  return (
    <div className="bench-form md:grid md:min-h-full md:grid-cols-[204px_minmax(0,1fr)]">
      {/* ------------------------------------------------------------ rail */}
      <aside className="sticky top-0 z-20 bg-ink-900 px-3 pb-2 md:self-start md:p-0 md:pb-4 md:pl-4 md:pt-1">
        <div
          role="tablist"
          aria-label="Material sections"
          aria-orientation="vertical"
          data-theme="rail"
          className="m-bevel-panel flex min-w-0 gap-0.5 overflow-x-auto rounded-[20px] p-1.5 md:flex-col md:p-2"
          onKeyDown={(e) => {
            const delta =
              e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
            if (delta === 0) return;
            e.preventDefault();
            moveTab(delta);
          }}
        >
          {SECTIONS.map((s) => {
            const st = sectionState(s.key);
            const active = section === s.key;
            return (
              <button
                key={s.key}
                id={`material-tab-${s.key}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`material-panel-${s.key}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSection(s.key)}
                className={`group flex h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-[14px] border border-transparent px-3 text-left text-[13.5px] font-medium transition-all duration-150 active:scale-[0.985] md:w-full ${
                  active ? "m-bevel-raised text-bright" : "text-dim hover:bg-ink-800/60 hover:text-bright"
                }`}
              >
                <span className={`shrink-0 transition-colors ${active ? "text-bright" : "text-mute group-hover:text-bright"}`}>
                  <Icon name={SECTION_ICON[s.key]} />
                </span>
                <span className="md:flex-1">{s.label}</span>
                {st.errors > 0 ? (
                  <span className="num rounded bg-danger/15 px-1 text-[11px] font-medium text-danger">
                    {st.errors}
                    <span className="sr-only"> to fix</span>
                  </span>
                ) : st.warnings > 0 ? (
                  <span className="num rounded bg-warn/15 px-1 text-[11px] font-medium text-warn">
                    {st.warnings}
                    <span className="sr-only"> to check</span>
                  </span>
                ) : null}
                {st.dirty > 0 && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-jade">
                    <span className="sr-only">has unsaved changes</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* ---------------------------------------------------------- panels */}
      <div className="min-w-0">
        {/* --------------------------------------------------- identity */}
        <div
          id="material-panel-identity"
          role="tabpanel"
          aria-labelledby="material-tab-identity"
          hidden={section !== "identity"}
          className="space-y-4 p-4 md:pt-1"
        >
          <section className="m-box p-3.5">
            <label htmlFor="material-source-url" className="mb-1.5 block text-[12.5px] font-medium text-bright">
              Get information
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="material-source-url"
                type="url"
                list="material-source-pages"
                value={enrich.sourceUrl}
                onChange={(event) => enrich.setSourceUrl(event.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  // Enter here looks the page up. It must not save the form.
                  e.preventDefault();
                  if (!enrich.enriching && d.name.trim()) onFind();
                }}
                placeholder="Product page link, if you have one"
                className="min-w-[200px] flex-1"
              />
              <datalist id="material-source-pages">
                {d.suppliers.filter((offer) => offer.url).map((offer, index) => (
                  <option key={`${offer.name}-${index}`} value={offer.url}>{offer.name}</option>
                ))}
              </datalist>
              <Button type="button" variant="primary" onClick={onFind} disabled={enrich.enriching || !d.name.trim()}>
                {enrich.enriching ? "Looking up…" : "Find and fill in"}
              </Button>
            </div>
            <p className="mt-1.5 text-[11.5px] text-mute">
              Reads a Bulkaroma, Fraterworks, Aromology, PerfumersWorld or Perfumer&apos;s Apprentice page and The Good Scents Company, then PubChem if neither has it. No AI is used. Only empty boxes are filled, and nothing is saved until you save.
            </p>
            <details className="mt-1.5 text-[11.5px]">
              <summary className="w-fit cursor-pointer text-dim hover:text-bright">Other ways</summary>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {aiChoices.length > 0 && (
                  <select aria-label="AI to use" className="!w-auto" value={enrich.ai} disabled={enrich.enriching} onChange={(e) => enrich.setAi(e.target.value)}>
                    <option value="">Any AI (automatic)</option>
                    {aiChoices.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
                <Button type="button" onClick={() => enrich.run("ai")} disabled={enrich.enriching || !d.name.trim()}>
                  Ask AI
                </Button>
                <Button type="button" onClick={() => enrich.run("online")} disabled={enrich.enriching || !d.name.trim()}>
                  Search PubChem
                </Button>
                <span className="min-w-[200px] flex-1 text-mute">These only suggest. With a link, AI reads that page; without one it searches the web.</span>
              </div>
            </details>

            {enrich.error && (
              <p role="alert" className="mt-2 rounded border border-danger/40 bg-danger/10 px-2 py-1.5 text-[11px] text-danger">
                {enrich.error}
              </p>
            )}

            {enrich.suggestion && (
              <div className="mt-2 rounded border border-ink-700 bg-ink-850">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700 px-3 py-1.5">
                  <span className="text-[11px] text-dim">
                    {offered.length} suggestion{offered.length === 1 ? "" : "s"}, confidence{" "}
                    <span
                      className={
                        enrich.suggestion.confidence === "high"
                          ? "text-ok"
                          : enrich.suggestion.confidence === "medium"
                            ? "text-warn"
                            : "text-danger"
                      }
                    >
                      {enrich.suggestion.confidence}
                    </span>
                    {enrich.source && <span className="text-mute">, from {enrich.source}</span>}
                  </span>
                  {offered.length > 0 && (
                    <Button
                      type="button"
                      disabled={blanks.length === 0}
                      onClick={() => patch(Object.assign({}, ...blanks.map((o) => o.change)) as Partial<MaterialDraft>)}
                    >
                      Fill empty boxes
                    </Button>
                  )}
                </div>
                {enrich.filled && (
                  <p role="status" className="border-b border-ink-700 px-3 py-1.5 text-[11px] text-dim">
                    {enrich.filled.length ? `Filled in: ${enrich.filled.join(", ")}. Check them, then save.` : "No empty boxes to fill. Press Use to replace a value you have."}
                  </p>
                )}
                {(enrich.from.fromMemory || !!enrich.from.sources?.length) && (
                  <div className="border-b border-ink-700 px-3 py-1.5">
                    <LookupSources sources={enrich.from.sources ?? []} fromMemory={!!enrich.from.fromMemory} />
                  </div>
                )}
                {enrich.suggestion.notesForUser && (
                  <p className="border-b border-ink-700 px-3 py-1.5 text-[11px] text-warn">
                    {enrich.suggestion.notesForUser}
                  </p>
                )}
                <ul className="max-h-72 divide-y divide-ink-800 overflow-y-auto">
                  {offered.map((o) => {
                    const done = isAccepted(o.change);
                    const now = currentValue(o, d, dirty, !material);
                    return (
                      <li key={o.key} className="flex items-start gap-2 px-3 py-1.5">
                        <span className="w-24 shrink-0 text-[11px] font-medium text-mute">{o.label}</span>
                        <span className="min-w-0 flex-1 break-words text-[11px] text-dim">
                          {shown(o.key, o.value)}
                          {!done && now && <span className="block text-mute">Replaces: {now}</span>}
                        </span>
                        {done ? (
                          <span className="shrink-0 text-[11px] text-ok">✓ In the box</span>
                        ) : (
                          <Button type="button" onClick={() => patch(o.change)}>
                            Use
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {offered.length === 0 && (
                  <p className="px-3 py-2 text-[11px] text-mute">
                    Nothing certain enough to suggest. Add a synonym or a product link, or try Other ways.
                  </p>
                )}
              </div>
            )}
          </section>

          <PhotoEdit photo={photo} onFind={onFindPhoto} />

          <div className={GRID}>
            <Field label="Material name" span={2} help="As you refer to it at the bench." {...f("name")}>
              {(c) => (
                <input {...c} ref={nameRef} value={d.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
              )}
            </Field>
            <Field label="Synonym or trade name" span={2} help="Hedione, Iso E Super, an INCI name." {...f("synonym")}>
              {(c) => <input {...c} value={d.synonym} onChange={(e) => set("synonym", e.target.value)} />}
            </Field>
            <Field label="Description" span={4} help="How it smells and how it behaves in a blend." {...f("description")}>
              {(c) => (
                <textarea {...c} rows={4} value={d.description} onChange={(e) => set("description", e.target.value)} />
              )}
            </Field>
            <Field label="CAS number" help="Chemical Abstracts registry number." {...f("cas")}>
              {(c) => (
                <>
                  <input
                    {...c}
                    value={d.cas}
                    onChange={(e) => set("cas", e.target.value)}
                    placeholder="78-70-6"
                    className="num"
                    autoComplete="off"
                  />
                  {!issueFor("cas") && isValidCas(d.cas.trim()) && (
                    <p className="text-[10.5px] text-jade">Check digit valid</p>
                  )}
                </>
              )}
            </Field>
            <Field label="Material type" {...f("type")}>
              {(c) => (
                <select {...c} value={d.type} onChange={(e) => set("type", e.target.value)}>
                  {typeNames().map((t) => (
                    <option key={t} value={t}>
                      {labelize(t)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Maker" help="Who manufactures it, not who sells it." {...f("maker")}>
              {(c) => (
                <>
                  <input {...c} value={d.maker} onChange={(e) => set("maker", e.target.value)} list="material-makers" placeholder="Firmenich, Givaudan" />
                  <datalist id="material-makers">{listNames("maker").map((x) => <option key={x} value={x} />)}</datalist>
                </>
              )}
            </Field>
            <Field label="Origin" help="The country or region it comes from." {...f("origin")}>
              {(c) => (
                <>
                  <input {...c} value={d.origin} onChange={(e) => set("origin", e.target.value)} list="material-origins" />
                  <datalist id="material-origins">{listNames("origin").map((x) => <option key={x} value={x} />)}</datalist>
                </>
              )}
            </Field>
            <Field label="Tags" span={4} help="Your own grouping. Press Enter or a comma to add one." {...f("tags")}>
              {(c) => (
                <TagInput control={c} value={d.tags} onChange={(v) => set("tags", v)} placeholder="signature, natural, expensive" />
              )}
            </Field>
            <Field label="FEMA number" help="Flavor and Extract Manufacturers Association GRAS number." {...f("fema")}>
              {(c) => (
                <input
                  {...c}
                  value={d.fema}
                  onChange={(e) => set("fema", e.target.value)}
                  inputMode="numeric"
                  placeholder="2635"
                  className="num"
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="Bench notes" span={3} {...f("notes")}>
              {(c) => <input {...c} value={d.notes} onChange={(e) => set("notes", e.target.value)} />}
            </Field>
          </div>

          {/* Where it is dosed tells you whether a change here is safe to make. */}
          <Group
            title="Used in"
            aside={
              used && (
                <span className="num text-[11px] text-mute">
                  {used.formulas.length} formulas, {used.accords.length} accords
                </span>
              )
            }
          >
            {material ? (
              <div className="-mx-4">
                <UsedIn used={used} material={material} library={library} loading={usedLoading} />
              </div>
            ) : (
              <p className="text-[11px] text-mute">References appear once the material has been saved.</p>
            )}
          </Group>
        </div>

        {/* -------------------------------------------------- olfactory */}
        <div
          id="material-panel-olfactory"
          role="tabpanel"
          aria-labelledby="material-tab-olfactory"
          hidden={section !== "olfactory"}
          className="space-y-4 p-4 md:pt-1"
        >
          <div className={GRID}>
            <Field label="Odour family" {...f("family")}>
              {(c) => (
                <select {...c} value={d.family} onChange={(e) => set("family", e.target.value)}>
                  {familyNames().map((x) => (
                    <option key={x} value={x}>
                      {labelize(x)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Sub-family" help="The facet within the family. Pick a suggestion or type your own." {...f("subFamily")}>
              {(c) => (
                <>
                  <input
                    {...c}
                    value={d.subFamily}
                    onChange={(e) => set("subFamily", e.target.value)}
                    list="material-subfamilies"
                    placeholder={subFamilyNames(d.family)[0]}
                  />
                  <datalist id="material-subfamilies">
                    {subFamilyNames(d.family).map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            <Field
              label="Volatility"
              span={2}
              help="Where it sits in the evaporation curve. Drives the pyramid and the temporal arc of a formula."
              {...f("note")}
            >
              {(c) => (
                <div id={c.id} role="radiogroup" aria-label="Volatility" className="flex gap-1">
                  {NOTES.map((n) => {
                    const on = d.note === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() =>
                          // The pyramid icon follows the note unless it was set to a character.
                          patch(
                            (NOTES as readonly string[]).includes(d.pyramidIcon) || d.pyramidIcon === ""
                              ? { note: n, pyramidIcon: n }
                              : { note: n },
                          )
                        }
                        style={on ? { borderColor: NOTE_COLOUR[n], color: NOTE_COLOUR[n] } : undefined}
                        className={`flex h-[30px] flex-1 items-center justify-center gap-1.5 rounded border text-[11px] capitalize transition-colors ${
                          on ? "bg-ink-850 font-medium" : "border-ink-700 bg-ink-900 text-dim hover:text-bright"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: NOTE_COLOUR[n], opacity: on ? 1 : 0.45 }} />
                        {n}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
            <Field label="Impact" span={2} help="Perceived strength, 1 faint to 10 overpowering. Weights the pyramid." {...f("impact")}>
              {(c) => (
                <ScaleInput
                  control={c}
                  label="Impact"
                  value={finite(impact) ? impact : null}
                  onChange={(v) => set("impact", String(v))}
                />
              )}
            </Field>
            <Field label="Tenacity" help="How long it lasts on a blotter." {...f("tenacity")}>
              {(c) => (
                <>
                  <NumberInput control={c} value={d.tenacity} onChange={(v) => set("tenacity", v)} unit="h" />
                  {finite(tenacity) && tenacity >= 0 && !issueFor("tenacity") && (
                    <p className="text-[10.5px] text-mute">{span(tenacity)} on a blotter</p>
                  )}
                </>
              )}
            </Field>
            <Field
              label="Odour descriptors"
              span={4}
              help="Enter or comma adds one. Click a descriptor to correct it. Suggestions come from your library."
              {...f("descriptors")}
            >
              {(c) => (
                <TagInput
                  control={c}
                  value={d.descriptors}
                  onChange={(v) => set("descriptors", v)}
                  placeholder="dry, powdery, iris"
                  suggestions={vocabulary}
                />
              )}
            </Field>
          </div>

          <Group title="Pyramid placement">
            <PyramidPicker value={d.pyramidIcon} onChange={(v) => set("pyramidIcon", v)} />
          </Group>

          <div className={GRID}>
            <Field label="Usage notes" span={4} help="Typical dosage, what it pairs with, how to handle it." {...f("usageNotes")}>
              {(c) => <textarea {...c} rows={3} value={d.usageNotes} onChange={(e) => set("usageNotes", e.target.value)} />}
            </Field>
          </div>
        </div>

        {/* ----------------------------------------------------- safety */}
        <div
          id="material-panel-safety"
          role="tabpanel"
          aria-labelledby="material-tab-safety"
          hidden={section !== "safety"}
          className="space-y-4 p-4 md:pt-1"
        >
          <div className={GRID}>
            <Field label="IFRA status" help="How the IFRA Standards treat this material." {...f("ifraStatus")}>
              {(c) => (
                <select {...c} value={d.ifraStatus} onChange={(e) => set("ifraStatus", e.target.value as IfraStatus)}>
                  {IFRA_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {labelize(s)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field
              label="IFRA limit"
              help="Category 4 (fine fragrance) ceiling, percent of finished product. Formulas are checked against it."
              {...f("ifraLimit")}
            >
              {(c) => (
                <NumberInput
                  control={c}
                  value={d.ifraStatus === "unrestricted" ? "" : d.ifraLimit}
                  onChange={(v) => set("ifraLimit", v)}
                  unit="%"
                  disabled={d.ifraStatus === "unrestricted"}
                  placeholder={d.ifraStatus === "unrestricted" ? "none" : undefined}
                />
              )}
            </Field>
            <Field
              label="Max skin use"
              help="Your own ceiling for leave-on skin products, percent of finished product."
              {...f("skinLimit")}
            >
              {(c) => <NumberInput control={c} value={d.skinLimit} onChange={(v) => set("skinLimit", v)} unit="%" />}
            </Field>
            <div
              className={`col-span-2 flex items-center rounded border px-2.5 py-1.5 text-[11px] lg:col-span-1 ${
                d.ifraStatus === "prohibited"
                  ? "border-danger/40 bg-danger/10 text-danger"
                  : d.ifraStatus === "unrestricted"
                    ? "border-ink-700 bg-ink-850 text-dim"
                    : "border-warn/40 bg-warn/10 text-warn"
              }`}
            >
              {IFRA_STATUS_HELP[d.ifraStatus]}
            </div>
            <Field label="Safety data sheet" span={4} help="Link to the supplier's SDS or MSDS." {...f("sdsUrl")}>
              {(c) => (
                <div className="flex items-center gap-2">
                  <input
                    {...c}
                    type="url"
                    value={d.sdsUrl}
                    onChange={(e) => set("sdsUrl", e.target.value)}
                    placeholder="https://supplier.com/sds/linalool.pdf"
                  />
                  {d.sdsUrl.trim() && !issueFor("sdsUrl") && (
                    <a
                      href={d.sdsUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-[11px] font-medium text-jade underline-offset-2 hover:underline"
                    >
                      Open sheet
                    </a>
                  )}
                </div>
              )}
            </Field>
          </div>

          {selfAllergen && !d.allergens.includes(selfAllergen.key) && (
            <div className="flex flex-wrap items-center gap-2 rounded border border-warn/40 bg-warn/10 px-2.5 py-1.5 text-[11px] text-warn">
              <span className="min-w-0 flex-1">
                CAS {selfAllergen.cas} is {selfAllergen.name}, one of the 26 declarable allergens.
              </span>
              <Button type="button" onClick={() => set("allergens", [...d.allergens, selfAllergen.key])}>
                Declare it
              </Button>
            </div>
          )}

          <AllergenChecklist
            value={d.allergens}
            onChange={(v) => set("allergens", v)}
            selfKey={selfAllergen?.key ?? null}
          />

          <div className={GRID}>
            <Field label="Safety notes" span={4} help="Sensitisers, phototoxicity, handling precautions." {...f("safetyNotes")}>
              {(c) => (
                <textarea {...c} rows={3} value={d.safetyNotes} onChange={(e) => set("safetyNotes", e.target.value)} />
              )}
            </Field>
          </div>
        </div>

        {/* --------------------------------------------------- physical */}
        <div
          id="material-panel-physical"
          role="tabpanel"
          aria-labelledby="material-tab-physical"
          hidden={section !== "physical"}
          className="space-y-4 p-4 md:pt-1"
        >
          <div className={GRID}>
            <Field label="Physical form" help="State at room temperature." {...f("form")}>
              {(c) => (
                <select {...c} value={d.form} onChange={(e) => set("form", e.target.value as PhysicalForm | "")}>
                  <option value="">Not recorded</option>
                  {PHYSICAL_FORMS.map((x) => (
                    <option key={x} value={x}>
                      {labelize(x)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Colour and appearance" span={3} {...f("colour")}>
              {(c) => (
                <input {...c} value={d.colour} onChange={(e) => set("colour", e.target.value)} placeholder="Pale yellow mobile liquid" />
              )}
            </Field>
            <Field label="Specific gravity" help="Density relative to water at 20–25 °C." {...f("sg")}>
              {(c) => (
                <>
                  <NumberInput control={c} value={d.sg} onChange={(v) => set("sg", v)} placeholder="0.862" />
                  {finite(sg) && issueFor("sg")?.level !== "error" && (
                    <p className="num text-[10.5px] text-mute">1 mL weighs {trim(sg)} g</p>
                  )}
                </>
              )}
            </Field>
            <Field label="Refractive index" help="nD at 20 °C. A quick check that a delivery is what it claims to be." {...f("ri")}>
              {(c) => <NumberInput control={c} value={d.ri} onChange={(v) => set("ri", v)} placeholder="1.462" />}
            </Field>
            <Field label="Flash point" help="Closed cup. Below 60 °C the material is a flammable liquid." {...f("flashC")}>
              {(c) => (
                <>
                  <NumberInput control={c} value={d.flashC} onChange={(v) => set("flashC", v)} unit="°C" />
                  {finite(flash) && issueFor("flashC")?.level !== "error" && (
                    <p className="num text-[10.5px] text-mute">{Math.round((flash * 9) / 5 + 32)} °F</p>
                  )}
                </>
              )}
            </Field>
            <Field label="Solubility" help="What it dissolves in, and what it does not." {...f("solubility")}>
              {(c) => (
                <input {...c} value={d.solubility} onChange={(e) => set("solubility", e.target.value)} placeholder="Ethanol, DPG; not water" />
              )}
            </Field>
          </div>

          <Group title="Dilution">
            <div className={GRID}>
              <Field label="Working strength" help="The solution you dose from. 100% is the neat material." {...f("dilution")}>
                {(c) => {
                  const preset = STRENGTH_PRESETS.includes(d.dilution.trim()) && !customStrength;
                  return (
                    <div className="flex items-center gap-1.5">
                      <select
                        id={preset ? c.id : undefined}
                        value={preset ? d.dilution.trim() : "custom"}
                        onChange={(e) => {
                          if (e.target.value === "custom") setCustomStrength(true);
                          else {
                            setCustomStrength(false);
                            set("dilution", e.target.value);
                          }
                        }}
                        aria-label="Working strength preset"
                      >
                        <option value="100">100%, neat</option>
                        <option value="10">10%</option>
                        <option value="1">1%</option>
                        <option value="custom">Custom</option>
                      </select>
                      {!preset && (
                        <NumberInput
                          control={c}
                          value={d.dilution}
                          onChange={(v) => set("dilution", v)}
                          unit="%"
                          className="w-24 shrink-0"
                        />
                      )}
                    </div>
                  );
                }}
              </Field>
              <Field label="Solvent" help="What the dilution is made in." {...f("solvent")}>
                {(c) => (
                  <>
                    <input
                      {...c}
                      value={d.solvent}
                      onChange={(e) => set("solvent", e.target.value)}
                      list="material-solvents"
                      placeholder={strengthOk && strength < 100 ? defaultSolvent || "DPG, ethanol" : "Not needed when neat"}
                    />
                    <datalist id="material-solvents">
                      {[defaultSolvent, ...SOLVENTS.filter((x) => x !== defaultSolvent)].filter(Boolean).map((x) => (
                        <option key={x} value={x} />
                      ))}
                    </datalist>
                  </>
                )}
              </Field>
              {/* The two parts of the bottle, drawn to scale: they must make 100. */}
              <div className="col-span-2 flex flex-col justify-end gap-1">
                <div className="flex h-[30px] overflow-hidden rounded border border-ink-700 bg-ink-850 text-[11px]">
                  {strengthOk ? (
                    <>
                      <div
                        className="num flex items-center justify-center overflow-hidden whitespace-nowrap bg-jade-muted px-1 text-jade"
                        style={{ width: `${Math.max(strength, 14)}%` }}
                      >
                        {trim(strength)}%
                      </div>
                      {strength < 100 && (
                        <div className="num flex min-w-0 flex-1 items-center justify-center truncate px-1 text-dim">
                          {trim(100 - strength)}% {d.solvent.trim() || "solvent"}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-1 items-center px-2 text-mute">Enter a strength above 0 and up to 100%.</div>
                  )}
                </div>
                <p className="text-[10.5px] text-mute">
                  {strengthOk
                    ? strength === 100
                      ? "Dosed neat: 1 g from the bottle is 1 g of material."
                      : `1 g from the bottle carries ${trim(strength / 100)} g of material.`
                    : " "}
                </p>
              </div>
              <Field
                label="Strengths kept"
                span={4}
                help="Every solution of this you hold. A formula doses one of these by name, so the library needs no second entry for it."
                {...f("dilutions")}
              >
                {(c) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {d.dilutions.length === 0 && <span className="text-[11px] text-mute">Neat only.</span>}
                    {d.dilutions.map((x) => (
                      <span
                        key={x}
                        className="inline-flex items-center gap-1 rounded-full border border-ink-600 bg-ink-800 px-2 py-0.5 text-[11px] text-dim"
                      >
                        <span className="num">{x}%</span>
                        <button
                          type="button"
                          onClick={() => set("dilutions", d.dilutions.filter((y) => y !== x))}
                          aria-label={`Remove the ${x}% solution`}
                          className="text-mute transition-colors hover:text-danger"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <div
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        // Enter here adds a strength. It must not submit the form.
                        e.preventDefault();
                        const v = parseNum(newStrength);
                        if (!finite(v) || v <= 0 || v > 100) return;
                        set("dilutions", d.dilutions.includes(v) ? d.dilutions : [...d.dilutions, v].sort((a, b) => b - a));
                        setNewStrength("");
                      }}
                    >
                      <NumberInput
                        control={c}
                        value={newStrength}
                        onChange={setNewStrength}
                        unit="%"
                        placeholder="add"
                        className="w-24"
                      />
                    </div>
                    <span className="text-[10.5px] text-mute">Press Enter to add.</span>
                  </div>
                )}
              </Field>
            </div>
          </Group>
        </div>

        {/* -------------------------------------------------- inventory */}
        <div
          id="material-panel-inventory"
          role="tabpanel"
          aria-labelledby="material-tab-inventory"
          hidden={section !== "inventory"}
          className="space-y-4 p-4 md:pt-1"
        >
          <div className={GRID}>
            <Field label="Status" help="A wishlist material holds no stock." {...f("owned")}>
              {(c) => (
                <select {...c} value={d.owned ? "1" : "0"} onChange={(e) => set("owned", e.target.value === "1")}>
                  <option value="1">Owned</option>
                  <option value="0">Wishlist, not bought yet</option>
                </select>
              )}
            </Field>
            <Field label="Stock on hand" {...f("stockG")}>
              {(c) => (
                <>
                  <NumberInput control={c} value={d.stockG} onChange={(v) => set("stockG", v)} unit="g" disabled={!d.owned} />
                  {d.owned && finite(stock) && finite(reorder) && reorder > 0 && !issueFor("stockG") && (
                    <p className={`text-[10.5px] ${stock <= reorder ? "text-warn" : "text-mute"}`}>
                      {stock <= reorder ? "At or below the reorder level" : `${grams(stock - reorder)} above reorder`}
                    </p>
                  )}
                </>
              )}
            </Field>
            <Field label="Reorder at" help="Below this it appears on the shopping list." {...f("reorderG")}>
              {(c) => <NumberInput control={c} value={d.reorderG} onChange={(v) => set("reorderG", v)} unit="g" />}
            </Field>
            <Field
              label="Price per gram"
              help={preferred ? "Set by the primary supplier below." : "Used for costing when no supplier is recorded."}
              {...f("pricePerG")}
            >
              {(c) => (
                <div className="flex items-center gap-1.5">
                  <NumberInput
                    control={c}
                    value={preferredPerG === undefined ? d.pricePerG : String(Number(preferredPerG.toFixed(4)))}
                    onChange={(v) => set("pricePerG", v)}
                    disabled={!!preferred}
                    className="min-w-0 flex-1"
                  />
                  <select
                    value={preferred ? preferred.sourceCurrency || "AED" : d.priceCurrency}
                    onChange={(e) => set("priceCurrency", e.target.value)}
                    disabled={!!preferred}
                    aria-label="Price currency"
                    className="!w-[74px] shrink-0 disabled:opacity-50"
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Field>
          </div>
          {material && auditNote(material.priceOriginal, material.priceCurrency) && (
            <p className="text-[10.5px] text-mute">{auditNote(material.priceOriginal, material.priceCurrency)}</p>
          )}

          <Group
            title="Suppliers"
            aside={
              <div className="flex flex-wrap gap-2">
                <Button type="button" aria-expanded={finding} onClick={() => setFinding(!finding)}>
                  {finding ? "Close search" : "Find at shops"}
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    setSuppliers([
                      ...suppliers,
                      { name: "", pricePerG: 0, sourceCurrency: "AED", sourceAmount: 0, preferred: suppliers.length === 0 },
                    ])
                  }
                >
                  Add supplier
                </Button>
              </div>
            }
          >
            {finding && (
              <FindAtShops
                query={[d.name, d.synonym].filter((x) => x.trim()).join(", ")}
                suppliers={suppliers}
                saved={{ amount: parseNum(d.pricePerG) || 0, currency: d.priceCurrency }}
                onChange={setSuppliers}
              />
            )}
            <p className="mb-2 text-[11px] text-mute">
              Paste a link from Bulkaroma, Aromology, Fraterworks, PerfumersWorld, Perfumer&apos;s Apprentice or a shop you added in Settings and press Get price. It reads the price for the grams in the row. All prices are converted to AED when you save.
              {preferred && ` Costing uses ${preferred.name.trim() || "the primary offer"}.`}
            </p>
            {issueFor("suppliers") && <IssueText issue={issueFor("suppliers")!} />}

            {suppliers.length === 0 ? (
              <div className="rounded border border-dashed border-ink-700 px-3 py-4 text-center text-[11px] text-mute">
                No suppliers yet. Add one so cost and reordering have a source.
              </div>
            ) : (
              <>
                <datalist id="known-suppliers">
                  {knownSuppliers.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <ul className="mt-1 space-y-2">
                {suppliers.map((o, idx) => {
                  const raw = o.sourceAmount ?? o.pricePerG ?? 0;
                  const cur = o.sourceCurrency || "AED";
                  const perG = o.packSizeG && o.packSizeG > 0 ? raw / o.packSizeG : raw;
                  const aed = convertToAed(raw, cur, rates || {}).aed;
                  const shownPerG = toShown(o.packSizeG && o.packSizeG > 0 ? aed / o.packSizeG : aed);
                  return (
                    <li
                      key={idx}
                      className={`rounded border p-2.5 ${o.preferred ? "border-jade-dim bg-ink-850" : "border-ink-700"}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Tooltip label="Use this supplier's price for costing">
                          <label className="mb-0 flex shrink-0 cursor-pointer select-none items-center gap-1.5">
                            <input
                              type="radio"
                              name="preferredSupplier"
                              checked={!!o.preferred}
                              onChange={() => setSuppliers(suppliers.map((x, k) => ({ ...x, preferred: k === idx })))}
                              className="h-3.5 w-3.5 cursor-pointer accent-[var(--color-jade)]"
                              aria-label={`Use ${o.name || "this supplier"} for costing`}
                            />
                            <span className={`text-[11px] font-medium ${o.preferred ? "text-jade" : "text-mute"}`}>
                              {o.preferred ? "Primary" : "Use"}
                            </span>
                          </label>
                        </Tooltip>
                        <input
                          value={o.name}
                          onChange={(e) => patchSupplier(idx, { name: e.target.value })}
                          placeholder="Supplier name"
                          aria-label="Supplier name"
                          list="known-suppliers"
                          className="min-w-[130px] flex-1"
                        />
                        <div className="flex shrink-0 items-center gap-1">
                          <NumberBox
                            step="0.01"
                            min="0"
                            value={o.sourceAmount ?? o.pricePerG}
                            onChange={(e) => patchSupplier(idx, { sourceAmount: Number(e.target.value) })}
                            aria-label="Pack price"
                            className="num w-20 text-right"
                          />
                          <select
                            value={cur}
                            onChange={(e) => patchSupplier(idx, { sourceCurrency: e.target.value })}
                            aria-label="Currency"
                            className="w-[68px]"
                          >
                            {CURRENCIES.map((x) => (
                              <option key={x.code} value={x.code}>
                                {x.code}
                              </option>
                            ))}
                          </select>
                          <span className="text-[11px] text-mute">per</span>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={o.packSizeG ?? ""}
                            onChange={(e) =>
                              patchSupplier(idx, { packSizeG: e.target.value === "" ? undefined : Number(e.target.value) })
                            }
                            placeholder="1"
                            aria-label="Pack size in grams"
                            className="num w-16 text-right"
                          />
                          <span className="text-[11px] text-mute">g</span>
                        </div>
                        <div className="flex min-w-[96px] shrink-0 flex-col items-end">
                          <span className="num text-[11px] font-semibold text-jade">
                            {shownPerG > 0 ? (shownPerG < 0.1 ? shownPerG.toFixed(4) : shownPerG.toFixed(2)) : "0.00"}
                            <span className="ml-1 text-[11px] font-normal text-mute">{shownCode()}/g</span>
                          </span>
                          {cur !== shownCode() && perG > 0 && (
                            <span className="num text-[11px] text-mute">
                              {cur} {perG.toFixed(2)}/g
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSuppliers(suppliers.filter((_, k) => k !== idx))}
                          aria-label={`Remove supplier ${o.name || idx + 1}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-mute transition-colors hover:bg-danger/10 hover:text-danger"
                        >
                          ×
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-ink-800 pt-2">
                        <input
                          type="url"
                          value={o.url ?? ""}
                          onChange={(e) => patchSupplier(idx, { url: e.target.value || undefined })}
                          placeholder="Product page link"
                          aria-label="Supplier product page"
                          className="min-w-[180px] flex-1"
                        />
                        {o.url && (
                          <a
                            href={o.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-[11px] font-medium text-jade underline-offset-2 hover:underline"
                          >
                            Open page
                          </a>
                        )}
                        <ShopPrice key={`${idx} ${o.url}`} offer={o} rates={rates} onPatch={(next) => patchSupplier(idx, next)} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input
                          value={o.sku ?? ""}
                          onChange={(e) => patchSupplier(idx, { sku: e.target.value })}
                          placeholder="SKU"
                          aria-label="SKU"
                          className="num w-28 shrink-0"
                        />
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={o.leadTimeDays ?? ""}
                          onChange={(e) =>
                            patchSupplier(idx, { leadTimeDays: e.target.value === "" ? undefined : Number(e.target.value) })
                          }
                          placeholder="0"
                          aria-label="Lead time in days"
                          className="num w-16 shrink-0 text-right"
                        />
                        <span className="shrink-0 text-[11px] text-mute">days to arrive</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              </>
            )}
          </Group>

          <Group title="Storage">
            <div className={GRID}>
              <Field label="Where it lives" span={2} help="Organ tier, shelf, fridge: where to reach for it." {...f("organLocation")}>
                {(c) => (
                  <input
                    {...c}
                    value={d.organLocation}
                    onChange={(e) => set("organLocation", e.target.value)}
                    placeholder="Organ tier 2, right"
                  />
                )}
              </Field>
              <Field label="Lot number" help="The supplier's batch. Left blank, the next number in your sequence is assigned." {...f("lotNumber")}>
                {(c) => (
                  <input {...c} value={d.lotNumber} onChange={(e) => set("lotNumber", e.target.value)} className="num" />
                )}
              </Field>
              <Field label="Expires" help="Retest or discard after this date." {...f("expiryDate")}>
                {(c) => <input {...c} type="date" value={d.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} />}
              </Field>
            </div>
          </Group>
        </div>
      </div>
    </div>
  );
}
