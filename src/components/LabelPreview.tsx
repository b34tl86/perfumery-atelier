"use client";

import { useEffect, useRef, useState } from "react";
import type { FieldKey } from "@/lib/labelFields";
import type { ElementBox, LayoutIssue } from "@/lib/labelLayout";
import { renderLabel } from "@/lib/labelRender";
import type { LabelTemplate } from "@/lib/labelTemplate";

export type AssetInfo = { id: string; kind: string; name: string };

/** What an element is called in a message: its own text for a text line. */
function elementName(t: LabelTemplate, id: string): string {
  if (id === "picture") return "The picture";
  const el = t.layout.elements.find((e) => e.id === id);
  if (!el) return "An element";
  if (el.kind === "text") return `'${el.text}'`;
  return { image: "The image", ornament: "The ornament", qr: "The QR code", barcode: "The barcode" }[el.kind];
}

/** A layout issue in plain words, with what to do about it. */
export function issueText(issue: LayoutIssue, t: LabelTemplate): string {
  const what = elementName(t, issue.elementId);
  switch (issue.kind) {
    case "overflow":
      if (issue.detail.startsWith("the label is too short")) return `The label is too short for everything from ${what.replace(/^(The|An) /, (m) => m.toLowerCase())} down — lower sizes, reduce gaps or remove something`;
      if (t.layout.elements.find((e) => e.id === issue.elementId)?.kind === "text") return `${what} doesn't fit — shorten it, lower the size or allow more lines`;
      return `${what} is wider than the label — make it smaller`;
    case "missing-image":
      return `${what} uses an image that is no longer in the brand library — choose another`;
    case "missing-font":
      return `${what} uses a font that could not be loaded — it may have been removed from the brand library; choose another or reload the page`;
    case "unknown-field":
      return `${what} has an unknown field ${issue.detail.split(", ").map((k) => `{${k}}`).join(", ")} — use Insert field`;
    case "bad-code":
      return `${what}: ${issue.detail}`;
  }
}

/** renderLabel's rejection in plain words: a font id becomes the font's name. */
export function renderErrorText(err: unknown, assets: AssetInfo[]): string {
  const msg = err instanceof Error ? err.message : String(err);
  const font = /^Font (.+) could not be loaded$/.exec(msg);
  if (!font) return `The preview could not be drawn: ${msg}`;
  const asset = assets.find((a) => a.id === font[1]);
  return asset ? `The font '${asset.name}' could not be loaded` : "A text line uses a font that is no longer in the brand library — choose another";
}

/**
 * The label as it will print, drawn by the printing renderer at the paper's
 * dpi and scaled down by CSS. NIIMBOT papers are shown in black and white,
 * as the thermal printer will produce them.
 */
export function LabelPreview({
  template,
  values,
  assets,
  compact = false,
  onIssues,
  selectedId,
  onSelect,
}: {
  template: LabelTemplate;
  values: Record<FieldKey, string>;
  assets: AssetInfo[];
  /** A thumbnail: small, no messages. */
  compact?: boolean;
  /** Told the issues after every render, so the editor can mark elements. */
  onIssues?: (issues: LayoutIssue[], error: string | null) => void;
  /** The element outlined in the preview. */
  selectedId?: string | null;
  /** Given: a click on the preview selects the element nearest it. */
  onSelect?: (id: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [issues, setIssues] = useState<LayoutIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [bands, setBands] = useState<{ boxes: ElementBox[]; heightPx: number }>({ boxes: [], heightPx: 1 });
  /** Kept through a failed render, so the editor's red outlines don't vanish with it. */
  const lastIssues = useRef<LayoutIssue[]>([]);
  /** The template lastIssues belong to: starter templates share element ids, so another's must not mark this one. */
  const shownId = useRef(template.id);
  const report = useRef(onIssues);
  useEffect(() => {
    report.current = onIssues;
  });

  useEffect(() => {
    if (shownId.current !== template.id) {
      shownId.current = template.id;
      lastIssues.current = [];
    }
    let stale = false;
    // Drawn off-screen and copied, so a slower earlier render can never paint over a newer one.
    const off = document.createElement("canvas");
    renderLabel(off, { template, values, mono: template.paper.target === "niimbot" })
      .then((r) => {
        if (stale || !canvas.current) return;
        canvas.current.width = off.width;
        canvas.current.height = off.height;
        canvas.current.getContext("2d")?.drawImage(off, 0, 0);
        lastIssues.current = r.issues;
        setIssues(r.issues);
        setBands({ boxes: r.boxes, heightPx: r.heightPx });
        setError(null);
        report.current?.(r.issues, null);
      })
      .catch((err) => {
        if (stale) return;
        const text = renderErrorText(err, assets);
        // The last good label would pass for this one: blank the canvas instead.
        const c = canvas.current;
        c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
        setError(text);
        report.current?.(lastIssues.current, text);
      });
    return () => {
      stale = true;
    };
  }, [template, values, assets]);

  const { widthMm, heightMm, rounded } = template.paper;
  const selected = bands.boxes.find((b) => b.id === selectedId);
  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelect || !bands.boxes.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - rect.top) / rect.height) * bands.heightPx;
    const dist = (b: ElementBox) => (y < b.y ? b.y - y : y > b.y + b.h ? y - b.y - b.h : 0);
    onSelect(bands.boxes.reduce((best, b) => (dist(b) < dist(best) ? b : best)).id);
  };
  return (
    <div className={compact ? "" : "space-y-2"}>
      <div className="relative mx-auto w-fit max-w-full">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Preview of ${template.name}, ${widthMm} x ${heightMm} mm`}
          onClick={pick}
          className={`block border border-ink-600 bg-ink-950 ${rounded ? "rounded-lg" : ""} ${onSelect ? "cursor-pointer" : ""}`}
          style={{ aspectRatio: `${widthMm} / ${heightMm}`, width: "auto", height: "auto", maxWidth: "100%", maxHeight: compact ? 56 : 420 }}
        />
        {selected && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 rounded-sm border border-dashed border-jade"
            style={{ top: `${(selected.y / bands.heightPx) * 100}%`, height: `${Math.max(selected.h / bands.heightPx, 0.01) * 100}%` }}
          />
        )}
      </div>
      {!compact && (error || issues.length > 0) && (
        <ul className="space-y-1 text-[11px] leading-snug text-danger" role="alert">
          {error && <li>{error}</li>}
          {issues.map((i, k) => (
            <li key={k}>{issueText(i, template)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
