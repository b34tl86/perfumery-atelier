import qrcode from "qrcode-generator";
import type { Paper } from "./labelTemplate";

/** 1 = black. Dither is Floyd-Steinberg on a copy of the input. */
export function toMono(gray: Uint8ClampedArray, w: number, h: number, mode: "threshold" | "dither"): Uint8Array {
  const out = new Uint8Array(w * h);
  if (mode === "threshold") {
    for (let i = 0; i < out.length; i++) out[i] = gray[i] < 128 ? 1 : 0;
    return out;
  }
  const px = Float32Array.from(gray);
  const add = (x: number, y: number, e: number) => {
    if (x >= 0 && x < w && y < h) px[y * w + x] += e;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const old = px[y * w + x];
      const v = old < 128 ? 0 : 255;
      out[y * w + x] = v === 0 ? 1 : 0;
      const e = old - v;
      add(x + 1, y, (e * 7) / 16);
      add(x - 1, y + 1, (e * 3) / 16);
      add(x, y + 1, (e * 5) / 16);
      add(x + 1, y + 1, e / 16);
    }
  }
  return out;
}

export function headCrop(widthPx: number, headPx: number): { x: number; width: number } {
  return widthPx > headPx ? { x: Math.floor((widthPx - headPx) / 2), width: headPx } : { x: 0, width: widthPx };
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function paperMismatch(paper: Paper, roll: { widthMm?: number; heightMm?: number } | null): string | null {
  if (!roll) return null;
  const { widthMm: w, heightMm: h } = roll;
  const bad = (w !== undefined && Math.abs(w - paper.widthMm) > 1) || (h !== undefined && Math.abs(h - paper.heightMm) > 1);
  if (!bad) return null;
  const size = w !== undefined && h !== undefined ? `${fmt(w)} × ${fmt(h)} mm` : w !== undefined ? `${fmt(w)} mm wide` : `${fmt(h!)} mm high`;
  return `Loaded roll is ${size}; this template is ${fmt(paper.widthMm)} × ${fmt(paper.heightMm)} mm.`;
}

/** A warning when the template was drawn for another dpi than the printer's: it prints at another size. */
export function dpiMismatch(paper: Paper, printerDpi: number | undefined): string | null {
  if (!printerDpi || printerDpi === paper.dpi) return null;
  return `This template is ${paper.dpi} dpi; your printer prints at ${printerDpi} dpi, so it will come out ${paper.dpi < printerDpi ? "smaller" : "larger"}.`;
}

export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

// Code 128 bar/space widths for values 0..106 (106 = stop, 7 elements).
export const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

/** Code 128 B as modules (true = bar), with 10-module quiet zones. */
export function code128(text: string): boolean[] {
  const values = [...text].map((ch) => {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error(`Code 128 B can't encode "${ch}"`);
    return c - 32;
  });
  const sum = values.reduce((a, v, i) => a + v * (i + 1), 104);
  const codes = [104, ...values, sum % 103, 106];
  const out: boolean[] = Array(10).fill(false);
  for (const code of codes) {
    [...PATTERNS[code]].forEach((w, i) => {
      for (let k = 0; k < Number(w); k++) out.push(i % 2 === 0);
    });
  }
  return out.concat(Array(10).fill(false));
}
