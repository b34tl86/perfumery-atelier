---
name: Atelier — Perfumery Bench
description: A perfumer's compounding record. Exact figures in a quiet, dark-glass interface where the only colour is scent.
colors:
  ink-950: "#0f0e0c"
  ink-900: "#171512"
  ink-850: "#1d1a16"
  ink-800: "#24201b"
  ink-700: "#322c25"
  ink-600: "#403830"
  ink-500: "#52483d"
  bright: "#ede6da"
  dim: "#b3a999"
  mute: "#958b7c"
  jade: "#f4ede1"
  jade-dim: "#8a8072"
  jade-muted: "#2b2620"
  top: "#4cc9e8"
  heart: "#e8749b"
  base: "#e0a458"
  mark-top: "#2b9ab8"
  mark-heart: "#cf4f7b"
  mark-base: "#bb8639"
  ok: "#3fb950"
  warn: "#d29922"
  danger: "#f85149"
typography:
  display:
    fontFamily: "Bodoni Moda, Didot, Bodoni 72, Georgia, serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.25
  headline:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
  title:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.5
  figure:
    fontFamily: "DM Mono, ui-monospace, SF Mono, JetBrains Mono, Menlo, monospace"
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1
    fontFeature: "tnum"
  figure-inline:
    fontFamily: "DM Mono, ui-monospace, SF Mono, JetBrains Mono, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "tnum"
rounded:
  field: "4px"
  control: "6px"
  chip: "12px"
  inset: "16px"
  card: "18px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
components:
  button-default:
    backgroundColor: "{colors.ink-800}"
    textColor: "{colors.dim}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-default-hover:
    textColor: "{colors.bright}"
  button-primary:
    backgroundColor: "{colors.jade}"
    textColor: "{colors.ink-950}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-danger:
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  input:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.bright}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "5px 8px"
  tag:
    backgroundColor: "{colors.ink-800}"
    textColor: "{colors.dim}"
    typography: "{typography.label}"
    rounded: "{rounded.field}"
    padding: "1px 6px"
  card:
    rounded: "{rounded.card}"
    padding: "16px 20px"
  stat:
    textColor: "{colors.bright}"
    typography: "{typography.figure}"
    rounded: "{rounded.card}"
    padding: "14px 16px"
  nav-item:
    textColor: "{colors.dim}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "6px 8px"
  nav-item-active:
    backgroundColor: "{colors.ink-800}"
    textColor: "{colors.bright}"
---

# Design System: Atelier — Perfumery Bench

## Overview

**Creative North Star: "The Lab Notebook"**

Atelier is a compounding record kept by an expert. Every page answers to the numbers on it: parts, grams to weigh, cost per gram, IFRA use, stock. The interface's job is to make those figures exact, aligned and easy to trust. Chrome is quiet warm ink, figures are set in a monospaced face with tabular digits, and nothing decorative competes with a value.

The material is dark bottle glass. Cards are translucent smoked glass over a faint glow of the three notes. That glow, plus the top, heart and base colours of a formula's own structure, is the only colour in the chrome. Status colours (ok, warn, danger) appear only when something needs attention. Ivory, not a hue, marks what is primary.

It must never read as luxury-brand marketing (perfume-ad gloss, hero photography, style over figures) or as a generic SaaS admin (blue buttons, white cards, a dashboard template). It is a working notebook with a refined hand. The one flourish is a Didone title, as on a perfume label.

**Key Characteristics:**
- Warm neutral ink chrome. Colour is reserved for scent and for warnings.
- Figures in DM Mono with tabular numerals, right-aligned down columns.
- Smoked-glass cards over a faint top, heart and base glow.
- Dense by default under a mouse, with larger touch targets at the bench.
- Bodoni Moda for page and formula names only.

## Colors

A warm, near-monochrome ink scale lifted by ivory, with three scent colours and three status colours that carry all the meaning.

