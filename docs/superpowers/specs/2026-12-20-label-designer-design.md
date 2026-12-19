# Label Designer and NIIMBOT Printing — Design

Date: 2026-12-20 · Status: draft for owner approval

## Intent

The owner sells perfume under their own house (House of Najris). Bottle labels are designed by hand today in another tool, then retyped per batch. They want to design labels **inside the atelier**, save them as templates, and print a batch's labels **straight to their NIIMBOT thermal printer**. The perfume's name on the label must come from the data, not be retyped.

The reference labels they want to be able to make (supplied as images):

1. Square, centred: `HOUSE OF NAJRIS` (light font, very wide letter spacing) · `ÉCLAT DE FEMME` (heavy display font, large, wraps to two lines) · a double wave ornament · `EXTRAIT DE PARFUM` (light, wide spacing) · gap · `50ML | 1.7 FL OZ` (light, wide spacing).
2. A colour script logo "najris parfum" with an angular mark (brand asset; pink).
3. Landscape: the angular mark tall on the left; to its right a left-aligned column of `HOUSE OF NAJRIS` · `MIDNIGHT CITRUS` (heavy, two lines) · `EXTRAIT DE PARFUM`.

Success: the owner reproduces labels 1 and 3 in the designer, picks a batch in Production, and the printer produces them with the right perfume name — without opening any other app.

## Decisions the owner made

