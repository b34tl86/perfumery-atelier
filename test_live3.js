const puppeteer = require("puppeteer-core");

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const page = await browser.newPage();
  
  await page.goto("https://perfumery-atelier.vercel.app/formulas");
  await page.waitForSelector("table");
  
  const firstFormulaLink = await page.$("table tbody tr td a");
  const formulaUrl = await page.evaluate(el => el.href, firstFormulaLink);
  
  await page.goto(formulaUrl);
  await page.waitForSelector("button");
  
  const buttons = await page.$$("button");
  let editBriefBtn;
  for (const btn of buttons) {
    if ((await page.evaluate(el => el.textContent, btn)).includes("Edit brief")) editBriefBtn = btn;
  }
  
  await editBriefBtn.click();
  await page.waitForSelector("input[name='name']");
  
  // change name
  const newName = "TESTING_NAME_" + Math.random();
  await page.type("input[name='name']", newName);
  
  const saveButtons = await page.$$("button");
  let saveBriefBtn;
  for (const btn of saveButtons) {
    if ((await page.evaluate(el => el.textContent, btn)).includes("Save brief")) saveBriefBtn = btn;
  }
  
  await saveBriefBtn.click();
  await new Promise(r => setTimeout(r, 3000));
  
  const html = await page.content();
  if (html.includes(newName)) {
    console.log("SUCCESS! Name was saved.");
  } else {
    console.log("FAILED! Name was not saved.");
  }
  
  await browser.close();
})();
