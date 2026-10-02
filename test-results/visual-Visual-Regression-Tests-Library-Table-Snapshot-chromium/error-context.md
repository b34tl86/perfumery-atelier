# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: visual.spec.ts >> Visual Regression Tests >> Library Table Snapshot
- Location: tests/visual.spec.ts:4:7

# Error details

```
Error: expect(locator).toHaveScreenshot(expected) failed

Locator: locator('table')
  Expected an image 1046px by 133px, received 1049px by 734px. 618133 pixels (ratio 0.81 of all image pixels) are different.

  Snapshot: library-table.png

Call log:
  - Expect "toHaveScreenshot(library-table.png)" locator('table') with timeout 5000ms
    - verifying given screenshot expectation
  - waiting for locator('table')
    - locator resolved to <table class="w-full border-collapse text-xs min-w-max">…</table>
  - taking element screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - attempting scroll into view action
    - waiting for element to be stable
  - Expected an image 1046px by 133px, received 1049px by 734px. 618133 pixels (ratio 0.81 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - waiting for locator('table')
    - locator resolved to <table class="w-full border-collapse text-xs min-w-max">…</table>
  - taking element screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - attempting scroll into view action
    - waiting for element to be stable
  - captured a stable screenshot
  - Expected an image 1046px by 133px, received 1049px by 734px. 618133 pixels (ratio 0.81 of all image pixels) are different.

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
    - generic [ref=e101]:
      - generic [ref=e102]:
        - heading "FORMULAS — 14" [level=2] [ref=e103]
        - generic [ref=e104]:
          - button "Select" [ref=e105]
          - button "Import / Export ▾" [ref=e107]
          - button "+ New formula" [ref=e108]
      - generic [ref=e109]:
        - generic [ref=e110]:
          - generic [ref=e111]: Search
          - textbox "Search formulas..." [ref=e116]
        - generic [ref=e117]:
          - generic [ref=e118]: Classes
          - combobox [ref=e119]:
            - option "All" [selected]
            - option "Original"
            - option "Bought"
            - option "Public"
            - option "Study"
            - option "Availability check"
        - generic [ref=e120]:
          - generic [ref=e121]: Status
          - combobox [ref=e122]:
            - option "All" [selected]
            - option "Concept"
            - option "Trial"
            - option "Refining"
            - option "Approved"
            - option "Archived"
        - generic [ref=e123]:
          - generic [ref=e124]: Availability
          - combobox [ref=e125]:
            - option "All" [selected]
            - option "Ready"
            - option "Missing materials"
            - option "Partial availability"
      - table [ref=e127]:
        - rowgroup [ref=e128]:
          - row [ref=e129]:
            - columnheader "FORMULA" [ref=e130]
            - columnheader "STATUS" [ref=e131]
            - columnheader "VER" [ref=e132]
            - columnheader "CONC %" [ref=e133]
            - columnheader "LINES" [ref=e134]
            - columnheader "STRUCTURE T / H / B" [ref=e135]
            - columnheader "AED/G CPD" [ref=e136]
            - columnheader "IFRA" [ref=e137]
            - columnheader "UPDATED" [ref=e138]
            - columnheader [ref=e139]
        - rowgroup [ref=e140]:
          - row [ref=e141] [cursor=pointer]:
            - cell "Creed - Green Irish Tweed TF Imported composition." [ref=e142]:
              - generic [ref=e143]:
                - generic [ref=e144]:
                  - link "Creed - Green Irish Tweed" [ref=e145]:
                    - /url: /formulas/muqlaw3orzhkdu
                  - generic [ref=e146]: TF
                - generic [ref=e147]: Imported composition.
            - cell "concept" [ref=e148]
            - cell "1" [ref=e150]
            - cell "20.0" [ref=e151]
            - cell "30" [ref=e152]
            - cell "49.8 / 48.0 / 2.2" [ref=e153]:
              - generic [ref=e154]:
                - generic "top 49.8% · heart 48.0% · base 2.2%" [ref=e155]
                - generic [ref=e159]:
                  - generic [ref=e160]: "49.8"
                  - generic [ref=e161]: /
                  - generic [ref=e162]: "48.0"
                  - generic [ref=e163]: /
                  - generic [ref=e164]: "2.2"
            - cell "AED0.454" [ref=e165]
            - cell "—" [ref=e166]
            - cell "2026-10-02" [ref=e167]
            - cell [ref=e168]:
              - button "×" [ref=e169]
          - row [ref=e170] [cursor=pointer]:
            - cell "Gucci - Guilty Woman TF Imported composition." [ref=e171]:
              - generic [ref=e172]:
                - generic [ref=e173]:
                  - link "Gucci - Guilty Woman" [ref=e174]:
                    - /url: /formulas/muql8lntj8ju6a
                  - generic [ref=e175]: TF
                - generic [ref=e176]: Imported composition.
            - cell "concept" [ref=e177]
            - cell "1" [ref=e179]
            - cell "20.0" [ref=e180]
            - cell "39" [ref=e181]
            - cell "0.5 / 55.0 / 44.5" [ref=e182]:
              - generic [ref=e183]:
                - generic "top 0.5% · heart 55.0% · base 44.5%" [ref=e184]
                - generic [ref=e188]:
                  - generic [ref=e189]: "0.5"
                  - generic [ref=e190]: /
                  - generic [ref=e191]: "55.0"
                  - generic [ref=e192]: /
                  - generic [ref=e193]: "44.5"
            - cell "AED0.441" [ref=e194]
            - cell "—" [ref=e195]
            - cell "2026-10-02" [ref=e196]
            - cell [ref=e197]:
              - button "×" [ref=e198]
          - row [ref=e199] [cursor=pointer]:
            - cell "Parfum De Marley - Dorval Type Formula TF Imported composition." [ref=e200]:
              - generic [ref=e201]:
                - generic [ref=e202]:
                  - link "Parfum De Marley - Dorval Type Formula" [ref=e203]:
                    - /url: /formulas/muql423oasy2on
                  - generic [ref=e204]: TF
                - generic [ref=e205]: Imported composition.
            - cell "concept" [ref=e206]
            - cell "1" [ref=e208]
            - cell "20.0" [ref=e209]
            - cell "31" [ref=e210]
            - cell "5.3 / 52.0 / 42.7" [ref=e211]:
              - generic [ref=e212]:
                - generic "top 5.3% · heart 52.0% · base 42.7%" [ref=e213]
                - generic [ref=e217]:
                  - generic [ref=e218]: "5.3"
                  - generic [ref=e219]: /
                  - generic [ref=e220]: "52.0"
                  - generic [ref=e221]: /
                  - generic [ref=e222]: "42.7"
            - cell "AED0.156" [ref=e223]
            - cell "—" [ref=e224]
            - cell "2026-10-02" [ref=e225]
            - cell [ref=e226]:
              - button "×" [ref=e227]
          - row [ref=e228] [cursor=pointer]:
            - cell "Davidoff - Cool Water Man Type TF Imported composition." [ref=e229]:
              - generic [ref=e230]:
                - generic [ref=e231]:
                  - link "Davidoff - Cool Water Man Type" [ref=e232]:
                    - /url: /formulas/muqkchdszvjqnk
                  - generic [ref=e233]: TF
                - generic [ref=e234]: Imported composition.
            - cell "concept" [ref=e235]
            - cell "1" [ref=e237]
            - cell "20.0" [ref=e238]
            - cell "26" [ref=e239]
            - cell "24.3 / 62.4 / 13.3" [ref=e240]:
              - generic [ref=e241]:
                - generic "top 24.3% · heart 62.4% · base 13.3%" [ref=e242]
                - generic [ref=e246]:
                  - generic [ref=e247]: "24.3"
                  - generic [ref=e248]: /
                  - generic [ref=e249]: "62.4"
                  - generic [ref=e250]: /
                  - generic [ref=e251]: "13.3"
            - cell "AED0.613" [ref=e252]
            - cell "—" [ref=e253]
            - cell "2026-10-02" [ref=e254]
            - cell [ref=e255]:
              - button "×" [ref=e256]
          - row [ref=e257] [cursor=pointer]:
            - cell "Ex Nihilo - Fleur Narcotique TF Imported composition." [ref=e258]:
              - generic [ref=e259]:
                - generic [ref=e260]:
                  - link "Ex Nihilo - Fleur Narcotique" [ref=e261]:
                    - /url: /formulas/muqk65c7c4jtqn
                  - generic [ref=e262]: TF
                - generic [ref=e263]: Imported composition.
            - cell "concept" [ref=e264]
            - cell "1" [ref=e266]
            - cell "20.0" [ref=e267]
            - cell "25" [ref=e268]
            - cell "0.0 / 69.3 / 30.6" [ref=e269]:
              - generic [ref=e270]:
                - generic "top 0.0% · heart 69.3% · base 30.6%" [ref=e271]
                - generic [ref=e275]:
                  - generic [ref=e276]: "0.0"
                  - generic [ref=e277]: /
                  - generic [ref=e278]: "69.3"
                  - generic [ref=e279]: /
                  - generic [ref=e280]: "30.6"
            - cell "AED0.036" [ref=e281]
            - cell "1 over" [ref=e282]
            - cell "2026-10-02" [ref=e284]
            - cell [ref=e285]:
              - button "×" [ref=e286]
          - row [ref=e287] [cursor=pointer]:
            - cell "Montale - Arabian Tonka Type Formula Imported composition." [ref=e288]:
              - generic [ref=e289]:
                - link "Montale - Arabian Tonka Type Formula" [ref=e291]:
                  - /url: /formulas/muqj3c1xo3xzkz
                - generic [ref=e292]: Imported composition.
            - cell "concept" [ref=e293]
            - cell "1" [ref=e295]
            - cell "20.0" [ref=e296]
            - cell "32" [ref=e297]
            - cell "0.3 / 72.3 / 27.3" [ref=e298]:
              - generic [ref=e299]:
                - generic "top 0.3% · heart 72.3% · base 27.3%" [ref=e300]
                - generic [ref=e304]:
                  - generic [ref=e305]: "0.3"
                  - generic [ref=e306]: /
                  - generic [ref=e307]: "72.3"
                  - generic [ref=e308]: /
                  - generic [ref=e309]: "27.3"
            - cell "AED0.230" [ref=e310]
            - cell "—" [ref=e311]
            - cell "2026-10-02" [ref=e312]
            - cell [ref=e313]:
              - button "×" [ref=e314]
          - row [ref=e315] [cursor=pointer]:
            - cell "Sospiro - Vibrato Type Formula Imported composition." [ref=e316]:
              - generic [ref=e317]:
                - link "Sospiro - Vibrato Type Formula" [ref=e319]:
                  - /url: /formulas/muqj1nlght94p2
                - generic [ref=e320]: Imported composition.
            - cell "concept" [ref=e321]
            - cell "1" [ref=e323]
            - cell "20.0" [ref=e324]
            - cell "37" [ref=e325]
            - cell "0.0 / 83.2 / 16.8" [ref=e326]:
              - generic [ref=e327]:
                - generic "top 0.0% · heart 83.2% · base 16.8%" [ref=e328]
                - generic [ref=e331]:
                  - generic [ref=e332]: "0.0"
                  - generic [ref=e333]: /
                  - generic [ref=e334]: "83.2"
                  - generic [ref=e335]: /
                  - generic [ref=e336]: "16.8"
            - cell "AED0.151" [ref=e337]
            - cell "—" [ref=e338]
            - cell "2026-10-02" [ref=e339]
            - cell [ref=e340]:
              - button "×" [ref=e341]
          - row [ref=e342] [cursor=pointer]:
            - cell "Comme des Garcons - 2 Man Comme des Garcons Type Formula Imported composition." [ref=e343]:
              - generic [ref=e344]:
                - link "Comme des Garcons - 2 Man Comme des Garcons Type Formula" [ref=e346]:
                  - /url: /formulas/muqiyzlznmy5fa
                - generic [ref=e347]: Imported composition.
            - cell "concept" [ref=e348]
            - cell "1" [ref=e350]
            - cell "20.0" [ref=e351]
            - cell "32" [ref=e352]
            - cell "4.0 / 84.3 / 11.7" [ref=e353]:
              - generic [ref=e354]:
                - generic "top 4.0% · heart 84.3% · base 11.7%" [ref=e355]
                - generic [ref=e359]:
                  - generic [ref=e360]: "4.0"
                  - generic [ref=e361]: /
                  - generic [ref=e362]: "84.3"
                  - generic [ref=e363]: /
                  - generic [ref=e364]: "11.7"
            - cell "AED0.065" [ref=e365]
            - cell "—" [ref=e366]
            - cell "2026-10-02" [ref=e367]
            - cell [ref=e368]:
              - button "×" [ref=e369]
          - row [ref=e370] [cursor=pointer]:
            - cell "Parfum De Marley - Haltane Imported composition." [ref=e371]:
              - generic [ref=e372]:
                - link "Parfum De Marley - Haltane" [ref=e374]:
                  - /url: /formulas/muqix9k4dguvak
                - generic [ref=e375]: Imported composition.
            - cell "concept" [ref=e376]
            - cell "1" [ref=e378]
            - cell "20.0" [ref=e379]
            - cell "25" [ref=e380]
            - cell "4.8 / 73.7 / 21.5" [ref=e381]:
              - generic [ref=e382]:
                - generic "top 4.8% · heart 73.7% · base 21.5%" [ref=e383]
                - generic [ref=e387]:
                  - generic [ref=e388]: "4.8"
                  - generic [ref=e389]: /
                  - generic [ref=e390]: "73.7"
                  - generic [ref=e391]: /
                  - generic [ref=e392]: "21.5"
            - cell "AED0.184" [ref=e393]
            - cell "1 over" [ref=e394]
            - cell "2026-10-02" [ref=e396]
            - cell [ref=e397]:
              - button "×" [ref=e398]
          - row [ref=e399] [cursor=pointer]:
            - cell "Guy Laroche - Drakkar Noir Imported composition." [ref=e400]:
              - generic [ref=e401]:
                - link "Guy Laroche - Drakkar Noir" [ref=e403]:
                  - /url: /formulas/muq20oqstsw3gf
                - generic [ref=e404]: Imported composition.
            - cell "concept" [ref=e405]
            - cell "1" [ref=e407]
            - cell "20.0" [ref=e408]
            - cell "23" [ref=e409]
            - cell "38.7 / 40.4 / 21.0" [ref=e410]:
              - generic [ref=e411]:
                - generic "top 38.7% · heart 40.4% · base 21.0%" [ref=e412]
                - generic [ref=e416]:
                  - generic [ref=e417]: "38.7"
                  - generic [ref=e418]: /
                  - generic [ref=e419]: "40.4"
                  - generic [ref=e420]: /
                  - generic [ref=e421]: "21.0"
            - cell "AED0.454" [ref=e422]
            - cell "1 over" [ref=e423]
            - cell "2026-10-01" [ref=e425]
            - cell [ref=e426]:
              - button "×" [ref=e427]
          - row [ref=e428] [cursor=pointer]:
            - cell "Dior - Dior Homme Cologne 2022 Imported composition." [ref=e429]:
              - generic [ref=e430]:
                - link "Dior - Dior Homme Cologne 2022" [ref=e432]:
                  - /url: /formulas/muq1zokcemgndu
                - generic [ref=e433]: Imported composition.
            - cell "concept" [ref=e434]
            - cell "1" [ref=e436]
            - cell "20.0" [ref=e437]
            - cell "20" [ref=e438]
            - cell "28.5 / 65.2 / 6.3" [ref=e439]:
              - generic [ref=e440]:
                - generic "top 28.5% · heart 65.2% · base 6.3%" [ref=e441]
                - generic [ref=e445]:
                  - generic [ref=e446]: "28.5"
                  - generic [ref=e447]: /
                  - generic [ref=e448]: "65.2"
                  - generic [ref=e449]: /
                  - generic [ref=e450]: "6.3"
            - cell "AED0.139" [ref=e451]
            - cell "—" [ref=e452]
            - cell "2026-10-01" [ref=e453]
            - cell [ref=e454]:
              - button "×" [ref=e455]
          - row [ref=e456] [cursor=pointer]:
            - cell "Orto Parissi - Bergamask Imported composition." [ref=e457]:
              - generic [ref=e458]:
                - link "Orto Parissi - Bergamask" [ref=e460]:
                  - /url: /formulas/muq1vjc1kpixxu
                - generic [ref=e461]: Imported composition.
            - cell "concept" [ref=e462]
            - cell "1" [ref=e464]
            - cell "20.0" [ref=e465]
            - cell "9" [ref=e466]
            - cell "43.0 / 16.0 / 41.0" [ref=e467]:
              - generic [ref=e468]:
                - generic "top 43.0% · heart 16.0% · base 41.0%" [ref=e469]
                - generic [ref=e473]:
                  - generic [ref=e474]: "43.0"
                  - generic [ref=e475]: /
                  - generic [ref=e476]: "16.0"
                  - generic [ref=e477]: /
                  - generic [ref=e478]: "41.0"
            - cell "AED0.013" [ref=e479]
            - cell "—" [ref=e480]
            - cell "2026-10-01" [ref=e481]
            - cell [ref=e482]:
              - button "×" [ref=e483]
          - row [ref=e484] [cursor=pointer]:
            - cell [ref=e485]:
              - generic [ref=e486]:
                - link "Orto Parissi - Megamare" [ref=e488]:
                  - /url: /formulas/muq1qjkcnm5mrs
                - generic [ref=e489]: "Top notes: **Citrus Ocean Burst** A **sharp rush of bergamot and bright lemon** mingles with a **salty marine breeze** and **cold mineral air**. **Transparent aquatic facets** shimmer through the opening, delivering an **immediate deep-ocean freshness** that feels bold, clean, and unmistakably powerful. _First impression: A blast of cold sea air rising from dark blue water._. Heart notes: **Seaweed Hedione Wave** A striking heart of **green seaweed, airy hedione, and aquatic calone** creates a **briny oceanic core** that feels both luminous and mysterious. The scent turns deeper and more atmospheric, evoking **salt-crusted rocks, open water, and iodine-kissed marine darkness**. Base notes: **Ambrox Cedar Drift** **Radiant ambroxan** unfolds through **dry cedarwood** and **clean sensual musk**, leaving a **long-lasting salty woody trail** that clings to the skin with remarkable presence. The drydown is expansive, mineral, and addictive, with an **endless oceanic aura** that lingers for hours. _Drydown: Musky cedar and ambrox wrapped in cold marine depth._."
            - cell "concept" [ref=e490]
            - cell "1" [ref=e492]
            - cell "20.0" [ref=e493]
            - cell "19" [ref=e494]
            - cell "1.8 / 31.5 / 66.7" [ref=e495]:
              - generic [ref=e496]:
                - generic "top 1.8% · heart 31.5% · base 66.7%" [ref=e497]
                - generic [ref=e501]:
                  - generic [ref=e502]: "1.8"
                  - generic [ref=e503]: /
                  - generic [ref=e504]: "31.5"
                  - generic [ref=e505]: /
                  - generic [ref=e506]: "66.7"
            - cell "AED0.389" [ref=e507]
            - cell "—" [ref=e508]
            - cell "2026-10-01" [ref=e509]
            - cell [ref=e510]:
              - button "×" [ref=e511]
          - row [ref=e512] [cursor=pointer]:
            - cell "Maison Francis Kurkdjian - Baccarat Rouge Extrait Type Formula Imported composition." [ref=e513]:
              - generic [ref=e514]:
                - link "Maison Francis Kurkdjian - Baccarat Rouge Extrait Type Formula" [ref=e516]:
                  - /url: /formulas/muq0ypxhugb901
                - generic [ref=e517]: Imported composition.
            - cell "concept" [ref=e518]
            - cell "1" [ref=e520]
            - cell "20.0" [ref=e521]
            - cell "21" [ref=e522]
            - cell "0.0 / 85.5 / 14.5" [ref=e523]:
              - generic [ref=e524]:
                - generic "top 0.0% · heart 85.5% · base 14.5%" [ref=e525]
                - generic [ref=e529]:
                  - generic [ref=e530]: "0.0"
                  - generic [ref=e531]: /
                  - generic [ref=e532]: "85.5"
                  - generic [ref=e533]: /
                  - generic [ref=e534]: "14.5"
            - cell "AED0.037" [ref=e535]
            - cell "—" [ref=e536]
            - cell "2026-10-01" [ref=e537]
            - cell [ref=e538]:
              - button "×" [ref=e539]
  - button "Open Next.js Dev Tools" [ref=e545] [cursor=pointer]
  - alert [ref=e549]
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
     |                         ^ Error: expect(locator).toHaveScreenshot(expected) failed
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