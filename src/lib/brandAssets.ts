/** URL the asset route serves an uploaded brand font or image from. */
export const brandAssetUrl = (id: string): string => `/api/brand/${encodeURIComponent(id)}`;

import type { Layout } from "./labelTemplate";

const MB = 1024 * 1024;
const FONT_MIME: Record<string, string> = { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" };
const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml" };

/** What an upload is, from its extension, and whether it is small enough. The browser's own idea of the type is never trusted. */
export function checkBrandAsset(f: { name: string; size: number }):
  | { ok: true; kind: "font" | "image"; mime: string }
  | { ok: false; error: string } {
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  if (FONT_MIME[ext]) {
    if (f.size > 2 * MB) return { ok: false, error: "That font is too large. Fonts can be up to 2 MB." };
    return { ok: true, kind: "font", mime: FONT_MIME[ext] };
  }
  if (IMAGE_MIME[ext]) {
    if (f.size > 1 * MB) return { ok: false, error: "That image is too large. Images can be up to 1 MB." };
    return { ok: true, kind: "image", mime: IMAGE_MIME[ext] };
  }
  return { ok: false, error: "Upload a font (TTF, OTF, WOFF, WOFF2) or an image (PNG, JPG, SVG)." };
}

/** Who still uses an asset: template names, then the print settings. */
export function assetUsage(
  assetId: string,
  templates: { name: string; layout: Layout }[],
  settings: { printFontId: string | null; printLogoId: string | null },
): string[] {
  const used = templates
    .filter(({ layout: l }) =>
      l.pictureAssetId === assetId ||
      l.elements.some((e) => (e.kind === "image" && e.assetId === assetId) || (e.kind === "text" && e.fontId === assetId)),
    )
    .map((t) => t.name);
  if (settings.printFontId === assetId) used.push("Print font");
  if (settings.printLogoId === assetId) used.push("Print logo");
  return used;
}

/** An uploaded SVG is served from the app's own origin, so it is locked down: opening it cannot run script. */
export function brandHeaders(mime: string): Record<string, string> {
  return {
    "Content-Type": mime,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
  };
}

/** The print font and logo as absolute URLs, for a print window that is a separate document. */
export function printBrand(p: { printFontId: string | null; printLogoId: string | null }, origin: string) {
  return {
    fontUrl: p.printFontId ? origin + brandAssetUrl(p.printFontId) : undefined,
    logoUrl: p.printLogoId ? origin + brandAssetUrl(p.printLogoId) : undefined,
  };
}

/** A URL made safe inside CSS url("...") in a <style> block. */
export const cssUrl = (u: string): string => u.replace(/["'\\()<>\s]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"));

/** A URL made safe inside an HTML attribute. */
export const attrUrl = (u: string): string => u.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Prints once the brand font has loaded, or after 3 s so a failed font never stops the print. */
export const PRINT_AFTER_FONT_SCRIPT = `<script>window.addEventListener("load", () => { window.focus(); const go = () => window.print(); Promise.race([document.fonts.load('12px "Atelier Print"'), new Promise((r) => setTimeout(r, 3000))]).then(go, go); });<\\/script>`;
