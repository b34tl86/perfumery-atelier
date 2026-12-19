/**
 * Client-side canvas renderer: draws the ops the layout engine computed.
 * Used by the preview, the NIIMBOT print and A4/roll PNGs. DOM is only touched
 * inside functions, so importing this in node is safe.
 */
import { brandAssetUrl } from "./brandAssets";
import { code128, qrMatrix, toMono } from "./labelBitmap";
import type { FieldKey } from "./labelFields";
import { FALLBACK_FAMILY, layoutLabel, type DrawOp, type FontSpec, type LayoutIssue } from "./labelLayout";
import type { LabelTemplate } from "./labelTemplate";

const familyOf = (id: string) => `brand-${id}`;
/** Whether each brand font loaded, for the session: a failed one is not fetched again on every edit. */
const fontCache = new Map<string, Promise<boolean>>();

/**
 * Registers each brand font and waits for it. Only the fonts that loaded are
 * returned: the layout reports the others as missing-font, which blocks
 * printing, so a lost font is never silently printed in the fallback.
 */
export async function ensureFonts(fontIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(fontIds)];
  const loaded = await Promise.all(
    ids.map((id) => {
      let p = fontCache.get(id);
      if (!p) {
        p = (async () => {
          const face = await new FontFace(familyOf(id), `url(${brandAssetUrl(id)})`).load();
          document.fonts.add(face);
          return true;
        })().catch(() => false);
        fontCache.set(id, p);
      }
      return p;
    }),
  );
  return Object.fromEntries(ids.filter((_, i) => loaded[i]).map((id) => [id, familyOf(id)]));
}

const cssFont = (f: FontSpec) => `${f.sizePx}px ${f.family === FALLBACK_FAMILY ? "ui-sans-serif, system-ui, sans-serif" : `"${f.family}"`}`;
const setFont = (ctx: CanvasRenderingContext2D, f: FontSpec) => {
  ctx.font = cssFont(f);
  ctx.letterSpacing = `${f.letterSpacingPx}px`;
};

async function loadImage(id: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = brandAssetUrl(id);
    await img.decode();
    return img;
  } catch {
    return null; // omitted: the layout reports missing-image
  }
}

function wave(ctx: CanvasRenderingContext2D, x: number, cy: number, w: number, s: number) {
  ctx.lineWidth = s;
  ctx.beginPath();
  for (let i = 0; i <= w; i++) {
    const py = cy + 2 * s * Math.sin((i / (12 * s)) * 2 * Math.PI);
    if (i === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x + i, py);
  }
  ctx.lineTo(x + w, cy + 2 * s * Math.sin((w / (12 * s)) * 2 * Math.PI));
  ctx.stroke();
}

function drawOp(ctx: CanvasRenderingContext2D, op: DrawOp, imgs: Map<string, HTMLImageElement>) {
  ctx.fillStyle = ctx.strokeStyle = "#000";
  if (op.op === "text") {
    setFont(ctx, op.font);
    ctx.textAlign = op.align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(op.text, op.x, op.y);
  } else if (op.op === "image") {
    const img = imgs.get(op.assetId);
    if (img) ctx.drawImage(img, op.x, op.y, op.w, op.h);
  } else if (op.op === "ornament") {
    const s = op.strokePx;
    if (op.style === "line") ctx.fillRect(op.x, op.y, op.w, s);
    else if (op.style === "dots") {
      for (let cx = op.x + s / 2; cx <= op.x + op.w - s / 2 + 1e-6; cx += 2 * s) {
        ctx.beginPath();
        ctx.arc(cx, op.y + s / 2, s / 2, 0, 2 * Math.PI);
        ctx.fill();
      }
    } else {
      wave(ctx, op.x, op.y + 2.5 * s, op.w, s);
      if (op.style === "double-wave") wave(ctx, op.x, op.y + 5.5 * s, op.w, s);
    }
  } else if (op.op === "qr") {
    const m = qrMatrix(op.content);
    const mod = op.size / m.length >= 1 ? Math.floor(op.size / m.length) : op.size / m.length;
    const ox = op.x + (op.size - mod * m.length) / 2;
    const oy = op.y + (op.size - mod * m.length) / 2;
    m.forEach((row, r) => row.forEach((dark, c) => dark && ctx.fillRect(ox + c * mod, oy + r * mod, mod, mod)));
  } else {
    const m = code128(op.content);
    const mod = op.size / m.length >= 1 ? Math.floor(op.size / m.length) : op.size / m.length;
    const ox = op.x + (op.size - mod * m.length) / 2;
    const h = 0.35 * op.size;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      let j = i;
      while (j < m.length && m[j]) j++;
      ctx.fillRect(ox + i * mod, op.y, (j - i) * mod, h);
      i = j;
    }
  }
}