### Primary
- **Ivory** (#f4ede1, token `jade`): the one accent. It fills primary buttons, marks focus and highlights the active selection. The token keeps its historical name so every component follows it.
- **Ivory Shadow** (#8a8072, `jade-dim`): the border of primary buttons and of fields at rest-focus.
- **Ivory Wash** (#2b2620, `jade-muted`): a quiet selected background.

### Secondary
The scent palette is the visual identity. It reads as one volatility scale, from volatile to tenacious.
- **Top** (#4cc9e8): top-note tags, labels and the first segment of the scent strip.
- **Heart** (#e8749b): heart-note tags and labels.
- **Base** (#e0a458): base-note tags and labels.
- **Chart marks** (#2b9ab8, #cf4f7b, #bb8639): the deeper `mark-*` steps for filled chart areas and balance bars. They are validated as a categorical palette against the dark chart surface.

### Tertiary
Status, used only when a value needs action.
- **Ok** (#3fb950): within limits, in stock, approved.
- **Warn** (#d29922): near a limit, below reorder, unpriced, short.
- **Danger** (#f85149): out of stock, over an IFRA limit, destructive actions.

### Neutral
- **Ink 950** (#0f0e0c): body background.
- **Ink 900** (#171512): panel surface and field background.
- **Ink 850** (#1d1a16): nested surface and table header.
- **Ink 800** (#24201b): hover surface, default buttons and tags.
- **Ink 700 / 600 / 500** (#322c25, #403830, #52483d): primary, muted and ghost borders.
- **Bright** (#ede6da): primary text.
- **Dim** (#b3a999): secondary text.
- **Mute** (#958b7c): tertiary labels. It clears 4.5:1 on every surface.

### Named Rules
**The Colour Means Scent Rule.** Hue in the chrome is reserved for top, heart and base, and for ok, warn and danger. A new feature never introduces a brand hue. Test: cover the scent strip and the warnings, and the page should be near-monochrome.

**The Validated Marks Rule.** Chart `mark-*` colours are not hand-tuned. Rerun the CVD and contrast check before changing them.

**The Bright Bench Rule.** A scoped light theme (`data-theme="light"`, cool paper white with darkened accents that clear 4.5:1) exists for spec sheets read under bench lighting. Print always goes black on white with no chrome.

## Typography

**Display font:** Bodoni Moda (Didot, Bodoni 72, Georgia fallback). This is the Didone of perfume labels, used for page titles and formula or accord names only.
**Body font:** DM Sans (system sans fallback). Calm and compact, it carries every label, control and sentence.
**Figure font:** DM Mono (SF Mono, JetBrains Mono fallback). It is used for every number that is compared, with tabular numerals.

### Hierarchy
- **Display** (500, 28px, 1.25): page titles through `PageHeader`. Formula and accord names on their own page run larger in the same face.
- **Headline** (600, 17px, 1.3): glass card headings on the Bench.
- **Title** (600, 14px, -0.01em): panel headings.
- **Body** (400, 12px, 1.55): the compact base size for everything else. `text-sm` is 13px and `text-xs` is 11.5px.
- **Label** (500, 11px): field labels, column headers, tags and sidebar items. In Frost and Graphite, column headers, sidebar groups and figure labels are small mono capitals (`m-cap`), and note and status tags are neutral pills with a coloured dot (`m-tag`). In Atlas they stay sentence case and tinted. Field labels are sentence case everywhere.
- **Figure** (DM Mono 400, 22px): stat values. Inline figures run at body size in DM Mono.

### Named Rules
**The Tabular Figures Rule.** Any number compared down a column or across tiles uses the `num` class (DM Mono with tabular numerals). A verdict word such as "Sufficient" or "None over" stays in the sans face.

**The 11px Floor Rule.** No text is smaller than 11px. On coarse pointers, form text grows to 16px so iOS never zooms on focus.

## Layout

- **Shell:** a fixed left sidebar, 200px wide or 56px collapsed, from the `lg` breakpoint (1024px). Below that it becomes a 47px top bar (`--app-bar`) with a drawer.
- **Content:** `main` is centred at a maximum of 1600px, with 16px side padding (24px from `lg`) and 20px top padding.
- **Rhythm:** a 4px base. Common steps are 8px and 12px inside groups and 16px to 24px between groups and cards. Card interiors use 16px by 20px.
- **Density:** tables are dense on purpose. Under a mouse, row controls are small. On coarse pointers the `.tap` class extends a 44px hit area without changing the visual size, and `.bench-form` controls grow to at least 38px.
- **Breakpoints:** `sm` 640px (`40rem`, where the formula sheet restacks each line into a name row and a four-figure row), `lg` 1024px (sidebar), up to the 1600px cap.
- **Safe areas:** the body pads by `env(safe-area-inset-*)` so home-screen installs clear the status bar.

## Elevation & Depth

Depth comes from layered translucent glass, not drop shadows. Cards are a 127° gradient of warm ink at 88% to 62% opacity with `backdrop-filter: blur(40px)` and a 1px ivory hairline at 7% alpha. Behind every page sits a fixed backdrop of three soft radial glows: top at the upper right, heart in the middle and base at the lower left, at 5% to 8% alpha. Insets, used for nested tiles, are a darker glass.

### Shadow Vocabulary
- **Chip lift** (`0 6px 18px -8px rgb(244 237 225 / 0.45)`): the ivory icon chip on Bench figures only.
- **Primary button** (`shadow-sm`): a faint lift on the one primary action.

### Named Rules
**The Glass Not Shadow Rule.** Separate layers with translucency, hairlines and tonal steps. Never add ambient drop shadows to cards.

## Shapes

Corners scale with the size of the object:
- 4px on fields and tags
- 6px on buttons and nav items
- 12px on icon chips
- 16px on inset tiles
- 18px on glass cards
- fully round on bars, meters and the balance bar

Borders are 1px. Ink 700 is used inside panels and ivory at 7% alpha on glass. Tables use bottom rules only (`white/5`), with no vertical rules.

## Components

### Buttons
Quiet, compact and level: one height per size, whatever the variant, so a row of buttons lines up.
- **Default:** Ink 800 fill, Ink 600 border, Dim text. On hover the text turns Bright and the border Ink 500. Sizes are `md` (6px 12px, 11.5px) and `sm` (4px 8px, 11px).
- **Primary:** Ivory fill, Ink 950 text, semibold, with an Ivory Shadow border. Hover brightens to 110%. There is one per view.
- **Danger:** a red text and border tint on a 10% red wash, with a 20% wash on hover.
- **Disabled:** 40% opacity.

### Inputs
Fields are Ink 900 with an Ink 700 border, 4px radius and 12px text. Focus turns the border Ivory with no glow ring. Invalid fields get a Danger border, and warning fields get a 55% Warn border. Focus outranks both. The search field adds a 12px magnifier and a clear button, and Escape clears it.

### Tags
- **Note tags:** a 10% wash of the note colour, the note colour as text and a 25% border, at 11px, capitalised.
- **Status tags:** concept is neutral, trial is top-blue, refining is warn, approved is ok and archived is mute.
- **Plain tags:** Ink 800 with an Ink 600 border and Dim text, at 11px.

### Cards and Panels
`Panel` is a glass card with an optional header row: a 14px semibold title, a right-hand action slot and a `white/5` rule beneath. `Stat` is a glass tile with an 11px Dim label, a 22px figure and an 11px Mute sub-line. Tone colours the figure (warn, danger or ok).

### Navigation
The sidebar groups are Library, Formulation, Make and System, with 11px items, an icon and right-aligned counts. The Shopping count is a warn badge. The active item gets an Ink 800 fill, Bright text and an Ivory icon. It collapses to a 56px icon rail. Below `lg` it becomes a top bar and drawer.

### Signature Components
- **Scent Strip:** a formula's structure as one band of top, heart and base by share of mass, with each share named beneath. It sits under every formula and accord name and is the one place the page is in colour.
- **Balance Bar:** three separated, rounded segments in `mark-*` colours that grow in from the left (`bar-in`, 900ms).
- **Gauge:** a 270° ring that sweeps to its value once on load.
- **Formula Sheet:** the dense parts, dilution, %, weigh and cost table. Below 640px it restacks each line into a name row and a four-figure row, and print keeps it as a table.

## Do's and Don'ts

### Do:
- **Do** keep every compared number in DM Mono with tabular numerals and right-align it.
- **Do** reserve hue for top (#4cc9e8), heart (#e8749b) and base (#e0a458), and for ok, warn and danger.
- **Do** use Ivory (#f4ede1) for the single primary action and for focus.
- **Do** separate layers with glass, hairlines and tonal ink steps.
- **Do** give touch users 44px hit areas with `.tap` and 38px or larger `.bench-form` controls while keeping mouse density.
- **Do** respect `prefers-reduced-motion`. Every entry animation stops under it.
- **Do** keep text at 11px or above.

### Don't:
- **Don't** make it look like luxury-brand marketing: no hero photography, gloss or style that outranks the figures. One exception: the screens before sign-in show a photograph of a perfumer's desk by lamplight (`LampScene`, `lamp.css`). No figures are shown there, and it never appears inside the app.
- **Don't** make it look like a generic SaaS admin: no blue primary buttons, white cards or template dashboards.
- **Don't** introduce a brand hue or recolour status to decorate.
- **Don't** add ambient drop shadows to cards.
- **Don't** uppercase a label by hand. Use `m-cap`, which leaves Atlas and field labels in sentence case.
- **Don't** hand-tune the `mark-*` chart colours without revalidating them.
