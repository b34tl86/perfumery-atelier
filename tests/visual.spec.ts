import { test, expect } from '@playwright/test';

test.describe('Visual Regression Tests', () => {
  test('Library Table Snapshot', async ({ page }) => {
    await page.goto('/formulas');
    // Wait for the table to render
    const table = page.locator('table');
    await table.waitFor();
    // Compare screenshot
    await expect(table).toHaveScreenshot('library-table.png', { maxDiffPixels: 100 });
  });

  test('UI Playground Snapshot', async ({ page }) => {
    await page.goto('/ui-playground');
    // Compare entire page
    await expect(page).toHaveScreenshot('ui-playground.png');
  });

  // Note: For FormulaVisuals, we'd navigate to a specific formula ID.
  // E.g., await page.goto('/formulas/some-id'); 
  // const visuals = page.locator('.recharts-wrapper');
  // await expect(visuals.first()).toHaveScreenshot('formula-visuals.png');
});
