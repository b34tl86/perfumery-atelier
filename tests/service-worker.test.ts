import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

/* The service worker, run with stand-ins for the browser around it. */
async function ask(url: string, status: number, destination = "image") {
  const on: Record<string, (e: unknown) => void> = {};
  const kept: string[] = [];
  const caches = { match: async () => undefined, open: async () => ({ put: (r: { url: string }) => kept.push(r.url), addAll: async () => {} }) };
  const fetch = async () => new Response(status === 204 ? null : "x", { status });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "sw.js"), "utf8"), { self: { addEventListener: (k: string, f: (e: unknown) => void) => (on[k] = f) }, caches, fetch, URL });
  let answer: Promise<Response> | null = null;
  on.fetch({ request: { method: "GET", mode: "no-cors", url, destination }, respondWith: (r: Promise<Response>) => (answer = r) });
  const res = answer && (await (answer as Promise<Response>));
  await new Promise((r) => setTimeout(r));
  return { kept: kept.length === 1, handled: res !== null };
}

test("only good pictures are kept, and nothing under /api/", async () => {
  assert.deepEqual(await ask("https://a.test/icon.png", 200), { kept: true, handled: true });
  assert.deepEqual(await ask("https://a.test/_next/static/x.js", 200, "script"), { kept: true, handled: true });
  for (const status of [404, 403, 500]) assert.deepEqual(await ask("https://a.test/icon.png", status), { kept: false, handled: true }, String(status));
  assert.deepEqual(await ask("https://a.test/api/photo/x?v=1", 200), { kept: false, handled: false });
});
