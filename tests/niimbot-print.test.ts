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
  for (const needle of ['"Direct printing needs Chrome or Edge"', '"Print anyway"', "resolveTitle(", "paperMismatch(", "atelier.niimbot", "Bench (built-in)", "Bottle (built-in)", "imageSheetHtml(", "printCanvas(", "dpiMismatch("]) {
    assert.ok(s.includes(needle), `missing ${needle}`);
  }
  assert.match(s, /disabled=\{[^}]*issues\.length/);
});

test("a template print is gated: its own render's issues, a preview first, one click at a time", () => {
  const s = src("src/components/LabelTemplatePrint.tsx");
  const print = s.slice(s.indexOf("const print = async () => {"), s.indexOf("return (\n"));
  assert.match(print, /^const print = async \(\) => \{\s*setBusy\(true\);/, "busy is set before anything is awaited");
  // A4/roll and NIIMBOT share one render, and its issues stop the print before either branch.
  assert.ok(print.indexOf("if (r.issues.length) throw") < print.indexOf("if (!niimbot)"));
  assert.match(s, /disabled=\{busy \|\| !previewed \|\|/);
  assert.match(s, /usesTitle && !title\.trim\(\)/, "an empty title only blocks a template that shows {title}");
  assert.ok(!/\{blocker\}<\/span>/.test(s), "issues already listed under the preview are not repeated beside Print");
});

// A stand-in for the library's client: records what the print sequence did.
function fakeClient(o: { printPage?: () => Promise<void>; waitForFinished?: () => Promise<void> } = {}) {
  const log: string[] = [];
  const opts = o;
  const listeners = new Map<string, (e: unknown) => void>();
  const client = {
    log,
    listeners,
    opts,
    fetchRfidInfo: async () => void log.push("fetchRfidInfo"),
    isConnected: () => true,
    getPrintTaskType: () => undefined,
    stopHeartbeat: () => log.push("stopHeartbeat"),
    startHeartbeat: () => log.push("startHeartbeat"),
    on: (n: string, f: (e: unknown) => void) => listeners.set(n, f),
    off: (n: string) => listeners.delete(n),
    protocol: {
      cancelStatusPoll: () => log.push("cancelStatusPoll"),
      setDefaultPacketTimeout: () => log.push("setDefaultPacketTimeout"),
      newPrintTask: (name: string, p: { totalPages: number; density: number; labelType: number }) => {
        log.push(`newPrintTask ${name} pages=${p.totalPages} density=${p.density} type=${p.labelType}`);
        return {
          printInit: async () => void log.push("printInit"),
          printPage: async (_img: unknown, n: number) => {
            log.push(`printPage x${n}`);
            await opts.printPage?.();
          },
          waitForPageFinished: async () => void log.push("waitForPageFinished"),
          waitForFinished: async () => {
            listeners.get("printprogress")?.({ page: 2, pagesTotal: 3 });
            await opts.waitForFinished?.();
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
    "setDefaultPacketTimeout",
    "printEnd",
    "fetchRfidInfo",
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

test("cancelling mid-print ends the task at once, and the next print on the same printer works", async () => {
  const c = fakeClient({ waitForFinished: () => new Promise(() => {}) }); // the printer never reports done
  const ac = new AbortController();
  const run = runPrint(c as never, {} as never, opts(ac.signal));
  setTimeout(() => ac.abort(), 10);
  await assert.rejects(run, /cancelled/);
  assert.deepEqual(c.log.slice(-5), ["cancelStatusPoll", "setDefaultPacketTimeout", "printEnd", "fetchRfidInfo", "startHeartbeat"]);
  assert.equal(c.listeners.size, 0);

  c.opts.waitForFinished = undefined; // the printer answers again
  c.log.length = 0;
  await runPrint(c as never, {} as never, opts());
  assert.ok(c.log.includes("waitForFinished"));
  assert.equal(c.log.at(-1), "startHeartbeat");
});

test("a second print while one is running is refused, and the first still finishes", async () => {
  let release = () => {};
  const c = fakeClient({ printPage: () => new Promise<void>((r) => (release = r)) });
  const first = runPrint(c as never, {} as never, opts());
  await assert.rejects(runPrint(c as never, {} as never, opts()), /already printing/);
  assert.equal(c.log.filter((l) => l.startsWith("newPrintTask")).length, 1);
  while (!c.log.some((l) => l.startsWith("printPage"))) await new Promise((r) => setImmediate(r));
  release();
  await first;
  c.opts.printPage = undefined;
  await runPrint(c as never, {} as never, opts()); // and the guard is released afterwards
});

test("a disconnect mid-print says so plainly", async () => {
  const c = fakeClient({ printPage: () => Promise.reject(new Error("Channel is closed")) });
  c.isConnected = () => false;
  await assert.rejects(runPrint(c as never, {} as never, opts()), /disconnected/);
  assert.ok(c.log.includes("printEnd"));
});

test("labelPng, a render that dropped issues, is gone", () => {
  assert.ok(!src("src/lib/labelRender.ts").includes("labelPng"));
});
