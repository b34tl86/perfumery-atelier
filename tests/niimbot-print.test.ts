import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { imageSheetHtml } from "../src/lib/labels";
import { runPrint } from "../src/lib/niimbot";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const count = (s: string, needle: string) => s.split(needle).length - 1;

test("template labels on A4 fill sheets of 21, one image per label", () => {
  const html = imageSheetHtml({ format: "a4-21", png: "blob:x/1", copies: 22 });
  assert.equal(count(html, 'class="sheet"'), 2);
  assert.equal(count(html, "<img"), 22);
  assert.match(html, /@page \{ size: A4; margin: 0; \}/);
});

test("template labels on the roll print one per page, and the image source is escaped", () => {
  const html = imageSheetHtml({ format: "roll-62x29", png: 'data:image/png;base64,"x"<', copies: 3 });
  assert.equal(count(html, "<img"), 3);
  assert.equal(count(html, 'class="sheet"'), 0);
  assert.match(html, /size: 62mm 29mm/);
  assert.ok(!html.includes('"x"<'));
});

test("the printer library is only loaded in the browser, the head is cropped and the task always ends", () => {
  const s = src("src/lib/niimbot.ts");
  assert.match(s, /import\("@mmote\/niimbluelib"\)/);
  assert.ok(!/^import (?!type)[^;]*"@mmote\/niimbluelib"/m.test(s), "no static value import of the library");
  assert.match(s, /headCrop\(/);
  assert.match(s, /finally \{[^}]*printEnd\(\)/);
});

test("the Production label dialog offers templates, the title rule and the NIIMBOT printer bar", () => {
  const s = src("src/components/ProductionClient.tsx") + src("src/components/LabelTemplatePrint.tsx");
  for (const needle of ['"Direct printing needs Chrome or Edge"', '"Print anyway"', "resolveTitle(", "paperMismatch(", "atelier.niimbot", "Bench (built-in)", "Bottle (built-in)", "imageSheetHtml(", "printCanvas("]) {
    assert.ok(s.includes(needle), `missing ${needle}`);
  }
  assert.match(s, /disabled=\{[^}]*issues\.length/);
});

// A stand-in for the library's client: records what the print sequence did.
function fakeClient(o: { printPage?: () => Promise<void>; waitForFinished?: () => Promise<void> } = {}) {
  const log: string[] = [];
  const listeners = new Map<string, (e: unknown) => void>();
  const client = {
    log,
    listeners,
    isConnected: () => true,
    getPrintTaskType: () => undefined,
    stopHeartbeat: () => log.push("stopHeartbeat"),
    startHeartbeat: () => log.push("startHeartbeat"),
    on: (n: string, f: (e: unknown) => void) => listeners.set(n, f),
    off: (n: string) => listeners.delete(n),
    protocol: {
      cancelStatusPoll: () => log.push("cancelStatusPoll"),
      newPrintTask: (name: string, opts: { totalPages: number; density: number; labelType: number }) => {
        log.push(`newPrintTask ${name} pages=${opts.totalPages} density=${opts.density} type=${opts.labelType}`);
        return {
          printInit: async () => void log.push("printInit"),
          printPage: async (_img: unknown, n: number) => {
            log.push(`printPage x${n}`);
            await o.printPage?.();
          },
          waitForPageFinished: async () => void log.push("waitForPageFinished"),
          waitForFinished: async () => {
            listeners.get("printprogress")?.({ page: 2, pagesTotal: 3 });
            await o.waitForFinished?.();
            log.push("waitForFinished");
          },
          printEnd: async () => {
            log.push("printEnd");
            return true;
          },
        };
      },
    },
  };
  return client;
}

const opts = (signal = new AbortController().signal, progress: [number, number][] = []) => ({
  copies: 3,
  density: 4,
  labelType: 1,
  signal,
  onProgress: (p: number, t: number) => void progress.push([p, t]),
});

test("a print runs the fork's sequence with copies as the page total, falling back to the B1 task", async () => {
  const c = fakeClient();
  const progress: [number, number][] = [];
  await runPrint(c as never, {} as never, opts(undefined, progress));
  assert.deepEqual(c.log, [
    "stopHeartbeat",
    "newPrintTask B1 pages=3 density=4 type=1",
    "printInit",
    "printPage x3",
    "waitForPageFinished",
    "waitForFinished",
    "cancelStatusPoll",
    "printEnd",
    "startHeartbeat",
  ]);
  assert.deepEqual(progress, [[2, 3]]);
  assert.equal(c.listeners.size, 0);
});

test("a printer error ends the task and comes back in plain words", async () => {
  const c = fakeClient({ printPage: () => Promise.reject(Object.assign(new Error("Print error 1: CoverOpen"), { reasonId: 1 })) });
  await assert.rejects(runPrint(c as never, {} as never, opts()), /cover is open/);
  assert.ok(c.log.includes("printEnd"));
  assert.equal(c.log.at(-1), "startHeartbeat");
});

test("cancelling mid-print ends the task at once, and the next print works", async () => {
  const c = fakeClient({ waitForFinished: () => new Promise(() => {}) }); // the printer never reports done
  const ac = new AbortController();
  const run = runPrint(c as never, {} as never, opts(ac.signal));
  setTimeout(() => ac.abort(), 10);
  await assert.rejects(run, /cancelled/);
  assert.ok(c.log.includes("printEnd"));

  const again = fakeClient();
  await runPrint(again as never, {} as never, opts());
  assert.ok(again.log.includes("waitForFinished"));
});

test("a disconnect mid-print says so plainly", async () => {
  const c = fakeClient({ printPage: () => Promise.reject(new Error("Channel is closed")) });
  c.isConnected = () => false;
  await assert.rejects(runPrint(c as never, {} as never, opts()), /disconnected/);
  assert.ok(c.log.includes("printEnd"));
});
