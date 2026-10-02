# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: visual.spec.ts >> Visual Regression Tests >> UI Playground Snapshot
- Location: tests/visual.spec.ts:13:7

# Error details

```
Error: expect(page).toHaveScreenshot(expected) failed

  7876 pixels (ratio 0.01 of all image pixels) are different.

  Snapshot: ui-playground.png

Call log:
  - Expect "toHaveScreenshot(ui-playground.png)" with timeout 5000ms
    - verifying given screenshot expectation
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - 7876 pixels (ratio 0.01 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - captured a stable screenshot
  - 7876 pixels (ratio 0.01 of all image pixels) are different.

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - complementary [ref=e2]:
    - link "Atelier" [ref=e4] [cursor=pointer]:
      - /url: /
    - navigation "Main navigation" [ref=e9]:
      - link "Bench" [ref=e11] [cursor=pointer]:
        - /url: /
      - generic [ref=e19]:
        - generic [ref=e20]: Library
        - link "Materials 358" [ref=e21] [cursor=pointer]:
          - /url: /ingredients
          - generic [ref=e25]: Materials
          - generic [ref=e26]: "358"
        - link "Shopping 164" [ref=e27] [cursor=pointer]:
          - /url: /shopping
          - generic [ref=e33]: Shopping
          - generic [ref=e34]: "164"
        - link "Inspired Oils" [ref=e35] [cursor=pointer]:
          - /url: /inspired-oils
      - generic [ref=e40]:
        - generic [ref=e41]: Formulation
        - link "Formulas 14" [ref=e42] [cursor=pointer]:
          - /url: /formulas
          - generic [ref=e47]: Formulas
          - generic [ref=e48]: "14"
        - link "Accords 1" [ref=e49] [cursor=pointer]:
          - /url: /accords
          - generic [ref=e54]: Accords
          - generic [ref=e55]: "1"
        - link "Compare" [ref=e56] [cursor=pointer]:
          - /url: /formulas/compare
        - link "Evaluations" [ref=e61] [cursor=pointer]:
          - /url: /evaluations
      - generic [ref=e66]:
        - generic [ref=e67]: Make
        - link "Production" [ref=e68] [cursor=pointer]:
          - /url: /production
      - generic [ref=e73]:
        - generic [ref=e74]: System
        - link "Import" [ref=e75] [cursor=pointer]:
          - /url: /import
        - link "Feeds" [ref=e81] [cursor=pointer]:
          - /url: /feeds
        - link "Settings" [ref=e87] [cursor=pointer]:
          - /url: /settings
    - button "Collapse sidebar" [ref=e93]:
      - generic [ref=e97]: Collapse
  - main [ref=e99]:
    - generic [ref=e100]:
      - heading "Dense UI Component Playground" [level=1] [ref=e101]
      - paragraph [ref=e102]: A fast, inline sandbox to verify design system constraints.
      - generic [ref=e103]:
        - heading "Buttons" [level=2] [ref=e105]
        - generic [ref=e106]:
          - button "Primary" [ref=e107]
          - button "Danger" [ref=e108]
          - button "Secondary / Default" [ref=e109]
      - generic [ref=e110]:
        - heading "Badges & Tags" [level=2] [ref=e112]
        - generic [ref=e113]:
          - generic [ref=e114]: Default Tag
          - generic [ref=e115]: concept
          - generic [ref=e116]: trial
          - generic [ref=e117]: approved
          - generic [ref=e118]: top
          - generic [ref=e119]: heart
          - generic [ref=e120]: base
      - generic [ref=e121]:
        - heading "Data Vis (Compact)" [level=2] [ref=e123]
        - generic [ref=e124]:
          - generic [ref=e125]: Meters (OK, Warn, Danger)
          - generic [ref=e134]:
            - generic [ref=e135]: PyramidBar
            - generic "top 20.0% · heart 50.0% · base 30.0%" [ref=e136]
  - button "Open Next.js Dev Tools" [ref=e145] [cursor=pointer]
  - alert [ref=e149]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Visual Regression Tests', () => {
  4  |   test('Library Table Snapshot', async ({ page }) => {
  5  |     await page.goto('/formulas');
  6  |     // Wait for the table to render
  7  |     const table = page.locator('table');
  8  |     await table.waitFor();
  9  |     // Compare screenshot
  10 |     await expect(table).toHaveScreenshot('library-table.png', { maxDiffPixels: 100 });
  11 |   });
  12 | 
  13 |   test('UI Playground Snapshot', async ({ page }) => {
  14 |     await page.goto('/ui-playground');
  15 |     // Compare entire page
> 16 |     await expect(page).toHaveScreenshot('ui-playground.png');
     |                        ^ Error: expect(page).toHaveScreenshot(expected) failed
  17 |   });
  18 | 
  19 |   // Note: For FormulaVisuals, we'd navigate to a specific formula ID.
  20 |   // E.g., await page.goto('/formulas/some-id'); 
  21 |   // const visuals = page.locator('.recharts-wrapper');
  22 |   // await expect(visuals.first()).toHaveScreenshot('formula-visuals.png');
  23 | });
  24 | 
```