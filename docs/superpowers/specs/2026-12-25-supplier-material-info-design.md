# Fill materials from supplier websites

## Why

Of 619 materials, 491 have no description, 274 no CAS number, 186 no price, and none has a photo. Copying these by hand from shop pages is slow. The owner wants the app to read them, first in bulk for the existing library, then one at a time as materials are added.

## Goals

- Fill photos, details and prices for many materials in one sitting, with the owner approving what is saved.
- The same reading available from a button on any single material, including one not saved yet.
- No wrong material's data saved without the owner having seen the match.

## Non-goals

- Perfume formulas from websites: planned separately, at the owner's request.
- Watching prices over time, or a permanent copy of a shop's catalogue.
- Uploading the owner's own photo. Only photos found on shops, for now.
- Details and prices from PerfumersWorld and Perfumer's Apprentice. They are not Shopify shops, so the new reader takes only their photos; the rest keeps using the present AI page reader. (My call.)

It would be a failure if it overwrote something the owner typed, changed a formula's cost without being asked, or mixed up close relatives such as Hedione and Hedione HC.

## What exists

- The material editor's "Fill in from a lookup" reads The Good Scents Company, an AI-read page from an approved list of sites, or PubChem. It fills empty boxes and suggests the rest.
- Bulkaroma and Aromology are not on that approved list. Bulkaroma has 96 of the 126 saved product links. 110 materials (41 owned, 69 wishlist) link to one of the three shops.
- 442 materials have no supplier at all.
- A supplier offer holds a name, link, price per gram, the price and currency as typed, and a pack size. The app converts to AED.

## What the shops give (checked 25 December 2026)

All three run on Shopify. Adding `.js` to a product address returns its name, brand, description, photos, tags, and every pack with its price and whether it is in stock. Notes for the builder:

- A product read gives `price` in hundredths. Currency comes from the product page (`priceCurrency` in its structured data): AED for Fraterworks and Aromology. Bulkaroma depends on the shop region in the address: plain addresses gave INR, while 57 of the 96 saved links are for its US shop (`/en-us/`), which the owner records in USD. Never read `/cart.js`; the shops ask automated tools not to.
- The pack size is in the pack's name ("25g", "1Kg", "30 grams"). The `weight` field is shipping weight and must not be used.
- `vendor` is sometimes the maker ("Givaudan") and sometimes not ("Indian Manufacturer", "My Store", "Fraterworks").
- Bulkaroma descriptions carry labelled lines for CAS, appearance and other names, then legal text. Fraterworks shows CAS, origin, appearance, odour family and IFRA limit on the page, outside the description.
- Photos at every shop are mostly mood pictures that suggest the smell. Bulkaroma's are often plain label cards. They make the library nicer to browse; they do not identify a material.
- **The shops may refuse.** Later on 25 December 2026 all three answered 403, Bulkaroma with a "Verifying your connection" check, after a day of light reading from one connection. The app must never try to get round such a check. Whether it clears, and whether the live server is refused too, is unknown.
- `/products.json` lists a shop's products a page at a time, and `/search/suggest.json` searches it.

Two more shops are used for photos only:

- **Perfumer's Apprentice** (`shop.perfumersapprentice.com`): category pages list products by name. Pictures are at `/images/product/medium/<number>.<jpg or png>`. Products without one show `nopicture.gif`, which counts as no photo. Its rules ask for 5 seconds between requests.
- **PerfumersWorld** (`www.perfumersworld.com`): `product-search.php?query=` searches by name, but also returns many unrelated products, so names must be compared. The picture is the page's `itemprop="image"`, about 400 px wide.

## Approaches

1. **A button on each material.** Smallest, but hundreds would be opened one by one.
2. **A bulk review page.** Fills many at once and asks about doubtful matches. More to build.
3. **A stored copy of each shop's catalogue.** Best for tracking prices, most to build and keep up, mostly products never bought.

**Picked by the owner:** 2 first, for the existing library, then 1 for individual and new materials. Both use one reader.

## Design

### Part 1: the "Fill from suppliers" page

Opened from a button on the Materials page.

