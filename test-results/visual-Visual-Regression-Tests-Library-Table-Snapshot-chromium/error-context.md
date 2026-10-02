# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: visual.spec.ts >> Visual Regression Tests >> Library Table Snapshot
- Location: tests/visual.spec.ts:4:7

# Error details

```
Error: A snapshot doesn't exist at /Users/techadmin/Documents/Perfumery/tests/visual.spec.ts-snapshots/library-table-chromium-darwin.png, writing actual.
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
        - link "Materials 371" [ref=e21] [cursor=pointer]:
          - /url: /ingredients
          - generic [ref=e25]: Materials
          - generic [ref=e26]: "371"
        - link "Shopping 367" [ref=e27] [cursor=pointer]:
          - /url: /shopping
          - generic [ref=e33]: Shopping
          - generic [ref=e34]: "367"
        - link "Inspired Oils" [ref=e35] [cursor=pointer]:
          - /url: /inspired-oils
      - generic [ref=e40]:
        - generic [ref=e41]: Formulation
        - link "Formulas 2" [ref=e42] [cursor=pointer]:
          - /url: /formulas
          - generic [ref=e47]: Formulas
          - generic [ref=e48]: "2"
        - link "Accords 2" [ref=e49] [cursor=pointer]:
          - /url: /accords
          - generic [ref=e54]: Accords
          - generic [ref=e55]: "2"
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
    - generic [ref=e101]:
      - generic [ref=e102]:
        - heading "FORMULAS — 2" [level=2] [ref=e103]
        - generic [ref=e104]:
          - button "Select" [ref=e105]
          - button "Import / Export ▾" [ref=e107]
          - button "+ New formula" [ref=e108]
      - generic [ref=e109]:
        - generic [ref=e110]:
          - generic [ref=e111]: Search
          - textbox "Search formulas..." [ref=e112]
        - generic [ref=e113]:
          - generic [ref=e114]: Classes
          - combobox [ref=e115]:
            - option "All" [selected]
            - option "Original"
            - option "Bought"
            - option "Public"
            - option "Study"
            - option "Availability check"
        - generic [ref=e116]:
          - generic [ref=e117]: Status
          - combobox [ref=e118]:
            - option "All" [selected]
            - option "Concept"
            - option "Trial"
            - option "Refining"
            - option "Approved"
            - option "Archived"
        - generic [ref=e119]:
          - generic [ref=e120]: Availability
          - combobox [ref=e121]:
            - option "All" [selected]
            - option "Ready"
            - option "Missing materials"
            - option "Partial availability"
      - table [ref=e123]:
        - rowgroup [ref=e124]:
          - row [ref=e125]:
            - columnheader "FORMULA" [ref=e126]
            - columnheader "STATUS" [ref=e127]
            - columnheader "VER" [ref=e128]
            - columnheader "CONC %" [ref=e129]
            - columnheader "LINES" [ref=e130]
            - columnheader "STRUCTURE T / H / B" [ref=e131]
            - columnheader "AED/G CPD" [ref=e132]
            - columnheader "IFRA" [ref=e133]
            - columnheader "UPDATED" [ref=e134]
            - columnheader [ref=e135]
        - rowgroup [ref=e136]:
          - row [ref=e137] [cursor=pointer]:
            - cell "🌴Guy Laroche - Drakkar Noir TF Imported composition." [ref=e138]:
              - generic [ref=e139]:
                - generic [ref=e140]:
                  - link "🌴Guy Laroche - Drakkar Noir" [ref=e141]:
                    - /url: /formulas/muo1k9hno74t9o
                  - generic [ref=e142]: TF
                - generic [ref=e143]: Imported composition.
            - cell "concept" [ref=e144]
            - cell "1" [ref=e146]
            - cell "20.0" [ref=e147]
            - cell "23" [ref=e148]
            - cell "44.8 / 26.3 / 28.8" [ref=e149]:
              - generic [ref=e150]:
                - generic "top 44.8% · heart 26.3% · base 28.8%" [ref=e151]
                - generic [ref=e155]:
                  - generic [ref=e156]: "44.8"
                  - generic [ref=e157]: /
                  - generic [ref=e158]: "26.3"
                  - generic [ref=e159]: /
                  - generic [ref=e160]: "28.8"
            - cell "AED0.026" [ref=e161]
            - cell "2 over" [ref=e162]
            - cell "2026-09-30" [ref=e164]
            - cell [ref=e165]:
              - button "×" [ref=e166]
          - row [ref=e167] [cursor=pointer]:
            - cell "🌴Orto Parissi - Bergamask TF Imported composition." [ref=e168]:
              - generic [ref=e169]:
                - generic [ref=e170]:
                  - link "🌴Orto Parissi - Bergamask" [ref=e171]:
                    - /url: /formulas/muo1ehyd8uq5x6
                  - generic [ref=e172]: TF
                - generic [ref=e173]: Imported composition.
            - cell "concept" [ref=e174]
            - cell "1" [ref=e176]
            - cell "20.0" [ref=e177]
            - cell "9" [ref=e178]
            - cell "43.0 / 0.0 / 57.0" [ref=e179]:
              - generic [ref=e180]:
                - generic "top 43.0% · heart 0.0% · base 57.0%" [ref=e181]
                - generic [ref=e184]:
                  - generic [ref=e185]: "43.0"
                  - generic [ref=e186]: /
                  - generic [ref=e187]: "0.0"
                  - generic [ref=e188]: /
                  - generic [ref=e189]: "57.0"
            - cell "AED0.000" [ref=e190]
            - cell "—" [ref=e191]
            - cell "2026-09-30" [ref=e192]
            - cell [ref=e193]:
              - button "×" [ref=e194]
  - button "Open Next.js Dev Tools" [ref=e200] [cursor=pointer]
  - alert [ref=e204]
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
> 10 |     await expect(table).toHaveScreenshot('library-table.png', { maxDiffPixels: 100 });
     |     ^ Error: A snapshot doesn't exist at /Users/techadmin/Documents/Perfumery/tests/visual.spec.ts-snapshots/library-table-chromium-darwin.png, writing actual.
  11 |   });
  12 | 
  13 |   test('UI Playground Snapshot', async ({ page }) => {
  14 |     await page.goto('/ui-playground');
  15 |     // Compare entire page
  16 |     await expect(page).toHaveScreenshot('ui-playground.png');
  17 |   });
  18 | 
  19 |   // Note: For FormulaVisuals, we'd navigate to a specific formula ID.
  20 |   // E.g., await page.goto('/formulas/some-id'); 
  21 |   // const visuals = page.locator('.recharts-wrapper');
  22 |   // await expect(visuals.first()).toHaveScreenshot('formula-visuals.png');
  23 | });
  24 | 
```