function toBlackWhite(ctx: CanvasRenderingContext2D, w: number, h: number, ops: DrawOp[]) {
  const data = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * data.data[i * 4] + 0.587 * data.data[i * 4 + 1] + 0.114 * data.data[i * 4 + 2];
  const mono = toMono(gray, w, h, "threshold");
  for (const op of ops) {
    if (op.op !== "image" || !op.dither) continue;
    const x0 = Math.max(0, Math.round(op.x)), y0 = Math.max(0, Math.round(op.y));
    const rw = Math.min(w, Math.round(op.x + op.w)) - x0, rh = Math.min(h, Math.round(op.y + op.h)) - y0;
    if (rw <= 0 || rh <= 0) continue;
    const sub = new Uint8ClampedArray(rw * rh);
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) sub[y * rw + x] = gray[(y0 + y) * w + x0 + x];
    const d = toMono(sub, rw, rh, "dither");
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) mono[(y0 + y) * w + x0 + x] = d[y * rw + x];
  }
  for (let i = 0; i < mono.length; i++) {
    const v = mono[i] ? 0 : 255;
    data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = v;
    data.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
}

type RenderOpts = { template: LabelTemplate; values: Record<FieldKey, string>; mono: boolean };

export async function renderLabel(canvas: HTMLCanvasElement, o: RenderOpts): Promise<{ issues: LayoutIssue[] }> {
  const { template } = o;
  const fontIds = [...new Set(template.layout.elements.flatMap((e) => (e.kind === "text" && e.fontId ? [e.fontId] : [])))];
  const fonts = await ensureFonts(fontIds); // a font that failed is left out: the layout flags it
  const assetIds = [...new Set([
    ...template.layout.elements.flatMap((e) => (e.kind === "image" ? [e.assetId] : [])),
    ...(template.layout.arrangement === "picture-left" && template.layout.pictureAssetId ? [template.layout.pictureAssetId] : []),
  ])];
  const imgs = new Map<string, HTMLImageElement>();
  const images: Record<string, { w: number; h: number }> = {};
  await Promise.all(assetIds.map(async (id) => {
    const img = await loadImage(id);
    if (img) {
      imgs.set(id, img);
      images[id] = { w: img.naturalWidth, h: img.naturalHeight };
    }
  }));

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available");
  const layout = layoutLabel({
    template,
    values: o.values,
    images,
    fonts,
    measure: (text, font) => {
      setFont(ctx, font);
      return ctx.measureText(text).width;
    },
  });
  canvas.width = layout.widthPx; // resets context state
  canvas.height = layout.heightPx;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const op of layout.ops) drawOp(ctx, op, imgs);
  if (o.mono) toBlackWhite(ctx, canvas.width, canvas.height, layout.ops);
  return { issues: layout.issues };
}

export async function labelPng(o: RenderOpts): Promise<string> {
  const canvas = document.createElement("canvas");
  await renderLabel(canvas, o);
  return canvas.toDataURL("image/png");
}