1. **Choose what to check.** Owned (default), wishlist or both; and which shops, all three ticked (the two photo-only shops are not listed). It shows how many materials have something missing.
2. **Check.** The app works through them in small groups with a progress count and a Stop button. Results appear as they arrive. A shop that fails is named, and the rest carry on.
3. **Review**, in three lists:

```
 READY                                             ADDS
 ☑ [photo] Thymol     Bulkaroma · your link        photo, CAS, appearance, 1 shop
 ☑ [photo] Fir Oil    2 shops · same name          photo, description, 2 shops
     Primary: ( ) Fraterworks 18.00/g  ( ) Aromology …  (•) Not chosen
 WHICH ONE?
   Hedione   [photo] ( ) Hedione   [photo] ( ) Hedione HC   ( ) None of these
 NOT FOUND (12)
                                        [ Save 2 materials ]
```

4. **Open a row** to see each value found, where it came from, and a tick for each, the photo included. Anything that would replace a saved value is shown as "now → found" and starts unticked.
5. **Save** writes only ticked values on ticked rows, then offers Undo. Saved rows leave the list. Nothing is saved before this.

### Matching

- **Ready:** the material's own saved link; or exactly one product with the same name once symbols, brand, stock codes and a bracketed form such as "(Crystals)" are ignored, and no conflicting CAS.
- **Which one?** Anything less certain. A shared CAS alone is never enough, because Hedione and Hedione HC share one.
- "None of these" remembers those products for that material and does not offer them again. Shops not yet checked, and products added later, can still be offered. "Show dismissed matches" on the bulk page brings them back, and the button on a material always shows everything. (My call.)
- Matching is judged shop by shop, so one material can be found at several shops.

### What is filled

