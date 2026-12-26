"use client";

import { useState, type ReactNode } from "react";
import { sayFields } from "@/lib/labelFields";
import type { AlignTo } from "@/lib/labelAlign";
import type { LayoutIssue } from "@/lib/labelLayout";
import { alignAllText, PAPER_PRESETS, sharedTextAlign, type LabelElement, type LabelTemplate, type Layout, type Paper, type TextEl } from "@/lib/labelTemplate";
import { ElementFields, PositionFields, Num, Pick, type Asset } from "./LabelElementFields";
import { Icon } from "./icons";
import { Button, Panel, Segmented } from "./ui";

/** The M2's print head is 48 mm across; anything wider is cut at both edges. */
const HEAD_MM = 48;
export const MAX_ELEMENTS = 30;

const KIND_NAME: Record<LabelElement["kind"], string> = { text: "Text", image: "Image", ornament: "Ornament", qr: "QR code", barcode: "Barcode" };

function newElement(kind: LabelElement["kind"], images: Asset[]): LabelElement {
  const id = crypto.randomUUID();
  switch (kind) {
    case "text":
      return { kind, id, text: "Text", fontId: null, sizePt: 8, minSizePt: 8, letterSpacing: 0, caps: false, align: "center", maxLines: 1, gapMm: 2 };
    case "image":
      return { kind, id, assetId: images[0]?.id ?? "", widthMm: 15, dither: true, gapMm: 2 };
    case "ornament":
      return { kind, id, style: "wave", widthMm: 18, strokeMm: 0.3, gapMm: 2 };
    default:
      return { kind, id, content: "{code}", sizeMm: kind === "qr" ? 12 : 30, gapMm: 2 };
  }
}

/** What an element is called in the list: a text line by its own text, its fields by name. */
function elementLabel(el: LabelElement): string {
  return el.kind === "text" ? sayFields(el.text).trim() || "Empty text" : KIND_NAME[el.kind];
}

export type EditorTab = "items" | "paper";
const TABS: Record<EditorTab, string> = { items: "Item", paper: "Whole label" };

const KIND_ICON: Record<LabelElement["kind"], string> = {
  text: "M5 7V4h14v3M12 4v16M9 20h6",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5",
  ornament: "M3 12c1.5-4 4.5-4 6 0s4.5 4 6 0 4.5-4 6 0",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z",
  barcode: "M4 5v14M7 5v14M11 5v14M13 5v14M17 5v14M20 5v14",
};
const KindIcon = ({ kind }: { kind: LabelElement["kind"] }) => (
  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden><path d={KIND_ICON[kind]} /></svg>
);

