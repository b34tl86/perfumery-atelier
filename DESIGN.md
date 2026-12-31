---
name: Atelier — Perfumery Bench
description: A perfumer's compounding record. Exact figures on a quiet, machined graphite bench, where colour means scent, status or signal.
colors:
  ink-950: "#0e0f11"
  ink-900: "#1a1c1f"
  ink-850: "#202226"
  ink-800: "#2c2f34"
  ink-700: "#33363d"
  ink-600: "#454952"
  ink-500: "#5e646d"
  bright: "#f2f3f5"
  dim: "#b9bec6"
  mute: "#8c929a"
  jade: "#f2f3f5"
  jade-dim: "#8494e8"
  jade-muted: "#24293d"
  accent: "#b9c6ff"
  on-accent: "#131416"
  ember: "#ff5b3d"
  well: "#101113"
  top: "#4cc9e8"
  heart: "#e8749b"
  base: "#e0a458"
  mark-top: "#2b9ab8"
  mark-heart: "#cf4f7b"
  mark-base: "#bb8639"
  ok: "#5fd38d"
  warn: "#f0b452"
  danger: "#ff8d78"
typography:
  display:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.375
  body:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Geist Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "11px"
    fontWeight: 400
    letterSpacing: "0.1em"
  figure:
    fontFamily: "Outfit, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(24px, 2.2vw, 36px)"
    fontWeight: 300
    lineHeight: 1
    letterSpacing: "-0.035em"
    fontFeature: "tnum"
  figure-inline:
    fontFamily: "Geist Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
rounded:
  xs: "6px"
  sm: "8px"
  field: "10px"
  md: "12px"
  lg: "14px"
  toolbar: "18px"
  xl: "20px"
  2xl: "28px"
  stage: "32px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "3.5": "14px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
components:
  button-default:
    textColor: "{colors.bright}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  button-primary:
    backgroundColor: "{colors.jade}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  button-danger:
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  input:
    backgroundColor: "{colors.well}"
    textColor: "{colors.bright}"
    rounded: "{rounded.field}"
    padding: "6px 10px"
  chip:
    backgroundColor: "{colors.ink-850}"
    textColor: "{colors.bright}"
    typography: "{typography.figure-inline}"
    rounded: "{rounded.pill}"
    height: "28px"
  chip-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    height: "28px"
  card:
    backgroundColor: "{colors.ink-850}"
    rounded: "{rounded.2xl}"
    padding: "22px 24px"
  stat:
    textColor: "{colors.bright}"
    typography: "{typography.figure}"
    rounded: "{rounded.2xl}"
    padding: "16px 20px"
  nav-item:
    textColor: "{colors.dim}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 12px"
  nav-item-active:
    textColor: "{colors.bright}"
---

# Design System: Atelier — Perfumery Bench

## Overview

**Creative North Star: "The Lab Notebook"**

Atelier is a compounding record kept by an expert. Every page answers to the numbers on it: parts, grams to weigh, cost per gram, IFRA use, stock. The interface's job is to make those figures exact, aligned and easy to trust. Chrome is quiet graphite, compared figures are set in a monospaced face with tabular digits, and nothing decorative competes with a value.

The material is a machined instrument, after the Mullion kit. Panels, cards and buttons are solid plates with a fine lit rim along the top edge, set on a darker ground, and fields are recessed wells. One signal colour glows where the bench points at something: the open page, a count, a batch that is ready. It is periwinkle unless the owner picks another in Settings.

The app ships three schemes, picked in Settings: **Graphite** (dark, the default), **Frost** (light) and **Atlas** (paper and sand, with indigo for the next action). The values in this file are Graphite's. All three share the same token names in `src/app/globals.css`, so a component is written once, with tokens, and never with a literal colour.

It must never read as luxury-brand marketing (perfume-ad gloss, hero photography, style over figures) or as a generic SaaS admin (blue buttons, a dashboard template). It is a working notebook with a refined hand.

**Key Characteristics:**
- Neutral graphite chrome. Colour is reserved for scent, status and one signal.
- Compared figures in Geist Mono with tabular numerals, right-aligned down columns.
- Machined plates with a lit rim, over a darker stage.
- The page's name is small, because the menu already says it. The height goes to the work.
- Dense by default under a mouse, with larger touch targets at the bench.

## Colors

A cool, near-monochrome graphite scale, with three scent colours, three status colours and one signal.

