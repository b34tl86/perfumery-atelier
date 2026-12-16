---
version: 1
slug: "src-components-benchdashboard-tsx"
primary_target: "src/components/BenchDashboard.tsx"
related_targets: ["src/app/page.tsx","src/app/globals.css"]
---

## Scope

The Bench (home dashboard, `src/app/page.tsx` + `BenchDashboard`) first, then the app shell and the Library pages (Materials, Shopping, Inspired oils) through the shared tokens. Replacement world: the dark glass world is retired.

Mode: Operate. Audience: one perfumer whose hobby is becoming a business, at a desk first, then at the bench. Job: tell me what to act on, get me back to work, show how things stand, find anything fast.

## Direction contract

- **THESIS:** The Bench is the sourcing atlas of one perfumer's shelf: every material is a mapped cell in its odour family's colour, and its state is drawn in the cell's form. It refuses the category default of KPI cards, gauges and a blue accent.
- **OWN-WORLD:** A sand ground (#f4efe4) with paper panels (#fbf8f1) ruled by 1px tan lines, square corners, and no shadow, blur or glass. A deep green-black rail (#1f2a24) holds the navigation. Odour families wear earth colours (woody umber, floral madder, citrus ochre, resinous amber, herbal green and so on). Top, heart and base stay teal, madder and umber. Indigo (#2e3a87) is the one reserved ink, used only for your next action, the focus ring and the current item. Source Serif 4 sets headings and italic material names; Public Sans is the UI face; Red Hat Mono sets every figure.
- **STORY:** You open the Bench and read one sentence saying what is wrong. You review the near-limit formula or order the out-of-stock material straight from the primed top row. You see at a glance which families are running low on the shelf map, and you jump back into the formula you were working on.
- **FIRST VIEWPORT:** Rail on the left (224px). The page heading "Bench", the date and one interpretive sentence. A 4-cell figures strip: above reorder, restock estimate, shelf value, live formulas within IFRA. Below it, two columns. On the left, "Needs you" with tabs (All / Order / Review / Fix) and ranked rows (family swatch, italic name, the formula it serves, quantity, one indigo action). The top row is primed and tinted indigo. On the right, "The shelf, by family", one cell per material (solid stocked, hatched below reorder, outline out of stock), and under it "Jump back in", with recent formulas on equal-scale top, heart and base bands. The primary action is the top row's indigo button.
- **FORM:** Origin atlas, position 5 of the grounded list (re-roll round 1). seed:4ac9437fbcde8349. Raises: state in form as well as colour; equal-scale structure bands; each sentence followed by its proof rows; one reserved ink for the next action; one cell unit runs the page; the top item is open and primed.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Constraints

- No new dependencies (Recharts is already present). Keep every existing route, function, privacy blur and print stylesheet.
- Chosen sketch: `.impeccable/mocks/decision/assigned.html`.
- The phone view stacks: Needs you first, then the shelf map, then Jump back in.

## Open decisions

- Whether accord "Compare side by side" (a 404 today) is hidden or built.

## Schemes (user decision, after the first build)

The user found the atlas contrast tiring and asked for normal light and dark themes as built-in options in Settings. The app now has three schemes (light by default, dark, and atlas), stored in the `theme` cookie and applied on `<html data-scheme>` by the server. The atlas's structure (Needs you, shelf map, Jump back in, family swatches, italic names) is shared by every scheme; only the palette changes. The dark rail belongs to the atlas scheme only.
