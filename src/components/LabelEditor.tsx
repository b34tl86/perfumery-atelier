"use client";

import type { ReactNode } from "react";
import { FIELD_KEYS, FIELD_NAMES, type FieldKey } from "@/lib/labelFields";
import type { LayoutIssue } from "@/lib/labelLayout";
import { alignAllText, PAPER_PRESETS, sharedTextAlign, type LabelElement, type LabelTemplate, type Layout, type Paper, type TextEl } from "@/lib/labelTemplate";
import { ElementFields, Num, Pick, type Asset } from "./LabelElementFields";
import { Icon } from "./icons";
import { Button, Panel, Segmented } from "./ui";

/** The M2's print head is 48 mm across; anything wider is cut at both edges. */
const HEAD_MM = 48;
const MAX_ELEMENTS = 30;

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

const fieldName = (k: string) => (k === "house" ? FIELD_NAMES.title : FIELD_KEYS.includes(k as FieldKey) ? FIELD_NAMES[k as FieldKey] : `{${k}}`);

/** What an element is called in the list: a text line by its own text, its fields by name. */
function elementLabel(el: LabelElement): string {
  return el.kind === "text" ? el.text.replace(/\{(\w+)\}/g, (_, k: string) => fieldName(k)).trim() || "Empty text" : KIND_NAME[el.kind];
}

export type EditorTab = "items" | "paper";
const TABS: Record<EditorTab, string> = { items: "On the label", paper: "Layout and paper" };

export function LabelEditor({
  template,
  onChange,
  assets,
  issues,
  selectedId,
  onSelect,
  tab,
  onTab,
  canvas,
}: {
  template: LabelTemplate;
  onChange: (t: LabelTemplate) => void;
  assets: Asset[];
  issues: LayoutIssue[];
  /** The element the toolbar edits; the first one when it is not on this label. */
  selectedId: string | null;
  onSelect: (id: string) => void;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  /** The clickable preview: beside the controls, and in view while they scroll. */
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
  const sel = layout.elements.find((e) => e.id === selectedId) ?? layout.elements[0] ?? null;
  const at = sel ? layout.elements.indexOf(sel) : -1;
  const add = (el: LabelElement, index = layout.elements.length) => {
    const next = [...layout.elements];
    next.splice(index, 0, el);
    setElements(next);
    onSelect(el.id);
  };
  const remove = () => {
    if (!sel) return;
    const next = layout.elements.filter((x) => x.id !== sel.id);
    setElements(next);
    const neighbour = next[Math.min(at, next.length - 1)];
    if (neighbour) onSelect(neighbour.id);
  };

  const preset = PAPER_PRESETS.some((p) => p.key === paper.preset) ? paper.preset : "custom";
  const choosePreset = (key: string) => {
    if (key === "custom") return setPaper({ preset: "custom", target: "niimbot", direction: "top" });
    const p = PAPER_PRESETS.find((x) => x.key === key)!.paper;
    setPaper({ ...p, dpi: paper.dpi, rounded: paper.rounded });
  };

  const full = layout.elements.length >= MAX_ELEMENTS;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(320px,26rem)]">
      <div className="min-w-0 lg:sticky lg:top-3">{canvas}</div>

      <Panel title={<Segmented label="Label settings" options={TABS} value={tab} onChange={onTab} />}>
        {tab === "items" ? (
          <div className="space-y-4 p-4">
            {layout.elements.length === 0 ? (
              <p className="text-[12px] text-dim">The label is empty. Add the internal name, text, an image or a code below.</p>
            ) : (
              <ul className="max-h-64 space-y-0.5 overflow-y-auto" aria-label="Items on the label, top to bottom">
                {layout.elements.map((el) => {
                  const active = el.id === sel?.id;
                  return (
                    <li key={el.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(el.id)}
                        aria-pressed={active}
                        className={`flex min-h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-[12.5px] ${active ? "bg-ink-800 font-medium text-bright" : "text-dim hover:text-bright"}`}
                      >
                        <span className="min-w-0 flex-1 truncate">{elementLabel(el)}</span>
                        {flagged.has(el.id) ? (
                          <span className="shrink-0 text-[11px] text-danger">Needs fixing</span>
                        ) : (
                          el.kind === "text" && <span className="shrink-0 text-[11px] font-normal text-dim">Text</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Add to the label">
              <span className="mr-1 text-[12px] text-dim">Add</span>
              <Button size="sm" disabled={full} onClick={() => add({ ...(newElement("text", images) as TextEl), text: "{title}", sizePt: 14, maxLines: 2 })}>Internal name</Button>
              {(Object.keys(KIND_NAME) as LabelElement["kind"][]).map((k) => (
                <Button key={k} size="sm" disabled={full} onClick={() => add(newElement(k, images))}>{KIND_NAME[k]}</Button>
              ))}
            </div>

            {sel && (
              <div className="space-y-3 border-t border-ink-700 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-bright">{elementLabel(sel)}</h3>
                  <span className="flex gap-1">
                    <Button size="sm" onClick={() => move(at, at - 1)} disabled={at === 0} title="Move up" aria-label={`Move ${KIND_NAME[sel.kind]} ${at + 1} up`}><Icon name="up" width={14} height={14} /></Button>
                    <Button size="sm" onClick={() => move(at, at + 1)} disabled={at === layout.elements.length - 1} title="Move down" aria-label={`Move ${KIND_NAME[sel.kind]} ${at + 1} down`}><Icon name="down" width={14} height={14} /></Button>
                    <Button size="sm" disabled={full} onClick={() => add({ ...sel, id: crypto.randomUUID() }, at + 1)}>Duplicate</Button>
                    <Button size="sm" variant="danger" onClick={remove} aria-label={`Delete ${KIND_NAME[sel.kind]} ${at + 1}`}>Delete</Button>
                  </span>
                </div>
                <ElementFields key={sel.id} el={sel} assets={assets} onChange={(next) => setElements(layout.elements.map((x) => (x.id === sel.id ? next : x)))} />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Pick label="Size" value={preset} onChange={choosePreset} className="col-span-2">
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
