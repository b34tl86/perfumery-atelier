/**
 * Direct printing to a NIIMBOT label printer over Web Bluetooth or Web Serial,
 * following NiimBlue's print sequence. The library is loaded on first use in
 * the browser only: nothing here touches it on the server.
 */
import type { EncodedImage, NiimbotAbstractClient } from "@mmote/niimbluelib";
import { headCrop } from "./labelBitmap";

export type PrinterInfo = {
  model: string;
  /** Dots per inch of the print head, when the library knows the model. */
  dpi?: number;
  densityMin: number;
  densityMax: number;
  densityDefault: number;
  labelTypes: { value: number; label: string }[];
  /** The loaded roll, from its tag. `labelType` is the roll's own type. */
  roll: { widthMm?: number; heightMm?: number; remaining?: number; labelType?: number } | null;
};

type Lib = typeof import("@mmote/niimbluelib");

/** One connection for the session, so the next batch prints without reconnecting. */
let lib: Lib | null = null;
let client: NiimbotAbstractClient | null = null;

export const directPrintSupported = (): boolean =>
  typeof navigator !== "undefined" && ("bluetooth" in navigator || "serial" in navigator);

/** The library's LabelType names in plain words. */
const LABEL_TYPE_WORDS: Record<string, string> = {
  WithGaps: "With gaps",
  Black: "Black mark",
  Continuous: "Continuous",
  Perforated: "Perforated",
  Transparent: "Transparent",
  PvcTag: "PVC tag",
  BlackMarkGap: "Black mark with gaps",
  HeatShrinkTube: "Heat-shrink tube",
};

function info(l: Lib, c: NiimbotAbstractClient): PrinterInfo {
  const meta = c.getModelMetadata();
  const { labelRfidInfo: tag, paperInfo: paper } = c.getRfidInfo();
  return {
    model: meta?.model ?? "NIIMBOT",
    dpi: meta?.dpi,
    densityMin: meta?.densityMin ?? 1,
    densityMax: meta?.densityMax ?? 5,
    densityDefault: meta?.densityDefault ?? 3,
    labelTypes: (meta?.paperTypes ?? [l.LabelType.WithGaps]).map((v) => {
      const name = l.LabelType[v] ?? String(v);
      return { value: v, label: LABEL_TYPE_WORDS[name] ?? name };
    }),
    roll: tag?.tagPresent
      ? {
          widthMm: paper?.paperWidth,
          heightMm: paper?.paperHeight,
          remaining: tag.allPaper > 0 ? Math.max(0, tag.allPaper - tag.usedPaper) : undefined,
          labelType: tag.consumablesType || paper?.paperType,
        }
      : null,
  };
}

/** The connected printer, or null. Synchronous, so a dialog can show it as it opens. */
export function currentPrinter(): PrinterInfo | null {
  return lib && client?.isConnected() ? info(lib, client) : null;
}

export async function connectPrinter(via: "bluetooth" | "serial"): Promise<PrinterInfo> {
  if (!(via in navigator)) throw new Error("Direct printing needs Chrome or Edge");
  const l = (lib ??= await import("@mmote/niimbluelib"));
  if (client?.isConnected() && client.getType() === via) return info(l, client);
  await client?.disconnect().catch(() => {});
  client = l.instantiateClient(via);
  try {
    await client.connect(); // also reads the printer's model and the roll's tag
  } catch (e) {
    client = null;
    const err = e as { name?: string; message?: string } | null;
    // The browser's chooser closed without a pick (Bluetooth and USB alike).
    if (err?.name === "NotFoundError") throw new Error("No printer was chosen.");
    throw new Error(`The printer could not be connected — check it is on and close by. (${err?.message ?? String(e)})`);
  }
  return info(l, client);
}

// The library's PrinterErrorCode values that a person at the bench can act on.
const PRINTER_ERRORS: Record<number, string> = {
  1: "The printer's cover is open — close it and print again.", // CoverOpen
  2: "The printer has no labels — load a roll and print again.", // LackPaper
  3: "The printer's battery is low — charge it and print again.", // LowBattery
  4: "The printer's battery has a fault — plug it in and print again.", // BatteryException
  5: "Printing was cancelled on the printer.", // UserCancel
  7: "The printer is too hot — let it cool for a minute and print again.", // Overheat
  8: "The printer ran out of labels — load a roll and print again.", // PaperOutException
  9: "The printer is busy — wait a moment and print again.", // PrinterBusy
  16: "The printer doesn't recognise the loaded labels — check the roll.", // WrongPaper
  23: "The printer disconnected — connect it again and print.", // Disconnect
};

