import { qrMatrix } from "./labelBitmap";

const QUIET = 4;

/** A QR code as an SVG drawing: dark squares on white, with the empty edge scanners need. */
export function qrSvg(text: string): string {
  const rows = qrMatrix(text);
  const size = rows.length + QUIET * 2;
  const squares = rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET} ${y + QUIET}h1v1h-1z` : "")))
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${squares}"/></svg>`;
}
