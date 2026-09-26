/**
 * Fails if any page scrolls horizontally at phone width. The app is installed
 * on Android, so a sideways scroll is a defect, not a cosmetic issue.
 *
 *   node scripts/check-layout.mjs [baseUrl] [extraPath ...]
 */
import puppeteer from "puppeteer-core";

const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = process.argv[2] ?? "http://localhost:3000";
const paths = [
  "/",
  "/ingredients",
  "/accords",
  "/formulas",
  "/evaluations",
  "/production",
  "/shopping",
  "/settings",
  ...process.argv.slice(3),
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 915 });

let failures = 0;
for (const p of paths) {
  await page.goto(base + p, { waitUntil: "domcontentloaded", timeout: 20000 });
  await new Promise((r) => setTimeout(r, 1200));
  const r = await page.evaluate(() => {
    const de = document.documentElement;
    const offenders = [];
    for (const el of document.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (rect.right <= de.clientWidth + 1 || rect.width === 0) continue;
      // Anything inside a scroll container is clipped, so it is not a defect.
      let a = el.parentElement;
      let clipped = false;
      while (a && a !== document.body) {
        const ox = getComputedStyle(a).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden") {
          clipped = true;
          break;
        }
        a = a.parentElement;
      }
      if (!clipped) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className || "").toString().slice(0, 60),
          right: Math.round(rect.right),
        });
      }
    }
    return { scrollW: de.scrollWidth, clientW: de.clientWidth, offenders: offenders.slice(0, 4) };
  });

  const bad = r.scrollW > r.clientW;
  if (bad) failures++;
  console.log(`${bad ? "OVERFLOW" : "ok      "}  ${p.padEnd(16)} scrollW=${r.scrollW}`);
  for (const o of r.offenders) console.log(`            <${o.tag}> right=${o.right} ${o.cls}`);
}

await browser.close();
console.log(failures === 0 ? "\nAll pages fit 412px." : `\n${failures} page(s) overflow.`);
process.exit(failures === 0 ? 0 : 1);
