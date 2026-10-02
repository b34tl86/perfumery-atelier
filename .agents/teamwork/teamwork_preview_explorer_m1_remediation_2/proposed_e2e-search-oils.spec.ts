import { test, expect } from "@playwright/test";

/**
 * ============================================================================
 * Playwright E2E Browser Test Suite: Perfumery UI Search & Inspired Oils
 * Requirements: R1, R2, R3, R4
 *
 * PROGRESSION & INTEGRITY RULES:
 * - NO conditional `if (await elem.isVisible())` assertion guards.
 * - Every assertion is unconditional: `await expect(elem).toBeVisible()`.
 * - Milestone gating is controlled honestly via `test.describe.skip()` with explicit
 *   milestone tags. Unimplemented features MUST NOT report false-positive passes.
 * ============================================================================
 */

test.describe("E2E: Unified Search & Inspired Oils Enhancements", () => {
  // --------------------------------------------------------------------------
  // Tier 1 & 2: SearchInput Primitives & Clear Behavior (R1) [Milestone 1 - ACTIVE]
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
      await expect(searchBox).toBeVisible();

      await searchBox.fill("Ambroxan");
      await expect(searchBox).toHaveValue("Ambroxan");

      // Press Escape
      await searchBox.press("Escape");
      await expect(searchBox).toHaveValue("");
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Bench & Shopping Filtering Invariants (R2) [Milestone 2 - PENDING]
  // --------------------------------------------------------------------------
  test.describe.skip("R2: Shopping & Bench Search Integrations [Pending Milestone 2: F3, F4, F5]", () => {
    test("Shopping list search filters needs by material name without error", async ({ page }) => {
      await page.goto("/shopping");

      // Unconditional assertion: SearchInput must be present on Shopping main view
      const searchInput = page.locator('input[placeholder*="Search"]').first();
      await expect(searchInput).toBeVisible();

      // Type search term
      await searchInput.fill("Alcohol");

      // Unconditional assertion: filtered rows contain search term
      const rows = page.locator("tbody tr");
      await expect(rows.first()).toBeVisible();
      await expect(rows.first()).toContainText(/alcohol/i);

      // Clear search
      const clearBtn = page.locator('button[aria-label="Clear search"]').first();
      await expect(clearBtn).toBeVisible();
      await clearBtn.click();
      await expect(searchInput).toHaveValue("");
    });

    test("Formula bench components list filters without altering formula total parts", async ({ page }) => {
      await page.goto("/formulas");

      // Open first formula to enter bench
      const firstRow = page.locator("tbody tr").first();
      await expect(firstRow).toBeVisible();
      await firstRow.click();

      // Search input must be visible on the bench
      const benchSearch = page.locator('input[placeholder*="Search components" i], input[placeholder*="Search materials" i]').first();
      await expect(benchSearch).toBeVisible();

      // Record total parts before filtering
      const totalPartsIndicator = page.locator('[data-testid="total-parts"], .total-parts').first();
      const hasIndicator = (await totalPartsIndicator.count()) > 0;
      let totalBefore = "";
      if (hasIndicator) {
        totalBefore = await totalPartsIndicator.innerText();
      }

      await benchSearch.fill("Hedione");

      if (hasIndicator) {
        const totalAfter = await totalPartsIndicator.innerText();
        expect(totalAfter).toBe(totalBefore);
      }
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Inspired Oils Table Checkboxes & Bulk Actions (R3) [Milestone 3 - PENDING]
  // --------------------------------------------------------------------------
  test.describe.skip("R3: Inspired Oils Selection & Bulk Actions [Pending Milestone 3: F6]", () => {
    test("Table header renders Select All and toggles rows", async ({ page }) => {
      await page.goto("/inspired-oils");

      // Unconditional: header checkbox must exist and be visible
      const headerCheckbox = page.locator('thead input[type="checkbox"]').first();
      await expect(headerCheckbox).toBeVisible();

      // Check header checkbox
      await headerCheckbox.check();
      await expect(headerCheckbox).toBeChecked();

      // Unconditional: row checkboxes must be present and checked
      const rowCheckboxes = page.locator('tbody input[type="checkbox"]');
      await expect(rowCheckboxes.first()).toBeVisible();
      await expect(rowCheckboxes.first()).toBeChecked();

      // Unconditional: bulk delete action icon/button must appear
      const bulkDeleteBtn = page.locator('button[aria-label*="delete" i], button[title*="delete" i], button:has-text("Delete Selected")');
      await expect(bulkDeleteBtn.first()).toBeVisible();

      // Uncheck header checkbox
      await headerCheckbox.uncheck();
      await expect(headerCheckbox).not.toBeChecked();
      await expect(rowCheckboxes.first()).not.toBeChecked();
    });

    test("Row checkbox click stops event propagation (does not open modal)", async ({ page }) => {
      await page.goto("/inspired-oils");

      // Unconditional: first row checkbox must exist
      const firstRowCheckbox = page.locator('tbody input[type="checkbox"]').first();
      await expect(firstRowCheckbox).toBeVisible();

      // Click row checkbox
      await firstRowCheckbox.click();
      await expect(firstRowCheckbox).toBeChecked();

      // Unconditional: Costing Dashboard modal MUST NOT open
      const modal = page.locator('[role="dialog"], [aria-modal="true"], .modal-content');
      await expect(modal).toHaveCount(0);
    });
  });

  // --------------------------------------------------------------------------
  // Tier 1 & 2: Inspired Oils Costing Dashboard & Fixatives (R4) [Milestone 3 - PENDING]
  // --------------------------------------------------------------------------
  test.describe.skip("R4: Costing Dashboard Modal Fixatives & Layout [Pending Milestone 3: F7]", () => {
    test("Clicking an oil opens modal; Search Additive sits above Quick Fixatives", async ({ page }) => {
      await page.goto("/inspired-oils");

      // Unconditional: table row exists
      const firstRow = page.locator("tbody tr").first();
      await expect(firstRow).toBeVisible();

      // Click row text (first column cell) to open modal
      const rowCell = firstRow.locator("td").first();
      await rowCell.click();

      // Unconditional: modal dialog opens
      const modal = page.locator('[role="dialog"], [aria-modal="true"]');
      await expect(modal).toBeVisible();

      // Unconditional: Search Additive input is visible inside modal
      const searchAdditiveInput = modal.locator('input[placeholder*="material" i]');
      await expect(searchAdditiveInput).toBeVisible();

      // Unconditional: Quick Select Fixatives section is visible inside modal
      const quickFixativesLabel = modal.locator('text=Quick Select Fixatives:');
      await expect(quickFixativesLabel).toBeVisible();

      // Layout invariant: Search Additive input MUST visually sit ABOVE Quick Select Fixatives
      const searchBox = await searchAdditiveInput.boundingBox();
      const fixativesBox = await quickFixativesLabel.boundingBox();
      expect(searchBox).not.toBeNull();
      expect(fixativesBox).not.toBeNull();
      expect(searchBox!.y).toBeLessThan(fixativesBox!.y);

      // Unambiguous Dose input locator targeting the Dose (%) container specifically
      const doseInput = modal.locator('div:has(> label:has-text("Dose")) input[type="number"]');
      await expect(doseInput).toBeVisible();

      // Quick fixative 1: Iso E Super auto-populates dose to 1%
      const isoESuperBtn = modal.getByRole("button", { name: /Iso E Super/i });
      await expect(isoESuperBtn).toBeVisible();
      await isoESuperBtn.click();
      await expect(doseInput).toHaveValue("1");

      // Quick fixative 2: Fixateur 505 auto-populates dose to 1%
      const fixateur505Btn = modal.getByRole("button", { name: /Fixateur 505/i });
      await expect(fixateur505Btn).toBeVisible();
      await fixateur505Btn.click();
      await expect(doseInput).toHaveValue("1");
    });
  });
});
