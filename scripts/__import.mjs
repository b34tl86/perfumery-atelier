import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new", args: ["--no-sandbox", "--disable-gpu"],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto("http://localhost:3000/ingredients", { waitUntil: "networkidle2" });
await wait(1800);
const btn = async (label) => {
  for (const h of await page.$$("button")) {
    const t = (await (await h.getProperty("textContent")).jsonValue()).trim();
    if (t === label || t.startsWith(label)) return h;
  }
  return null;
};
const count = (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);

// --- selection is off by default now
console.log("checkboxes before Select:", await count('tbody input[type="checkbox"]'));
await (await btn("Select")).click(); await wait(500);
console.log("checkboxes after Select :", await count('tbody input[type="checkbox"]'));
const boxes = await page.$$('tbody input[type="checkbox"]');
await boxes[0].click(); await wait(300);
console.log("export label while ticked:", await page.evaluate(() => [...document.querySelectorAll("button")].map(b=>b.textContent.trim()).find(t=>t.startsWith("Export"))));
await (await btn("Done selecting")).click(); await wait(500);
console.log("checkboxes after Done   :", await count('tbody input[type="checkbox"]'),
            "| export label:", await page.evaluate(() => [...document.querySelectorAll("button")].map(b=>b.textContent.trim()).find(t=>t.startsWith("Export"))));

// --- import dialog: paste a round-trip table for two materials that exist
await (await btn("Import")).click(); await wait(700);
console.log("import dialog open:", await page.evaluate(() => !!document.querySelector('[role="dialog"]')));
const names = await page.evaluate(() => [...document.querySelectorAll("tbody tr td:nth-child(1) span")].slice(0, 2).map(s => s.textContent.trim()));
await page.evaluate(() => {
  const ta = document.querySelector("#import-paste");
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
  setter.call(ta, "");
  ta.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.type("#import-paste", "Material,Family,Note\nAmbroxan,amber,base\nBrand New Test Material,woody,heart");
await wait(800);
const summary = await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  return d.textContent.match(/(\d+)\s*to create[\s\S]*?(\d+)\s*to update/)?.slice(1) ?? null;
});
console.log("preview says [create, update]:", summary);
console.log("import button:", await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].map(b=>b.textContent.trim()).find(t=>t.startsWith("Import") || t.startsWith("Nothing"))));
await browser.close();