### Primary
- **Action White** (#f2f3f5, token `jade`): the one primary button of a view, and the focus ring. In Frost it is ink black and in Atlas indigo. The token keeps its historical name.
- **Signal Periwinkle** (#b9c6ff, `accent`, from `--m-accent`): glowing marks only, such as the open page's pip, count badges and a ready batch. The owner can change it to lime (#d4f54a), mint (#9be8c8) or amber (#ffc46b), so never write its value into a component. Text on it is `on-accent` (#131416).
- **Periwinkle Edge** (#8494e8, `jade-dim`) and **Periwinkle Wash** (#24293d, `jade-muted`): the border of a field in focus, and a quiet selected background. Both follow the chosen signal.

### Secondary
The scent palette reads as one volatility scale, from volatile to tenacious.
- **Top** (#4cc9e8), **Heart** (#e8749b) and **Base** (#e0a458): the scent strip and its labels.
- **Chart marks** (#2b9ab8, #cf4f7b, #bb8639): the deeper `mark-*` steps, for filled chart areas, balance bars and the dot in a note tag.
- **Odour families** (`--color-fam-*`, 18 earth colours): swatches and family tiles only, never text.

### Tertiary
Status, used only when a value needs attention.
- **Ok** (#5fd38d): within limits, in stock, approved.
- **Warn** (#f0b452): near a limit, below reorder, unpriced, short.
- **Danger** (#ff8d78): out of stock, over an IFRA limit, destructive actions.
- **Ember** (#ff5b3d, `--m-ember`): a small dot that says something is wrong or waiting. Never text.

### Neutral
- **Ink 950** (#0e0f11): the ground behind everything.
- **Ink 900 / 850** (#1a1c1f, #202226): panel and card faces.
- **Ink 800** (#2c2f34): raised and hover surfaces.
- **Ink 700 / 600 / 500** (#33363d, #454952, #5e646d): borders, from quiet to strong.
- **Bright** (#f2f3f5), **Dim** (#b9bec6), **Mute** (#8c929a): primary, secondary and tertiary text. Mute clears 4.5:1 on Ink 950, 900 and 850 but not on Ink 800 (4.3:1), so use Dim there.

### Named Rules
**The Colour Means Something Rule.** Hue in the chrome is reserved for scent, for status and for the one signal. A new feature never introduces a hue of its own. Test: cover those three, and the page should be near-monochrome.

**The Validated Marks Rule.** Chart `mark-*` colours are not hand-tuned. Rerun the colour-blindness and contrast check before changing them.

**The Three Schemes Rule.** Anything new is looked at in Graphite, Frost and Atlas. Print always goes black on white with no chrome.

## Typography

**Display and body font:** Outfit (system sans fallback). One geometric sans carries names, controls and sentences, by weight and size.
**Figure and label font:** Geist Mono (SF Mono, Menlo fallback). It sets every number that is compared, and the small capital labels.

### Hierarchy
- **Display** (500, 28px, -0.025em): the name of a formula or accord on its own page. Only pages outside the menu, such as "Not found", use a large title (400, 36px, 44px from `sm`).
- **Headline** (500, 18px, -0.01em): card and panel headings.
- **Title** (500, 15px): an item inside a card, such as a reminder.
- **Body** (400, 14px, 1.4): sentences. Tables and controls run at 12px to 13.5px. In Atlas the body is 13px.
- **Label** (Geist Mono 400, 11px, 0.1em, capitals): the page name, column headings, menu groups and figure labels, through `m-cap`. In Atlas they stay in sentence case.
- **Figure** (Outfit 300, 24px to 36px, tabular): a single headline number in a stat card. Inline figures are Geist Mono at 12px.

### Named Rules
**The Tabular Figures Rule.** Any number compared down a column uses the `num` class (Geist Mono with tabular numerals). A verdict in words, such as "Sufficient", stays in the sans face.

**The 11px Floor Rule.** No text is smaller than 11px. On coarse pointers, form text grows to 16px so iOS never zooms on focus.

**The Small Name Rule.** A menu page shows its name once, at label size, after the house name ("Maison Rivera Perfumery / Materials"). Use `PageHeader` and never add a large title under it.

## Layout

- **Frame:** menu and page together, at most 1760px wide and centred, with a 14px margin (10px on a phone).
- **Menu:** 264px wide, or a 76px icon strip. The strip is the default up to 1200px until somebody chooses. At 760px and below it becomes a 52px top bar with a drawer.
- **Stage:** the page sits on one rounded pane, with 28px side padding (16px on a phone).
- **Top row:** `PageHeader` puts the page name and one line of facts on the left and the actions on the right, 40px high on a desk. The dashboard adds the date in the middle.
- **Rhythm:** a 4px base. Common steps are 8px inside groups and 14px to 16px between cards. Card interiors use 22px by 24px.
- **Lists:** a toolbar, then the list. The toolbar and the column headings stay pinned while the list scrolls. On a phone the page name and search stay pinned instead.
- **Long queues:** a card that lists more than it shows turns pages with Prev and Next, and keeps one height so the buttons stay put.
- **Breakpoints:** 640px (the formula sheet restacks each line into a name row and a four-figure row), 760px (menu to top bar), 1280px (dashboard columns, and the strip's lower panel).
- **Touch:** `.tap` gives a 44px hit area on coarse pointers without changing the visual size, and `.bench-form` controls grow to at least 38px.
- **Safe areas:** the body pads by `env(safe-area-inset-*)`.

## Elevation & Depth

Depth is machined: each layer is an opaque vertical gradient with a one-pixel rim that is light at the top and dark at the bottom. Going up, the layers are the ground, the stage, panel, card and raised control. Wells go the other way and are darker than what they sit in. Atlas is flat, with 1px tan rules and no shadows.

### Shadow Vocabulary
- **Card** (`.ov-card`: `0 2px 4px rgba(0,0,0,.03), 0 36px 60px -44px var(--m-shadow-soft)`): a long, low shadow tucked under the plate.
- **Raised** (`.m-bevel-raised`: `0 1px 2px var(--m-shadow-hair), 0 14px 22px -14px var(--m-shadow-soft)`): buttons, the active menu item, the leading item of a queue.
- **Well** (`.m-well`: `inset 0 1px 2px var(--m-well-in)`, with a hairline): fields, segmented controls, bar tracks.
- **Signal glow** (`.m-glow-pip`: `0 0 14px 0 var(--m-accent), 0 0 4px 0 var(--m-accent)`): signal marks only.

### Named Rules
**The Shared Plate Rule.** Use the existing surface classes (`ov-card`, `m-bevel-panel`, `m-bevel-raised`, `m-well`, `m-inset`). Do not write a new shadow or gradient for one component.

**The Hatch Means Waiting Rule.** Diagonal hatching (`m-hatch`) marks what is queued or waiting. It is never background texture.

### Motion
- **Timing:** 150ms for feedback, 200ms for a menu or a change of state, 250ms for a window arriving, 300ms for something that travels. The way out is a fifth shorter than the way in. Ease with `--m-ease`, or `--m-ease-move` for travel. Nothing bounces. Use the `--m-dur-*` tokens, never a number.
- **From its trigger:** a window or menu grows from 95% with a fade, out of the control that opened it, and goes back there. What is leaving never takes a click. The refs in `src/lib/motion.ts` do this: `asWindow`, `asMenu`, `asToast`, `asDrawer`.
- **One highlight:** in a row of choices (`m-seg`, or tabs) the highlight slides to the new choice and the text changes colour under its edge. Give the row `ref={sliding}`.
- **Lists arrive once:** the first ten rows or cards come in 30ms apart. Sorting, filtering and paging are never animated.
- **Content follows the highlight:** what a row of choices changes is wiped across the same way, old on one side of the edge and new on the other. Give the box `ref={wiping}`, and each choice's content its own `key`.
- **The window leads:** what is in it follows 60ms later, 30ms apart, for the first six parts.
- **Press:** every button goes to 97%, except a switch and a line of a menu.
- **Words that change:** a `Button`'s label blends into the next one with a slight blur. It pulses once when that is Saved or Copied.
- **You are here:** in the icon strip's lower panel, the glowing line slides along a ruler with one line for each menu page, and the page's name travels the same way: down for a page further down the menu, up for one above. It runs only when the page changes.
- **The week records itself:** when the Bench loads, the chart's Now line travels through the days to its place and each column rises as it passes, 840ms in all. It runs once per load; another period or chart style is simply shown.
- **Reduced motion:** entry animations and travel stop. The new state is simply shown; windows, menus and messages keep a 100ms fade.

## Shapes

Corners grow with the size of the object:
- 8px on small tags and tick controls
- 10px on fields and filter controls
- 12px on tiles
- 14px on menu items and segmented controls
- 18px to 20px on toolbars, insets and rows that are cards
- 28px on cards, 32px on the stage and the menu
- fully round on buttons, chips, tags, bars and meters

Atlas squares cards and insets to 2px. Tables use bottom hairlines only (`--m-line`), with no vertical rules.

## Components

### Buttons
Round, compact and level, so a row of buttons lines up.
- **Default:** a raised plate with Bright text (6px 12px, 12px). Small is 4px 8px at 11px.
- **Primary:** Action White with dark text. There is one per view, and in the top row it stands 24px off the others.
- **Danger:** red text on a 10% red wash with a 30% red edge.
- **States:** hover brightens, press sinks by 1px, disabled is 40% opacity, and focus is a 2px ring set 2px off the edge.
- **Heights:** 40px in the page's top row, 34px in toolbars and rows.

### Inputs
Fields are wells with a hairline edge, a 10px radius and 12.5px text. Focus lifts the fill and draws a 2px ring. Invalid fields get a Danger border and warnings a 55% Warn border. Focus outranks both. Toolbar fields and selects are 34px high.

### Tags and Chips
- **Note and status tags:** neutral pills at 11px with a coloured dot. The hue is in the dot, not the text. Concept is a hollow square. In Atlas they are tinted.
- **Chips:** 28px pills for a state, such as "Day 40 / 42". The accent chip glows, for what is ready now.
- **ID tags:** 22px, 8px radius, Geist Mono, for codes.
- **Status icons:** in a dense table a state may be an icon alone, if it has a label for screen readers and a guide near the table.

### Cards and Panels
`Panel` and `.ov-card` are plates with a 28px radius and an 18px heading, with an optional action on the right. `Stat` holds a mono label, a light figure and one line of context. Tone colours the figure (warn, danger or ok). Rows that are cards (`m-lot`) have a 20px radius. In a cards view, the filters, cards and page buttons share one `.ov-card` container, and each card inside it is a raised `m-lot`.

### Tables
Every list is made the same way, and a new one starts from `useListTable` and `NameCell` in `ListTable.tsx`.
- **Headings** sort, with an arrow on the one in use. Only a column that has no order, such as actions, has a plain heading.
- **First column:** a 34px plate with an icon, the name at 14.5px, and one small mono line under it for the code, size or type.
- **Other columns:** figures at 12.5px in Geist Mono to the right, dates at 12px in Mute, categories in an ID tag and states in a chip.
- **Columns:** give `TableWrap` a `columns` name of its own, and an icon in its first heading lets people choose which columns to see. The first stays.
- **Around it:** one `.ov-card`, with the search bar in `m-toolbar`, a `PinBar` around the table and the page buttons under it. A short summary has no search.

### Navigation
The menu groups are Library, Formulation, Make and System. Items are 40px high with an icon and a right-aligned count. The open page is a raised plate.
- **Icon strip:** a graphite capsule, with a glowing pip beside the open page and names on hover.
- **Its lower panel:** the logo, the open page's name reading upwards, and the ruler. On short windows the ruler goes first, then the name.

### Signature Components
- **Scent Strip:** a formula's structure as one band of top, heart and base by share of mass, with each share named beneath. It sits under every formula and accord name.
- **Balance Bar** (`PyramidBar`): the same shares as three rounded `mark-*` segments, for lists.
- **Shelf Map:** one cell for each material, in its family's colour. Solid is stocked, hatched is below reorder and an outline is out of stock.
- **Needs You:** the queue of what wants attention, most urgent first. The first item is raised and carries the actions, and the rest are hatched.
- **Formula Sheet:** the dense table of parts, dilution, share, weight and cost. Below 640px it restacks, and print keeps it as a table.

## Do's and Don'ts

### Do:
- **Do** keep every compared number in Geist Mono with tabular numerals and right-align it.
- **Do** reserve hue for scent, for ok, warn and danger, and for the one signal.
- **Do** use tokens for every colour, so all three schemes and all four signals work.
- **Do** build from the shared surface classes and `ui.tsx` components.
- **Do** give touch users 44px hit areas with `.tap` and 38px or larger `.bench-form` controls while keeping mouse density.
- **Do** respect `prefers-reduced-motion`. Every entry animation stops under it.
- **Do** keep text at 11px or above.

### Don't:
- **Don't** make it look like luxury-brand marketing: no hero photography, gloss or style that outranks the figures. One exception: the screens before sign-in show a photograph of a perfumer's desk by lamplight (`LampScene`, `lamp.css`). No figures are shown there, and it never appears inside the app.
- **Don't** make it look like a generic SaaS admin: no blue primary buttons or template dashboards.
- **Don't** introduce a brand hue or recolour status to decorate.
- **Don't** use the signal glow or the ember dot as ornament.
- **Don't** put a large page title on a menu page.
- **Don't** uppercase a label by hand. Use `m-cap`, which leaves Atlas in sentence case.
- **Don't** hand-tune the `mark-*` chart colours without revalidating them.
