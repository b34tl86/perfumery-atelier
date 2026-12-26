"use client";

import { useMemo, useRef, useState } from "react";
import type { FieldKey } from "@/lib/labelFields";
import { alignItems, around, snapTo, spaceEvenly, type AlignHow, type AlignTo, type Guide } from "@/lib/labelAlign";
import type { ElementBox, LayoutIssue } from "@/lib/labelLayout";
import { moveTo, type LabelElement, type LabelTemplate } from "@/lib/labelTemplate";
import { LabelPreview, type AssetInfo, type DrawnLabel } from "./LabelPreview";

const ALIGN: { how: AlignHow; name: string; d: string }[] = [
  { how: "left", name: "Left", d: "M4 3v18M8 7h12v3H8zM8 14h7v3H8z" },
  { how: "center", name: "Centre", d: "M12 3v4M12 10v4M12 17v4M5 7h14v3H5zM8 14h8v3H8z" },
  { how: "right", name: "Right", d: "M20 3v18M4 7h12v3H4zM9 14h7v3H9z" },
  { how: "top", name: "Top", d: "M3 4h18M7 8v12h3V8zM14 8v7h3V8z" },
  { how: "middle", name: "Middle", d: "M3 12h4M10 12h4M17 12h4M7 5v14h3V5zM14 8v8h3V8z" },
  { how: "bottom", name: "Bottom", d: "M3 20h18M7 4v12h3V4zM14 9v7h3V9z" },
];
const SPACE = [
  { axis: "x" as const, name: "Space evenly across", d: "M4 3v18M20 3v18M10 7h4v10h-4z" },
  { axis: "y" as const, name: "Space evenly down", d: "M3 4h18M3 20h18M7 10h10v4H7z" },
];

function Tool({ name, d, disabled, onClick }: { name: string; d: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={name} aria-label={name} disabled={disabled} onClick={onClick} className="grid h-9 w-8 place-items-center rounded-lg sm:w-9 text-dim hover:bg-ink-800 hover:text-bright disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-dim">
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
    </button>
  );
}

const half = (n: number) => Math.round(n * 2) / 2;

/** An item drawn `ratio` times as large, inside the sizes its own fields allow. */
function resized(el: LabelElement, box: ElementBox, ratio: number): LabelElement {
  const size = (n: number, min: number, max = 200) => Math.min(max, Math.max(min, half(n * ratio)));
  if (el.kind === "text") {
    const sizePt = size(box.pt ?? el.sizePt, 2, 96);
    return { ...el, sizePt, minSizePt: Math.min(el.minSizePt, sizePt) };
  }
  return el.kind === "image" || el.kind === "ornament" ? { ...el, widthMm: size(el.widthMm, 1) } : { ...el, sizeMm: size(el.sizeMm, 3) };
}

type Edit = (elements: LabelElement[], typing?: boolean) => void;
type Live = { elements: LabelElement[]; guides: Guide[] };

