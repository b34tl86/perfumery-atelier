"use client";

import { useState } from "react";
import type { LayoutIssue } from "@/lib/labelLayout";
import { alignAllText, PAPER_PRESETS, sharedTextAlign, type LabelElement, type LabelTemplate, type Layout, type Paper } from "@/lib/labelTemplate";
import { ElementFields, Num, Pick, type Asset } from "./LabelElementFields";
import { Button, Panel } from "./ui";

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

export function LabelEditor({
  template,
  onChange,
  assets,
  issues,
}: {
  template: LabelTemplate;
  onChange: (t: LabelTemplate) => void;
  assets: Asset[];
  issues: LayoutIssue[];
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
  const [dragging, setDragging] = useState<number | null>(null);
  const flagged = new Set(issues.map((i) => i.elementId));

  const preset = PAPER_PRESETS.some((p) => p.key === paper.preset) ? paper.preset : "custom";
  const choosePreset = (key: string) => {
    if (key === "custom") return setPaper({ preset: "custom", target: "niimbot", direction: "top" });
    const p = PAPER_PRESETS.find((x) => x.key === key)!.paper;
    setPaper({ ...p, dpi: paper.dpi, rounded: paper.rounded });
  };

  return (
    <div className="min-w-0 space-y-3">
      <Panel title="Paper">
        <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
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
          ) : (
            <div className="col-span-2" />
          )}
          <Pick label="Resolution" value={String(paper.dpi)} onChange={(v) => setPaper({ dpi: v === "203" ? 203 : 300 })}>
            <option value="300">300 dpi (M2)</option>
            <option value="203">203 dpi</option>
          </Pick>
          <label className="flex items-center gap-2 self-end pb-1.5 text-[12px] text-bright">
            <input type="checkbox" className="w-auto" checked={paper.rounded} onChange={(e) => setPaper({ rounded: e.target.checked })} />
            Rounded corners
          </label>
          {paper.target === "niimbot" && paper.widthMm > HEAD_MM && (
            <p className="col-span-2 text-[11px] text-warn md:col-span-4">
              The M2 prints {HEAD_MM} mm across: on a {paper.widthMm} mm label the outer {Math.round(((paper.widthMm - HEAD_MM) / 2) * 10) / 10} mm on each side won&apos;t print.
            </p>
          )}
        </div>
      </Panel>

      <Panel title="Layout">
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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

          <ol className="space-y-2">
            {layout.elements.map((el, i) => (
              <li
                key={el.id}
                onDragOver={(e) => dragging !== null && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging !== null) move(dragging, i);
                  setDragging(null);
                }}
                className={`rounded-md border p-3 ${flagged.has(el.id) ? "border-danger" : "border-ink-700"} ${dragging === i ? "opacity-50" : ""}`}
              >
                <div className="mb-2 flex items-center gap-2">
                  <span
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(i);
                    }}
                    onDragEnd={() => setDragging(null)}
                    className="cursor-grab select-none px-1 text-[14px] text-mute"
                    title="Drag to reorder"
                    aria-hidden
                  >
                    ⠿
                  </span>
                  <span className="text-[12px] font-semibold text-bright">{KIND_NAME[el.kind]}</span>
                  {flagged.has(el.id) && <span className="text-[11px] text-danger">see the preview</span>}
                  <span className="ml-auto flex gap-1">
                    <Button size="sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${KIND_NAME[el.kind]} ${i + 1} up`}>↑</Button>
                    <Button size="sm" onClick={() => move(i, i + 1)} disabled={i === layout.elements.length - 1} aria-label={`Move ${KIND_NAME[el.kind]} ${i + 1} down`}>↓</Button>
                    <Button size="sm" variant="danger" onClick={() => setElements(layout.elements.filter((x) => x.id !== el.id))} aria-label={`Delete ${KIND_NAME[el.kind]} ${i + 1}`}>
                      Delete
                    </Button>
                  </span>
                </div>
                <ElementFields el={el} assets={assets} onChange={(next) => setElements(layout.elements.map((x) => (x.id === el.id ? next : x)))} />
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-dim">Add</span>
            {(Object.keys(KIND_NAME) as LabelElement["kind"][]).map((k) => (
              <Button key={k} size="sm" disabled={layout.elements.length >= MAX_ELEMENTS} onClick={() => setElements([...layout.elements, newElement(k, images)])}>
                + {KIND_NAME[k]}
              </Button>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