- **Not embedded.** NiimBlue (the owner's fork at `niimblue-installer`) is *not* embedded. The atelier gets its own designer.
- **Own page.** The designer is a new sidebar page, **Labels**.
- **Template chosen at print time.** No default template per kind; the template is picked in the print dialog every time.
- **Print straight to the NIIMBOT** (Bluetooth or USB from the browser), not through the OS print dialog.
- **Paper is changeable like in NiimBlue**: pick a label size from presets or enter a custom size.
- **Title = the perfume's internal name**, resolved at print time, never stored on the template, in this order:
  1. The batch's own Inspired Oil (id `batch-<batchId>`, created by `batchOilRecord`), if its `internalName` is set.
  2. Otherwise a non-deleted Inspired Oil whose `formulaId` is this formula **or any earlier version in its `parentId` chain**, nearest version first; among several on the same version, the most recently updated.
  3. Otherwise the formula's `name`.
  The print dialog shows the resolved title and its source (e.g. "from Inspired Oil 'Arabian Tonka Type'") in an editable field; an edit applies to that print only.
- **Printer: NIIMBOT M2** (library model `M2_H`): 300 dpi (11.81 dots/mm), print head 567 px ≈ 48 mm, prints from the top, density 1–5 (default 3), print task `B1`, label types with gaps / black mark / continuous. Bluetooth is the supported connection; USB (Web Serial) is offered but may not work on this model and is not part of the success check.
- **Logo and font from uploads**, usable on every print the atelier makes.

## Goals

- Design, save, duplicate, rename and delete label templates on a Labels page.
- Paper per template: NIIMBOT presets, custom width × height (mm), 203 or 300 dpi, corner shape, plus the existing A4 21-up sheet and 62 × 29 roll for office printers.
- A layout model that can express the two reference labels exactly: per-line font, size, letter spacing, capitals, alignment, wrapping; uploaded images; built-in ornaments; QR code and barcode.
- Fields filled from the batch: `{title}`, `{house}`, `{formula}`, `{version}`, `{code}`, `{made}`, `{ready}`, `{volume}`, `{floz}`, `{strength}`, `{concentration}`.
- A brand library in Settings: several fonts and several images, uploaded once.
- Print from Production to a connected NIIMBOT with copies, density and label type; warn when the loaded roll does not match the template's paper.
- The brand font and logo also appear on the atelier's other prints (built-in bench/bottle labels, formula and accord print sheets, table PDF exports).

## Non-goals

- A free-form drag-anything canvas. (Owner accepted the structured layout as covering their labels; a canvas can come later.)
- Embedding or depending on the NiimBlue app.
- Colour printing; printers other than NIIMBOT (Brother, Dymo); NIIMBOT firmware updates or printer settings.
- CSV / spreadsheet batch filling (each print is one batch).
- Using a template for anything other than labels.

## Anti-goals (would be a failure even if it "works")

- The printed label differs from the on-screen preview (font, wrapping, positions).
- Text silently clipped or overflowing the label edge.
- A label printed on the wrong roll size without a warning.
- Templates or brand assets lost, or only on one computer.
- The atelier breaking in Safari/Firefox: those browsers must still design and print to A4/roll; only the NIIMBOT option is unavailable there, with a plain explanation.

## Constraints

- Next.js 16 App Router with breaking changes: read `node_modules/next/dist/docs/` before writing route files. React client components; Tailwind v4; Drizzle on Neon Postgres.
- Dev and production share one Neon database; schema changes ship as idempotent SQL scripts in `scripts/`, run with the owner's approval **before** deploying.
- Files are stored as data URLs in the database (precedent: attachments, `formulas.imageUrl`). Server action body limit is 5 MB (`next.config`).
- Direct printing uses Web Bluetooth / Web Serial: Chrome or Edge, on HTTPS or localhost only.
- Source files use CRLF. Tests are `node:test` via `npm test`.
- Thermal output is 1-bit black and white.

## Approaches considered

1. **Embed the NiimBlue fork** in a Labels page and bridge data into it. Full editor and printing at once, but two codebases to keep in step, a 4.5 MB bundled copy, and an editor that doesn't look like the atelier. *Rejected by the owner.*
2. **Upload templates designed in the NiimBlue app.** Smallest build, but designing happens outside the atelier. *Rejected: the owner wants to design in the atelier.*
3. **A structured designer in the atelier, printing via NiimBlue's printer library.** *Chosen.* One codebase, matches the atelier's look; the printer protocol comes from `@mmote/niimbluelib` (MIT), the same library NiimBlue uses, so no protocol work.
   - Within this, a free canvas (fabric.js) was considered and deferred: weeks of work, and the reference labels don't need it.

## Design

### Labels page (`/labels`, sidebar under Production)

- Left: template list (name, paper size, small preview). New, Duplicate, Rename, Delete (soft delete, recoverable from the existing Deleted page if that page's pattern allows; otherwise a confirm dialog).
- Right: editor for the selected template: **Paper** panel, **Layout** panel, and a **live preview** at true proportions rendered by the same renderer that prints.
- Preview data: a "Preview with" picker listing real batches (default: newest batch), so `{title}` etc. show real values. With no batches, built-in sample values.
- Saving: explicit Save button; unsaved changes are flagged and confirmed on leaving.

### Paper

- Presets for the M2 at 300 dpi: 50×30, 50×50, 50×70, 40×30, 40×40, 40×60 mm, plus **Custom** width × height in mm (width capped at the 48 mm print head; wider rolls print the centred 48 mm). A 203 dpi toggle stays for other NIIMBOT models but is not tested.
- Print direction per preset (as NiimBlue: wide labels print from the top, narrow ones from the left).
- Corner shape: square or rounded (preview outline only; affects nothing printed).
- Office paper: **A4 sheet, 21 labels** and **Thermal roll 62 × 29 mm**, which print through the browser print dialog like today.

### Layout model

- **Arrangement:** `column` (one stack) or `picture-left` (one image filling the label height on the left, the stack to its right).
- **Stack elements**, in order, each with a top gap in mm:
  - **Text line:** text with `{fields}` mixed in; font (from brand library or built-in); size in pt; letter spacing in % of size; ALL CAPS toggle; alignment left/centre/right; wrap with max lines; shrink-to-fit down to a minimum size.
  - **Image:** a brand-library image; width in mm; converted to black for thermal.
  - **Ornament:** built-in wave, double wave, straight line, dotted line; width and stroke in mm.
  - **QR code / barcode:** content with `{fields}` (default `{code}`), size in mm.
- The stack is centred vertically within the label (or the right column).
- **Overflow rule:** a line that doesn't fit wraps up to its max lines, then shrinks to its minimum size; if it still doesn't fit, the editor marks the element red and the print dialog refuses to print that template until fixed. Nothing is ever clipped silently.

### Fields

`{title}` per the owner's rule above · `{house}` settings house name · `{formula}` formula name · `{version}` `v1` · `{code}` batch code · `{made}` batch date · `{ready}` ready-on date (existing `readyOn`) · `{volume}` `50 ml` · `{floz}` `1.7 fl oz` (ml ÷ 29.5735, one decimal) · `{strength}` existing `strengthName` (e.g. Extrait de parfum) · `{concentration}` `20%`. An unknown `{word}` stays literal and is flagged in the editor.

### Brand library (Settings → Brand)

- Upload fonts (TTF, OTF, WOFF, WOFF2; ≤ 2 MB each) and images (PNG, JPG, SVG; ≤ 1 MB each), each with a name. Delete with confirm; deleting one used by a template is refused with the template names listed.
- **Print font** and **Print logo** selectors: used by the built-in bench/bottle labels, the formula and accord print sheets, and table PDF exports. Unset = today's look.
- Fonts load in the browser with the FontFace API before any render; rendering waits for them so preview and print never fall back mid-way.

### Rendering

- One renderer draws a template + resolved fields onto a canvas at the paper's dpi. It is used for the preview, for NIIMBOT printing, and for A4/roll printing (the canvas becomes a PNG placed in the existing sheet/roll page). One renderer is what keeps preview and print identical.
- Thermal conversion: text and ornaments by threshold; images by Floyd–Steinberg dithering (option to use threshold instead, per image).

### Printing (Production → Label)

- The dialog lists the built-in Bench and Bottle labels and every saved template, with a preview of the selected one filled with this batch. Copies (default as today).
- For a NIIMBOT template: a **printer bar** shows connection state with **Connect via Bluetooth** / **Connect via USB**; once connected it shows the model and the loaded roll (size and remaining, from the roll's tag). Density (printer's min–max, default from the printer) and label type (with gaps / black mark / continuous, defaulting from the roll) sit beside Print. Density and label type are remembered per browser.
- If the loaded roll's size differs from the template's paper: a warning with **Print anyway**.
- Print shows progress (page n of N) and Cancel; errors from the printer (cover open, no paper) are shown in plain words.
- The connection stays open while the app is open, so printing the next batch needs no reconnect.
- Safari/Firefox: NIIMBOT templates show "Direct printing needs Chrome or Edge"; A4/roll templates print as normal.

### Data

- `label_templates`: id, name, paper (jsonb), layout (jsonb), created/updated/deleted timestamps.
- `brand_assets`: id, kind (`font` | `image`), name, mime, data URL, size, created timestamp.
- `settings`: `print_font_id`, `print_logo_id` (nullable).
- All via one idempotent SQL script, run with approval before deploy.

## Calls made by the designer (owner may overrule)

- The existing built-in Bench and Bottle labels stay as they are (HTML, A4 or roll via the print dialog, `settings.labelFormat` unchanged). Only designed templates print to the NIIMBOT.
- The Print logo goes small at the top of full-page prints (formula and accord sheets, table PDFs). Built-in labels get the Print font but no logo; logos on NIIMBOT labels are placed in the designer.
- The two new tables are added to the existing backup (`src/lib/backupStore.ts`).

## Left to the builder

- Exact preset list and print-direction per preset (follow NiimBlue's `defaults.ts` and the library's model metadata).
- Component split, file names, and editor control styling within the atelier's existing UI kit.
- QR/barcode generation library (prefer one already installed; otherwise the smallest maintained one).
- How print-task type is detected (follow NiimBlue's `PrintPreview.svelte` flow: detect from the printer model, `newPrintTask` → `printInit` → `ImageEncoder.encodeCanvas` → `printPage` → `waitForFinished` → `printEnd`).
