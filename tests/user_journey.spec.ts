import { test, expect } from "@playwright/test";

test.describe("Full Clickability & Functionality Audit", () => {
  test("1. Dashboard: Compositions & Materials & Reorder list", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Click material on dashboard
    const matRow = page.locator("section").filter({ hasText: /Materials —/ }).locator("tbody tr").first();
    await matRow.click();
    const matModal = page.locator("div[role='dialog']");
    await expect(matModal).toBeVisible({ timeout: 5000 });
    console.log("✓ Dashboard: MaterialModal opened");

    // Close modal
    await page.keyboard.press("Escape");
    await expect(matModal).not.toBeVisible();
    console.log("✓ Dashboard: MaterialModal closed with Escape");

    // Click formula link on dashboard
    const compRow = page.locator("section").filter({ hasText: /Compositions —/ }).locator("tbody tr").first();
    const formulaLink = compRow.locator("a").first();
    const href = await formulaLink.getAttribute("href");
    await formulaLink.click();
    await page.waitForURL(`**${href}`);
    console.log(`✓ Dashboard: Navigated to formula ${page.url()}`);

    expect(errors).toHaveLength(0);
  });

  test("2. /ingredients: Row click opens MaterialModal and tabs function", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/ingredients");
    await page.waitForLoadState("networkidle");

    const row = page.locator("tbody tr").first();
    await row.click();
    const modal = page.locator("div[role='dialog']");
    await expect(modal).toBeVisible({ timeout: 5000 });
    console.log("✓ /ingredients: MaterialModal opened");

    // Test clicking tabs inside MaterialModal
    const purchasingTab = modal.locator("button:has-text('Purchasing')");
    if (await purchasingTab.isVisible()) {
      await purchasingTab.click();
      console.log("✓ /ingredients: Clicked Purchasing tab in MaterialModal");
    }

    const propertiesTab = modal.locator("button:has-text('Properties')");
    if (await propertiesTab.isVisible()) {
      await propertiesTab.click();
      console.log("✓ /ingredients: Clicked Properties tab in MaterialModal");
    }

    // Close modal
    await page.keyboard.press("Escape");
    await expect(modal).not.toBeVisible();

    expect(errors).toHaveLength(0);
  });

  test("3. /formulas: Row click opens preview and link opens formula bench", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/formulas");
    await page.waitForLoadState("networkidle");

    const row = page.locator("tbody tr").first();
    await row.click();
    const slideOver = page.locator("div.fixed.inset-y-0.right-0");
    await expect(slideOver).toBeVisible({ timeout: 5000 });
    console.log("✓ /formulas: Slide-over preview opened on row click");

    // Close slide-over
    const closeBtn = slideOver.locator("button:has-text('×')");
    await closeBtn.click();
    await expect(slideOver).not.toBeVisible();
    console.log("✓ /formulas: Slide-over closed");

    // Click link directly
    const link = row.locator("a").first();
    const href = await link.getAttribute("href");
    await link.click();
    await page.waitForURL(`**${href}`);
    console.log(`✓ /formulas: Navigated to formula bench ${page.url()}`);

    expect(errors).toHaveLength(0);
  });

  test("4. /formulas/[id]: Material buttons inside formula sheet open MaterialModal", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/formulas");
    await page.waitForLoadState("networkidle");
    const link = page.locator("tbody tr a").first();
    await link.click();
    await page.waitForLoadState("networkidle");

    // Find material button
    const matBtn = page.locator("table tbody tr button[title*='Open ']").first();
    await expect(matBtn).toBeVisible({ timeout: 5000 });
    await matBtn.click();

    const modal = page.locator("div[role='dialog']");
    await expect(modal).toBeVisible({ timeout: 5000 });
    console.log("✓ /formulas/[id]: MaterialModal opened from formula sheet");

    await page.keyboard.press("Escape");
    await expect(modal).not.toBeVisible();

    expect(errors).toHaveLength(0);
  });

  test("5. /shopping: Page loads, materials interactable", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/shopping");
    await page.waitForLoadState("networkidle");

    const searchInput = page.locator("input[placeholder*='Search']");
    if (await searchInput.isVisible()) {
      console.log("✓ /shopping: Search input is visible");
    }
    expect(errors).toHaveLength(0);
  });

  test("6. /inspired-oils: Click oil opens CostingDashboard modal", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/inspired-oils");
    await page.waitForLoadState("networkidle");

    const row = page.locator("tbody tr").first();
    if (await row.isVisible()) {
      await row.click();
      const modal = page.locator("div[role='dialog']");
      await expect(modal).toBeVisible({ timeout: 5000 });
      console.log("✓ /inspired-oils: CostingDashboard opened");
      await page.keyboard.press("Escape");
    }
    expect(errors).toHaveLength(0);
  });
});