- **Photo:** the product's first photo, one per material, kept in the app so it survives the shop removing it, with a link to its page. It can be removed.
- **Details:** CAS (only if its check digit is right), synonym, maker, appearance, origin, description, odour descriptors, family where the shop's wording clearly matches one of the app's.
- **IFRA limit:** offered only when the page states a category 4 figure. Always starts unticked.
- **Supplier:** adds the shop with its link, price and pack. The pack is the one in the saved link, otherwise the smallest in stock, otherwise the smallest. Every shop that has the material is added, each with its own price.
- **A price with no supplier** (at least 256 materials): the saved price stays the one used for costs, and the shop is added as a place to buy. Today the app treats a material's only offer as preferred, so the next ordinary save would replace the price. It must learn that a material can have offers with none preferred, in saving, the editor, the material window and costing. Shopping may still suggest that shop to buy from. This lands before any bulk saving, with its own tests. (My call.)
- **The Suppliers list on the Inventory tab is the one source of prices (owner's decision).** It is the owner's purchase record and feeds the shopping plan. Everything the reader finds goes into that list as an ordinary supplier row, and costing uses the row marked Primary, as now.
  - The reader never marks a row Primary, not even on a material with no price: that material stays unpriced until the owner chooses. The review page shows the same choice, "Primary", starting on what is used now, or on "Not chosen".
  - A shop already in the list is matched to its row, never added twice. Its price, currency and pack stay as recorded. A different price found is shown as "16.91 USD → found price" and starts unticked.
  - The shop is asked for the saved link's region, but Bulkaroma sends the app to its main page, so its prices arrive in INR (about 2% different on the one product checked) and are converted to AED. Price and currency are always read from the same page, and the price is the one for the pack size in the row (owner's decision). If the currency cannot be confirmed, the price is still offered and the owner picks the currency in the existing dropdown (owner's decision). It starts empty with a "Check currency" note, because a guess could turn rupees into dollars, and in the bulk page that price starts unticked. The owner can change the currency at any time. A Bulkaroma product with no saved link uses the US shop. (My call.)
  - If a shop refuses, its rows stay exactly as they are and the page says which shop could not be read.
- **Stock is never touched.** Filling from suppliers changes no grams and adds no stock ledger entry. The ledger records grams only; the "Unit price basis" shown on its tab is the material's one price. That box must show the same price formulas use, so with no preferred supplier it shows the saved price, not the first shop's. Tests cover this.
- **Several shops (owner's decision).** Photo: Fraterworks, then Aromology, then Perfumer's Apprentice, then PerfumersWorld, then Bulkaroma. The two photo-only shops are asked only when neither Fraterworks nor Aromology has a photo, and the same matching rules apply to them. Description: Fraterworks, then Aromology, then Bulkaroma. Other details: the first shop in the description order that states them; if shops give different CAS numbers, none starts ticked and both are shown. The owner can switch any of these before saving.
- Left blank when the page does not say. No AI is used in this reader.

### Part 2: the button on a material

- In the editor's "Fill in from a lookup" section, **Fill from supplier** takes the product link, or looks by name if there is none. Several possible matches show the same "Which one?" choice.
- It fills empty boxes and suggests the rest, as the lookup there does now. Nothing is saved until the owner saves, the photo included. It works on a new, unsaved material.

- **In the Suppliers list,** a row whose link is for Bulkaroma, Aromology or Fraterworks gets a **Get price** button. A row made with "Add supplier" needs only the pasted link: it fills the shop name, price, currency and pack. A row that already has a price shows "now → found" and changes only when the owner accepts. It never changes which row is Primary, except that the first supplier added by hand to an unpriced material is Primary, as "Add supplier" does today.

### Where photos show

On the material's card, and large when a material is opened. Lists and formula sheets keep the coloured family icon, so they stay quick to load.

## Constraints

- Only the three named shops, plus the two photo-only shops, over HTTPS, with the present checks on addresses, redirects and size. Photos only from those shops' own image addresses, JPEG, PNG or WebP.
- At most one request a second to each shop, and one every 5 seconds to Perfumer's Apprentice, and a shop that refuses is left alone for that run.
- Shop text is untrusted: shown as plain text, never as page code.
- Each server request must finish within 60 seconds.
- Photos are not loaded with the material list. They need a new database table, added with a script in `scripts/` as before, and the owner is asked before it runs on the live database. Backups must include them.
- A backup today is one file of about 3 MB at most, which some 40 to 75 photos would fill. Photos therefore get their own "Photos" download, split into numbered files under the limit, each of which can be restored alone. The present backup stays as it is and says that photos are separate. This lands before the bulk page. (My call.) Built 26 December 2026.
- Signed-in owner only.

## Left to the builder

Whether matching reads the shop's product list or its search, the exact photo size (about 600 px wide is plenty), how results are grouped on a phone, and wording.

## Already built (25 December 2026, on the owner's request)

Get price in the Suppliers list, and reading a material's details from a Fraterworks, Aromology or Bulkaroma link, joined with The Good Scents Company, in the editor's "Get information" bar. Photos, looking a material up by name, and the bulk page are not built.

## Find at shops (26 December 2026, on the owner's request)

**What and why:** find a material at the shops by name and put the product link in its Suppliers list, without leaving the material.

**Decided by the owner:** tick boxes for which shops are searched, and for which results are added.

**Approaches:** reading each shop's published product list once a day (picked: few requests, instant repeats), asking each shop's search every time (more requests, and the shops refuse easily), or only opening the shop's search in the browser (kept as the way out when a shop refuses). Perfumer's Apprentice has no list, so its search page is read, each term once a day.

**Rules:** nothing is ticked or saved unasked. A shop already in the list without a link gets the link only. The primary row never changes. The first supplier of a material with a saved price carries that price, so costs stay the same. Other new rows get the smallest pack in stock where the price can be read.

## Get photos for many materials (26 December 2026, on the owner's request)

On the Materials page, not a page of its own (owner's decision): select materials, press Get photos, check, save. 492 of 619 materials had no shop link, so names are looked up too, in the shops' daily product lists, whose picture addresses save reading each product page.

A material's own link comes first, then an exact name at any shop in the photo order, then the nearest name. Only the first two start ticked. A material that has a photo is skipped, and saving never replaces one. Perfumer's Apprentice is read only for its own links, since it has no list.

## Order of work

0. A small read test from the live server, a few products per shop, before anything else is built. If the shops refuse it, stop and return to the owner with other ways, such as asking the shops for a product list. 1. Offers with none preferred. 2. The reader and matching. 3. Photos and their backup. 4. The bulk page. 5. The button on a material.