/** The label as something to work on: select, drag, resize and line up. Each action is handed on once, when it ends. */
export function LabelCanvas({ template, values, assets, onIssues, selected, alignTo, onSelect, onElements, onRemove, onDuplicate }: {
  template: LabelTemplate;
  values: Record<FieldKey, string>;
  assets: AssetInfo[];
  onIssues: (issues: LayoutIssue[], error: string | null) => void;
  selected: string[];
  /** What several items line up with; one always lines up with the label. */
  alignTo: AlignTo;
  onSelect: (ids: string[]) => void;
  /** `typing`: small repeated steps, such as arrow keys, that undo takes back together. */
  onElements: Edit;
  onRemove: (ids: string[]) => void;
  onDuplicate: (ids: string[]) => void;
}) {
  const [live, setLive] = useState<Live | null>(null);
  const [drawn, setDrawn] = useState<DrawnLabel | null>(null);
  const shown = useMemo(() => (live ? { ...template, layout: { ...template.layout, elements: live.elements } } : template), [template, live]);
  const { elements } = template.layout;
  const placed = drawn && { elements, boxes: drawn.boxes, area: drawn.area, pxPerMm: template.paper.dpi / 25.4 };
  const against = selected.length > 1 ? alignTo : "label";

  return (
    <div className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3" role="toolbar" aria-label="Align and space">
        <span className="flex">
          {ALIGN.map((a) => (
            <Tool key={a.how} d={a.d} name={`${a.name}, ${against === "label" ? "on the label" : "with each other"}`} disabled={!placed || !selected.length} onClick={() => placed && onElements(alignItems(placed, selected, a.how, against))} />
          ))}
        </span>
        <span className="flex border-l border-ink-700 pl-2 sm:pl-3">
          {SPACE.map((s) => (
            <Tool key={s.axis} d={s.d} name={selected.length < 3 ? `${s.name}: select three or more items` : s.name} disabled={!placed || selected.length < 3} onClick={() => placed && onElements(spaceEvenly(placed, selected, s.axis))} />
          ))}
        </span>
      </div>
      <LabelPreview
        template={shown}
        values={values}
        assets={assets}
        onIssues={onIssues}
        stage
        onDrawn={setDrawn}
        overlay={drawn && <Stage drawn={drawn} template={template} live={live} setLive={setLive} selected={selected} onSelect={onSelect} onElements={onElements} onRemove={onRemove} onDuplicate={onDuplicate} />}
      />
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[11.5px] text-dim">
        <span className="num">{template.paper.widthMm} × {template.paper.heightMm} mm</span>
        <span>Drag to move, or use the arrow keys<span className="pointer-coarse:hidden">. Shift-click selects several</span></span>
      </div>
    </div>
  );
}

type Grab = { px: number; py: number; boxes: ElementBox[]; ids: string[]; clicked: string; resize?: { box: ElementBox; from: number }; started: boolean };