const CANCELLED = "Printing was cancelled.";

/** A print error as a sentence. */
function plainError(e: unknown, connected: boolean): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === CANCELLED) return msg;
  const code = (e as { reasonId?: number } | null)?.reasonId;
  if (code && PRINTER_ERRORS[code]) return PRINTER_ERRORS[code];
  if (!connected || /closed|disconnect|gatt|network/i.test(msg)) return "The printer disconnected — connect it again and print.";
  if (/timeout/i.test(msg)) return "The printer stopped answering — check it is on and close by, then print again.";
  return `The printer reported a problem: ${msg}`;
}

type PrintOpts = {
  copies: number;
  density: number;
  labelType: number;
  onProgress: (page: number, total: number) => void;
  signal: AbortSignal;
};

/** The canvas cut to the print head's width, centred, as the printer would clip it anyway. */
function cropToHead(canvas: HTMLCanvasElement, direction: "top" | "left", headPx: number | undefined): HTMLCanvasElement {
  const across = direction === "top" ? canvas.width : canvas.height;
  const crop = headCrop(across, headPx ?? across);
  if (crop.width === across) return canvas;
  const out = document.createElement("canvas");
  out.width = direction === "top" ? crop.width : canvas.width;
  out.height = direction === "top" ? canvas.height : crop.width;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, direction === "top" ? -crop.x : 0, direction === "top" ? 0 : -crop.x);
  return out;
}

export async function printCanvas(canvas: HTMLCanvasElement, o: PrintOpts): Promise<void> {
  if (!lib || !client?.isConnected()) throw new Error("The printer is not connected — connect it and print again.");
  const meta = client.getModelMetadata();
  const direction = meta?.printDirection ?? "top";
  const encoded = lib.ImageEncoder.encodeCanvas(cropToHead(canvas, direction, meta?.printheadPixels), lib.PageColorType.SingleColor, direction);
  await runPrint(client, encoded, o);
}

/** One print at a time: the printer has one connection and one print task. */
let printing = false;

/**
 * NiimBlue's sequence for one label printed `copies` times. Cancelling stops
 * waiting at once; the print task is ended whatever happened, so the next
 * print starts clean. Exported for the test, which drives it with a stand-in.
 */
export async function runPrint(c: NiimbotAbstractClient, encoded: EncodedImage, o: PrintOpts): Promise<void> {
  if (printing) throw new Error("A label is already printing — wait for it or cancel it.");
  printing = true;
  let stop = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    stop = () => reject(new Error(CANCELLED));
    if (o.signal.aborted) stop();
    else o.signal.addEventListener("abort", stop, { once: true });
  });
  cancelled.catch(() => {}); // only ever read through the race below
  const step = <T>(p: Promise<T>) => Promise.race([p, cancelled]);
  const progress = (e: { page: number; pagesTotal: number }) =>
    o.onProgress(Math.max(1, Math.min(e.page, e.pagesTotal)), e.pagesTotal);

  let task: ReturnType<typeof c.protocol.newPrintTask> | undefined;
  try {
    c.stopHeartbeat();
    c.on("printprogress", progress);
    task = c.protocol.newPrintTask(c.getPrintTaskType() ?? "B1", {
      totalPages: o.copies,
      density: o.density,
      labelType: o.labelType,
      statusPollIntervalMs: 100,
      statusTimeoutMs: 8_000,
    });
    await step(task.printInit());
    await step(task.printPage(encoded, o.copies));
    await step(task.waitForPageFinished());
    await step(task.waitForFinished());
  } catch (e) {
    throw new Error(plainError(e, c.isConnected()));
  } finally {
    o.signal.removeEventListener("abort", stop);
    c.off("printprogress", progress);
    c.protocol.cancelStatusPoll();
    c.protocol.setDefaultPacketTimeout(); // waitForFinished raises it and a cancel skips its own reset
    await task?.printEnd().catch(() => {}); // a disconnected printer has nothing to end
    if (c.isConnected()) {
      // The roll's tag is read at connect; read it again so labels left and the size check stay true.
      await c.fetchRfidInfo();
      c.startHeartbeat();
    }
    printing = false;
  }
}