export function LabelEditor({
  template,
  onChange,
  assets,
  issues,
  selected,
  onSelect,
  onRemove,
  onDuplicate,
  alignTo,
  onAlignTo,
  tab,
  onTab,
  canvas,
}: {
  template: LabelTemplate;
  onChange: (t: LabelTemplate) => void;
  assets: Asset[];
  issues: LayoutIssue[];
  /** The items being worked on, at least one unless the label is empty; the last one's settings are shown. */
  selected: string[];
  onSelect: (ids: string[]) => void;
  onRemove: (ids: string[]) => void;
  onDuplicate: (ids: string[]) => void;
  alignTo: AlignTo;
  onAlignTo: (to: AlignTo) => void;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  /** The label itself: between the lists, and in view while they scroll. */
  canvas: ReactNode;
}) {
  const { paper, layout } = template;
  const images = assets.filter((a) => a.kind === "image");
  const setPaper = (p: Partial<Paper>) => onChange({ ...template, paper: { ...paper, ...p } });
  const setLayout = (l: Partial<Layout>) => onChange({ ...template, layout: { ...layout, ...l } });
  const setElements = (elements: LabelElement[]) => setLayout({ elements });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= layout.elements.length || from === to) return;
    const next = [...layout.elements];
    next.splice(to, 0, next.splice(from, 1)[0]);
    setElements(next);
  };
  const flagged = new Set(issues.map((i) => i.elementId));
  const sel = layout.elements.find((e) => e.id === selected.at(-1)) ?? null;
  const several = selected.length > 1;
  /** On, a tap adds to the selection, for screens with no Shift key. */
  const [picking, setPicking] = useState(false);
  const choose = (id: string, more: boolean) => {
    if (!more) return onSelect([id]);
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    if (next.length) onSelect(next);
  };
  const at = sel ? layout.elements.indexOf(sel) : -1;
  const add = (el: LabelElement) => {
    setElements([...layout.elements, el]);
    onSelect([el.id]);
  };
  const replace = (next: LabelElement) => setElements(layout.elements.map((x) => (x.id === next.id ? next : x)));

  const preset = PAPER_PRESETS.some((p) => p.key === paper.preset) ? paper.preset : "custom";
  const choosePreset = (key: string) => {
    if (key === "custom") return setPaper({ preset: "custom", target: "niimbot", direction: "top" });
    const p = PAPER_PRESETS.find((x) => x.key === key)!.paper;
    setPaper({ ...p, dpi: paper.dpi, rounded: paper.rounded });
  };

  const full = layout.elements.length >= MAX_ELEMENTS;

  const adds: [string, LabelElement["kind"], () => LabelElement][] = [
    ["Internal name", "text", () => ({ ...(newElement("text", images) as TextEl), text: "{title}", sizePt: 14, maxLines: 2 })],
    ...(Object.keys(KIND_NAME) as LabelElement["kind"][]).map((k): [string, LabelElement["kind"], () => LabelElement] => [KIND_NAME[k], k, () => newElement(k, images)]),
  ];

  return (
    // One column on a phone, the label first; label and settings side by side; then items, label, settings.
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr] xl:grid-cols-[212px_minmax(0,1fr)_300px] xl:grid-rows-1">
      <Panel title="Items" className="lg:col-start-2 lg:row-start-1 xl:col-start-1">
        <div className="space-y-4 px-3 pb-4 pt-1">
          {layout.elements.length === 0 ? (
            <p className="px-1 text-[12px] text-dim">The label is empty. Add the internal name, text, an image or a code.</p>
          ) : (
            <ul className="max-h-72 space-y-0.5 overflow-y-auto" aria-label="Items on the label, top to bottom">
              {layout.elements.map((el) => {
                const active = selected.includes(el.id);
                return (
                  <li key={el.id}>
                    <button
                      type="button"
                      onClick={(e) => choose(el.id, picking || e.shiftKey || e.ctrlKey || e.metaKey)}
                      aria-pressed={active}
                      title={elementLabel(el)}
                      className={`flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] ${active ? "bg-ink-800 font-medium text-bright" : "text-dim hover:bg-ink-850 hover:text-bright"}`}
                    >
                      <KindIcon kind={el.kind} />
                      <span className="min-w-0 flex-1 truncate">{elementLabel(el)}</span>
                      {flagged.has(el.id) && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-danger" title="Needs fixing: see under the label"><span className="sr-only">Needs fixing</span></span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {layout.elements.length > 1 && (
            <label className="hidden w-fit items-center gap-2 px-1 text-[12px] text-dim pointer-coarse:flex">
              <input type="checkbox" className="w-auto" checked={picking} onChange={(e) => setPicking(e.target.checked)} />
              Select several
            </label>
          )}
          <div className="space-y-1 border-t border-ink-700 pt-3" role="group" aria-label="Add to the label">
            <h3 className="px-1 pb-1 text-[12px] text-dim">Add</h3>
            <div className="grid grid-cols-2 gap-1">
              {adds.map(([name, kind, make]) => (
                <button key={name} type="button" disabled={full} onClick={() => add(make())} className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-left text-[12px] text-bright first:col-span-2 hover:bg-ink-800 disabled:opacity-40">
                  <KindIcon kind={kind} />
                  {name}
                </button>
              ))}
            </div>
            {full && <p className="px-1 text-[11px] text-dim">A label holds up to {MAX_ELEMENTS} items.</p>}
          </div>
        </div>
      </Panel>

      <div className="order-first min-w-0 lg:sticky lg:top-3 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 xl:col-start-2 xl:row-span-1">{canvas}</div>

      <Panel title={<Segmented label="Settings for" options={TABS} value={tab} onChange={onTab} />} className="lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-start-1">
        {tab === "items" ? (
          <div className="space-y-4 p-4 pt-2">
            {sel ? (
              <>
                <div className="space-y-2">
                  <h3 className="truncate text-[13.5px] font-semibold text-bright" title={several ? undefined : elementLabel(sel)}>{several ? `${selected.length} items selected` : elementLabel(sel)}</h3>
                  <div className="flex gap-1">
                    {!several && (
                      <>
                        <Button size="sm" onClick={() => move(at, at - 1)} disabled={at === 0} title="Earlier in the list" aria-label={`Put ${KIND_NAME[sel.kind]} ${at + 1} earlier in the list`}><Icon name="up" width={14} height={14} /></Button>
                        <Button size="sm" onClick={() => move(at, at + 1)} disabled={at === layout.elements.length - 1} title="Later in the list" aria-label={`Put ${KIND_NAME[sel.kind]} ${at + 1} later in the list`}><Icon name="down" width={14} height={14} /></Button>
                      </>
                    )}
                    <Button size="sm" disabled={layout.elements.length + selected.length > MAX_ELEMENTS} onClick={() => onDuplicate(selected)}>Duplicate</Button>
                    <Button size="sm" variant="danger" className="ml-auto" onClick={() => onRemove(selected)} aria-label={several ? `Delete ${selected.length} items` : `Delete ${KIND_NAME[sel.kind]} ${at + 1}`}>Delete</Button>
                  </div>
                </div>
                {several ? (
                  <div className="space-y-2 border-t border-ink-700 pt-4">
                    <p className="text-[12px] text-dim">Line up with</p>
                    <Segmented label="Line up with" options={{ each: "Each other", label: "The label" }} value={alignTo} onChange={onAlignTo} />
                    <p className="text-[12px] text-dim">Then use the buttons above the label, or drag the items together.</p>
                  </div>
                ) : (
                  <>
                    <ElementFields key={sel.id} el={sel} assets={assets} onChange={replace} />
                    <PositionFields key={`${sel.id}-position`} el={sel} onChange={replace} />
                  </>
                )}
              </>
            ) : (
              <p className="text-[12px] text-dim">Add an item to change its settings here.</p>
            )}
          </div>
        ) : (
          <div className="space-y-4 p-4 pt-2">
        <div className="grid grid-cols-2 gap-3">
          <Pick label="Paper" value={preset} onChange={choosePreset} className="col-span-2">
            {PAPER_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
            <option value="custom">Custom size (NIIMBOT)</option>
          </Pick>
          {preset === "custom" ? (
            <>
              <Num label="Width" unit="mm" min={5} max={200} value={paper.widthMm} onChange={(widthMm) => setPaper({ widthMm })} />
              <Num label="Height" unit="mm" min={5} max={200} value={paper.heightMm} onChange={(heightMm) => setPaper({ heightMm })} />
            </>
          ) : null}
          <Pick label="Resolution" value={String(paper.dpi)} onChange={(v) => setPaper({ dpi: v === "203" ? 203 : 300 })}>
            <option value="300">300 dpi (M2)</option>
            <option value="203">203 dpi</option>
          </Pick>
          <label className="flex items-center gap-2 self-end pb-1.5 text-[12px] text-bright">
            <input type="checkbox" className="w-auto" checked={paper.rounded} onChange={(e) => setPaper({ rounded: e.target.checked })} />
            Rounded corners
          </label>
          {paper.target === "niimbot" && paper.widthMm > HEAD_MM && (
            <p className="col-span-2 text-[11px] text-warn">
              The M2 prints {HEAD_MM} mm across: on a {paper.widthMm} mm label the outer {Math.round(((paper.widthMm - HEAD_MM) / 2) * 10) / 10} mm on each side won&apos;t print.
            </p>
          )}
        </div>
          <div className="grid grid-cols-2 gap-3 border-t border-ink-700 pt-4">
            <Pick label="Arrangement" value={layout.arrangement} onChange={(v) => setLayout({ arrangement: v === "picture-left" ? "picture-left" : "column" })}>
              <option value="column">One column</option>
              <option value="picture-left">Picture on the left</option>
            </Pick>
            {layout.arrangement === "picture-left" && (
              <Pick label="Picture" value={layout.pictureAssetId ?? ""} onChange={(v) => setLayout({ pictureAssetId: v || null })} flagged={flagged.has("picture")}>
                <option value="">None</option>
                {layout.pictureAssetId && !images.some((a) => a.id === layout.pictureAssetId) && <option value={layout.pictureAssetId}>Missing image</option>}
                {images.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Pick>
            )}
            <Num label="Margin" unit="mm" min={0} max={20} value={layout.marginMm} onChange={(marginMm) => setLayout({ marginMm })} />
            {layout.elements.some((e) => e.kind === "text") && (
              <Pick
                label="Align all text"
                value={sharedTextAlign(layout.elements) ?? ""}
                onChange={(v) => v && setLayout({ elements: alignAllText(layout.elements, v as "left" | "center" | "right") })}
              >
                {!sharedTextAlign(layout.elements) && <option value="">Mixed</option>}
                <option value="left">Left</option>
                <option value="center">Centre</option>
                <option value="right">Right</option>
              </Pick>
            )}
          </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
