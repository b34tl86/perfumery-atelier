const puppeteer = require("puppeteer-core");

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const page = await browser.newPage();
  
  // Go to live app
  await page.goto("https://perfumery-atelier.vercel.app/formulas");
  await page.waitForSelector("table");
  console.log("Loaded formulas list");
  
  // Get the first formula link
  const firstFormulaLink = await page.$("table tbody tr td a");
  const formulaUrl = await page.evaluate(el => el.href, firstFormulaLink);
  console.log("Navigating to", formulaUrl);
  
  await page.goto(formulaUrl);
  await page.waitForSelector("button");
  
  // Click "Edit brief"
  const buttons = await page.$$("button");
  let editBriefBtn;
  for (const btn of buttons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text.includes("Edit brief")) editBriefBtn = btn;
  }
  
  if (!editBriefBtn) {
    console.log("Could not find Edit brief button");
    await browser.close();
    return;
  }
  
  await editBriefBtn.click();
  await page.waitForSelector("select[name='classification']");
  console.log("Clicked edit brief, changing classification");
  
  // Select "Study"
  await page.select("select[name='classification']", "Study");
  
  // Click "Save brief"
  const saveButtons = await page.$$("button");
  let saveBriefBtn;
  for (const btn of saveButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text.includes("Save brief")) saveBriefBtn = btn;
  }
  
  await saveBriefBtn.click();
  await page.waitForNavigation({ waitUntil: "networkidle0" });
  console.log("Saved brief, checking result...");
  
  // Read classification from the info grid
  const html = await page.content();
  if (html.includes("Study")) {
    console.log("SUCCESS! Classification was saved and is visible on page.");
  } else {
    console.log("FAILED! Classification is not 'Study'.");
  }
  
  await browser.close();
})();