function Stage({ drawn, template, live, setLive, selected, onSelect, onElements, onRemove, onDuplicate }: {
  drawn: DrawnLabel;
  template: LabelTemplate;
  live: Live | null;
  setLive: (l: Live | null) => void;
  selected: string[];
  onSelect: (ids: string[]) => void;
  onElements: Edit;
  onRemove: (ids: string[]) => void;
  onDuplicate: (ids: string[]) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const { elements } = template.layout;
  const pxPerMm = template.paper.dpi / 25.4;
  /** Label px for one screen px. */
  const scale = () => drawn.widthPx / stage.current!.getBoundingClientRect().width;
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;

  /** The fixed side of an item as it grows: text keeps the side it is aligned to, the rest its middle. */
  const fixedX = (box: ElementBox) => {
    const el = elements.find((e) => e.id === box.id);
    const align = el?.kind === "text" ? el.align : "center";
    return align === "left" ? box.x : align === "right" ? box.x + box.w : box.x + box.w / 2;
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    const k = scale();
    const rect = stage.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left) * k;
    const y = (e.clientY - rect.top) * k;
    const start = { px: e.clientX, py: e.clientY, boxes: drawn.boxes, started: false };
    const corner = drawn.boxes.find((b) => b.id === target.dataset.resize);
    if (corner) {
      grab.current = { ...start, ids: [corner.id], clicked: corner.id, resize: { box: corner, from: Math.max(1, Math.abs(x - fixedX(corner))) } };
      stage.current!.setPointerCapture(e.pointerId);
      return;
    }
    const gap = (at: number, from: number, size: number) => Math.max(from - at, at - from - size, 0);
    const dist = (b: ElementBox) => Math.hypot(gap(x, b.x, b.w), gap(y, b.y, b.h));
    const hit = drawn.boxes.reduce<ElementBox | null>((best, b) => (!best || dist(b) <= dist(best) ? b : best), null);
    if (!hit || dist(hit) > 3 * pxPerMm) return;
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      const next = selected.includes(hit.id) ? selected.filter((id) => id !== hit.id) : [...selected, hit.id];
      if (next.length) onSelect(next);
      return;
    }
    const ids = selected.includes(hit.id) ? selected : [hit.id];
    onSelect(ids);
    // A finger scrolls the page unless it starts on an item already selected.
    if (e.pointerType === "touch" && !target.dataset.item) return;
    grab.current = { ...start, ids, clicked: hit.id };
    stage.current!.setPointerCapture(e.pointerId);
  };

  const pull = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    if (!g.started && Math.hypot(e.clientX - g.px, e.clientY - g.py) < 4) return; // a click, not a drag
    g.started = true;
    const k = scale();
    if (g.resize) {
      const { box, from } = g.resize;
      const x = (e.clientX - stage.current!.getBoundingClientRect().left) * k;
      const ratio = Math.abs(x - fixedX(box)) / from;
      setLive({ elements: elements.map((el) => (el.id === box.id ? resized(el, box, ratio) : el)), guides: [] });
      return;
    }
    const dx = (e.clientX - g.px) * k;
    const dy = (e.clientY - g.py) * k;
    const from = around(g.boxes.filter((b) => g.ids.includes(b.id)));
    // Alt moves freely, without catching on the lines.
    const snap = e.altKey
      ? { dx: null, dy: null, guides: [] }
      : snapTo({ ...from, x: from.x + dx, y: from.y + dy }, g.boxes.filter((b) => !g.ids.includes(b.id) && b.h > 0), drawn.area, 6 * k);
    const xMm = snap.dx === null ? half(dx / pxPerMm) : (dx + snap.dx) / pxPerMm;
    const yMm = snap.dy === null ? half(dy / pxPerMm) : (dy + snap.dy) / pxPerMm;
    setLive({ elements: elements.map((el) => (g.ids.includes(el.id) ? moveTo(el, (el.xMm ?? 0) + xMm, (el.yMm ?? 0) + yMm) : el)), guides: snap.guides });
  };

  const drop = (keep: boolean) => {
    const g = grab.current;
    grab.current = null;
    if (live && keep) onElements(live.elements);
    else if (g && keep && !g.started && !g.resize) onSelect([g.clicked]);
    setLive(null);
  };

  const keys = (e: React.KeyboardEvent) => {
    if (e.altKey) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir && !ctrl) {
      const mm = e.shiftKey ? 2 : 0.5;
      onElements(elements.map((el) => (selected.includes(el.id) ? moveTo(el, (el.xMm ?? 0) + dir[0] * mm, (el.yMm ?? 0) + dir[1] * mm) : el)), true);
    } else if (!ctrl && (e.key === "Delete" || e.key === "Backspace")) onRemove(selected);
    else if (ctrl && e.key.toLowerCase() === "d") onDuplicate(selected);
    else if (ctrl && e.key.toLowerCase() === "a") onSelect(elements.map((el) => el.id));
    else if (e.key === "Escape" && live) drop(false);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={stage}
      role="application"
      tabIndex={0}
      aria-label="Label editor. Arrow keys move the selected items, Delete removes them, Control D duplicates them."
      onPointerDown={down}
      onPointerMove={pull}
      onPointerUp={() => drop(true)}
      onPointerCancel={() => drop(false)}
      onKeyDown={keys}
      className="absolute inset-0 cursor-default select-none"
    >
      {drawn.boxes.map((b) => {
        const on = selected.includes(b.id);
        const right = elements.some((e) => e.id === b.id && e.kind === "text" && e.align === "right");
        return (
          <div
            key={b.id}
            data-item={on ? b.id : undefined}
            className={`absolute rounded-[2px] outline-offset-2 ${on ? "touch-none cursor-move outline-1 outline-[#2563eb]" : "hover:outline-1 hover:outline-dashed hover:outline-[#2563eb]"}`}
            style={{ left: pct(b.x, drawn.widthPx), width: pct(b.w, drawn.widthPx), top: pct(b.y, drawn.heightPx), height: pct(Math.max(b.h, drawn.heightPx * 0.01), drawn.heightPx) }}
          >
            {on && selected.length === 1 && b.h > 0 && (
              <span
                data-resize={b.id}
                title="Drag to resize"
                className={`absolute -bottom-2 h-3 w-3 touch-none rounded-[2px] border border-[#2563eb] bg-white before:absolute before:-inset-2 before:content-[''] ${right ? "-left-2 cursor-nesw-resize" : "-right-2 cursor-nwse-resize"}`}
              />
            )}
          </div>
        );
      })}
      {live?.guides.map((g) => (
        <div
          key={g.axis}
          aria-hidden
          className={`pointer-events-none absolute bg-[#db2777] ${g.axis === "x" ? "inset-y-0 w-px" : "inset-x-0 h-px"}`}
          style={g.axis === "x" ? { left: pct(g.at, drawn.widthPx) } : { top: pct(g.at, drawn.heightPx) }}
        />
      ))}
    </div>
  );
}
