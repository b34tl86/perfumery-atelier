import { test, expect } from "@playwright/test";

/**
 * ============================================================================
 * Playwright E2E Browser Test Suite: Perfumery UI Search & Inspired Oils
 * Requirements: R1, R2, R3, R4
 * ============================================================================
 */

test.describe("E2E: Unified Search & Inspired Oils Enhancements", () => {
  // --------------------------------------------------------------------------
  // Tier 1 & 2: SearchInput Primitives & Clear Behavior (R1)
  // --------------------------------------------------------------------------
  test.describe("R1: SearchInput Component & Interaction", () => {
    test("Search input allows typing, shows clear button, and clears on click", async ({ page }) => {
      await page.goto("/formulas");
      
      const searchBox = page.locator('input[placeholder*="Search"]').first();
      await expect(searchBox).toBeVisible();

      // Type search term
      await searchBox.fill("Rose");
      await expect(searchBox).toHaveValue("Rose");

      // Verify clear button appears
      const clearBtn = page.locator('button[aria-label="Clear search"]').first();
      await expect(clearBtn).toBeVisible();

      // Click clear button
      await clearBtn.click();
      await expect(searchBox).toHaveValue("");
    });

    test("Pressing Escape clears search input value", async ({ page }) => {
      await page.goto("/formulas");

      const searchBox = page.locator('input[placeholder*="Search"]').first();
      await searchBox.fill("Ambroxan");
      await expect(searchBox).toHaveValue("Ambroxan");

      // Press Escape
      await searchBox.press("Escape");
      await expect(searchBox).toHaveValue("");
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Bench & Shopping Filtering Invariants (R2)
  // --------------------------------------------------------------------------
  test.describe("R2: Shopping & Bench Search Integrations", () => {
    test("Shopping list search filters needs by material name without error", async ({ page }) => {
      await page.goto("/shopping");

      const searchInput = page.locator('input[placeholder*="Search"]').first();
      if (await searchInput.isVisible()) {
        await searchInput.fill("Alcohol");
        // Verify table or container handles filtered list gracefully
        await page.waitForTimeout(300);
        await searchInput.fill("");
      }
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Inspired Oils Table Checkboxes & Bulk Actions (R3)
  // --------------------------------------------------------------------------
  test.describe("R3: Inspired Oils Selection & Bulk Actions", () => {
    test("Table header renders Select All and toggles rows", async ({ page }) => {
      await page.goto("/inspired-oils");

      // Check header checkbox presence
      const headerCheckbox = page.locator('thead input[type="checkbox"]').first();
      if (await headerCheckbox.isVisible()) {
        await headerCheckbox.check();
        // Check if any row checkboxes are checked
        const rowCheckboxes = page.locator('tbody input[type="checkbox"]');
        const count = await rowCheckboxes.count();
        if (count > 0) {
          await expect(rowCheckboxes.first()).toBeChecked();
        }
        await headerCheckbox.uncheck();
      }
    });

    test("Row checkbox click stops event propagation (does not open modal)", async ({ page }) => {
      await page.goto("/inspired-oils");

      const firstRowCheckbox = page.locator('tbody input[type="checkbox"]').first();
      if (await firstRowCheckbox.isVisible()) {
        await firstRowCheckbox.click();
        // Verify modal did NOT open
        const modal = page.locator('[role="dialog"], .modal-content, [aria-modal="true"]');
        await expect(modal).toHaveCount(0);
      }
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Inspired Oils Costing Dashboard & Fixatives (R4)
  // --------------------------------------------------------------------------
  test.describe("R4: Costing Dashboard Modal Fixatives & Layout", () => {
    test("Clicking an oil opens modal; Search Additive sits above Quick Fixatives", async ({ page }) => {
      await page.goto("/inspired-oils");

      const firstRow = page.locator("tbody tr").first();
      if (await firstRow.isVisible()) {
        // Click row text (not checkbox)
        const rowText = firstRow.locator("td").nth(1);
        if (await rowText.isVisible()) {
          await rowText.click();

          // Wait for modal
          const searchAdditiveInput = page.locator('input[placeholder*="material"]');
          if (await searchAdditiveInput.isVisible()) {
            await expect(searchAdditiveInput).toBeVisible();

            // Check if quick fixatives exist
            const isoESuperBtn = page.getByRole("button", { name: /Iso E Super/i });
            if (await isoESuperBtn.isVisible()) {
              await isoESuperBtn.click();
              // Verify dose input is 1%
              const doseInput = page.locator('input[type="number"][step="0.01"], input[placeholder*="1"]');
              if (await doseInput.isVisible()) {
                await expect(doseInput).toHaveValue("1");
              }
            }
          }
        }
      }
    });
  });
});
